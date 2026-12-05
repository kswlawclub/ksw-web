-- Disposable Postgres + migrated GoTrue only, immediately after V1/V1.1/V1.2.
-- No network calls, session tokens, or mail. All identities and writes roll back.
begin;
set local plpgsql.check_asserts=on;

create function pg_temp.retire(address text, replacement text default null) returns text
language sql volatile as $$
  select public.club_access_retire_unused(id,revision,email,replacement)
  from public.club_access_grants where email=address
$$;
create function pg_temp.identity(address text, with_receipt boolean default true) returns uuid language plpgsql as $$
declare uid uuid:=gen_random_uuid();
begin
  insert into auth.users(id,email,raw_app_meta_data) values(uid,address,
    case when with_receipt then (select jsonb_build_object('ksw_enrollment_id',id)
      from public.club_access_grants where email=address and retired_at is null) end);
  insert into auth.identities(provider_id,user_id,provider,identity_data)
    values(uid::text,uid,'email',jsonb_build_object('email',address,'sub',uid));
  update auth.users set email_confirmed_at=now() where id=uid;
  return uid;
end $$;

-- Single-connection fault injection for the same SQLSTATE produced by a
-- concurrent NOWAIT row lock. The exception must roll back the entire RPC.
create function pg_temp.contended_grant() returns trigger language plpgsql as $$
begin raise lock_not_available; end $$;
create trigger revision_test_busy before update on public.club_access_grants
  for each row when (old.email='busy@example.invalid') execute function pg_temp.contended_grant();
do $$
declare before_revision uuid;
begin
  insert into public.club_access_grants(email) values('busy@example.invalid') returning revision into before_revision;
  assert pg_temp.retire('busy@example.invalid','busy-replacement@example.invalid')='busy';
  assert exists(select from public.club_access_grants where email='busy@example.invalid'
    and revision=before_revision and retired_at is null);
  assert not exists(select from public.club_access_grants where email='busy-replacement@example.invalid');
end $$;

do $$
declare r text; signature regprocedure:='public.club_access_retire_unused(uuid,uuid,text,text,boolean)';
begin
  foreach r in array array['anon','authenticated'] loop
    assert not has_function_privilege(r,signature,'execute');
    assert not has_table_privilege(r,'public.club_access_grants','select');
  end loop;
  assert has_function_privilege('service_role',signature,'execute');
  assert not has_column_privilege('service_role','public.club_access_grants','retired_at','update');
  assert not has_column_privilege('service_role','public.club_access_grants','member_id','update');
  assert not has_column_privilege('service_role','public.club_access_grants','retired_auth_id','insert');
  assert not has_table_privilege('service_role','public.club_access_grants','delete,truncate');
  foreach r in array array['anon','authenticated','service_role'] loop
    assert not has_schema_privilege(r,'ksw_access','usage');
    assert not has_table_privilege(r,'ksw_access.identity_addresses','select,insert,update,delete');
    assert not has_table_privilege(r,'ksw_access.successful_users','select,insert,update,delete');
  end loop;
end $$;

do $$
declare
  m uuid:=gen_random_uuid(); u uuid; s uuid:=gen_random_uuid();
  a text:='revision-member@example.invalid'; b text:='corrected-member@example.invalid';
  g public.club_access_grants%rowtype; original uuid; history_count bigint;
begin
  insert into public.club_members(id,is_active) values(m,true);
  insert into public.club_access_grants(member_id,email) values(m,a) returning revision into original;
  u:=pg_temp.identity(a);
  update public.club_access_grants set user_id=u,login_enabled=true,finance_read=true where email=a;
  assert public.club_access_attempt(a,'send') and public.club_access_attempt(a,'verify');
  update public.club_access_grants set login_enabled=false,finance_read=false where email=a returning * into g;
  select count(*) into history_count from ksw_access.grant_history where grant_id=g.id;
  set local role service_role;
  assert public.club_access_retire_unused(g.id,original,a,b)='stale', 'grant changed after form load';
  assert public.club_access_retire_unused(g.id,g.revision,b,null)='stale', 'old address mismatch';
  assert pg_temp.retire(a,'')='invalid' and pg_temp.retire(a,a)='invalid';
  assert pg_temp.retire(a,b)='corrected', 'unused member with send/verify attempts';
  assert public.club_access_retire_unused(g.id,g.revision,a,b)='stale', 'no replay';
  assert exists(select from public.club_access_grants old join public.club_access_grants fresh
    on fresh.id=old.replacement_id where old.id=g.id and old.retired_at is not null and old.retirement_basis='unused'
    and old.retired_member_id=m and old.member_id is null and old.retired_auth_id=u and old.user_id=u
    and old.email=a and not old.login_enabled and not old.finance_read and fresh.member_id=m and fresh.email=b
    and fresh.revision<>g.revision and fresh.id<>g.id and fresh.user_id is null
    and not fresh.login_enabled and not fresh.finance_read);
  assert not exists(select from public.club_access_admin_list() where id=g.id);
  begin
    update public.club_access_grants set login_enabled=true where id=g.id;
    raise exception 'retired grant was editable';
  exception when check_violation then null; end;
  begin
    insert into public.club_access_grants(email) values(a);
    raise exception 'viewer reused old email';
  exception when unique_violation or check_violation then null; end;
  reset role;
  assert (select count(*) from ksw_access.grant_history where grant_id=g.id)>history_count;
  assert exists(select from ksw_access.grant_history where grant_id=g.id and user_id=u and finance_read);
  assert exists(select from public.club_members where id=m) and exists(select from auth.users where id=u);
  assert not exists(select from auth.users where email=b), 'correction must not provision Auth';
  assert not public.club_access_attempt(a,'send') and not public.club_access_attempt(a,'verify');
  -- Even a provider verification that finishes AFTER retirement cannot mint a cookie.
  insert into auth.sessions(id,user_id,created_at) values(s,u,now());
  assert not public.club_access_start(u,a,s,repeat('a',64),now()+interval '1 hour');
  assert public.club_access_start_persistent(u,a,s,repeat('a',64)) is null;
  assert not exists(select from public.club_access_current(repeat('a',64)));
  update auth.users set email=b where id=u;
  begin
    update public.club_access_grants set user_id=u where email=b;
    raise exception 'old ID reused under the corrected email';
  exception when check_violation then null; end;
  delete from auth.users where id=u;
  assert exists(select from public.club_access_grants where id=g.id and user_id is null
    and retired_member_id=m and retired_auth_id=u);
end $$;

do $$
declare
  a text:='external-partial@example.invalid'; g uuid; u uuid;
begin
  insert into public.club_access_grants(email) values(a) returning id into g;
  u:=pg_temp.identity(a,false);
  update auth.users set raw_user_meta_data=jsonb_build_object('ksw_enrollment_id',g) where id=u;
  assert pg_temp.retire(a)='uncertain', 'email alone or user-editable metadata is not provenance';
  -- Simulate the end of the creation transaction inside this rollback-only fixture.
  update ksw_access.identity_addresses set birth_xid=null where user_id=u;
  update auth.users set raw_app_meta_data=jsonb_build_object('ksw_enrollment_id',g) where id=u;
  assert pg_temp.retire(a)='uncertain', 'late marker cannot manufacture a creation receipt';
end $$;

do $$
declare
  a text:='already-enabled@example.invalid'; retired text:='reserved-tombstone@example.invalid';
  u uuid; sid uuid:=gen_random_uuid(); digest text:=repeat('c',64);
begin
  insert into public.club_access_grants(email) values(a),(retired);
  assert pg_temp.retire(retired)='canceled';
  u:=pg_temp.identity(a);
  update public.club_access_grants set user_id=u,login_enabled=true,finance_read=true where email=a;
  insert into auth.sessions(id,user_id,created_at) values(sid,u,now());
  assert public.club_access_start_persistent(u,a,sid,digest) is not null;
  assert exists(select from public.club_access_current(digest) where finance_read);
  update auth.users set email_change=retired where id=u;
  update auth.users set email_change='' where id=u;
  assert not exists(select from public.club_access_current(digest)), 'old cookie cannot revive';
  assert not public.club_access_attempt(a,'send') and not public.club_access_attempt(a,'verify');
  assert not public.club_access_start(u,a,sid,repeat('d',64),now()+interval '1 hour');
  assert public.club_access_start_persistent(u,a,sid,repeat('e',64)) is null;
  assert exists(select from ksw_access.sessions where session_id=sid), 'runtime session not destroyed';
end $$;

-- Synthetic snapshot of the precise cutover facts. The upgrade integration
-- separately constructs the original V1 data with real GoTrue before migration.
do $$
declare
  a text:='historical@example.invalid'; b text:='independent@example.test';
  m uuid:=gen_random_uuid(); u uuid; g public.club_access_grants%rowtype;
begin
  insert into public.club_members(id,is_active) values(m,true);
  insert into public.club_access_grants(member_id,email,history_complete) values(m,a,false);
  u:=pg_temp.identity(a,false);
  update public.club_access_grants set user_id=u,login_enabled=true where email=a;
  update public.club_access_grants set login_enabled=false where email=a returning * into g;
  assert pg_temp.retire(a,b)='uncertain', 'V1-looking history alone cannot authorize special recovery';
  update ksw_access.identity_addresses set legacy_identity=true,legacy_revoked_grant=g.id where user_id=u;
  assert pg_temp.retire(a,b)='legacy_review';
  assert pg_temp.retire(a)='uncertain';
  assert public.club_access_retire_unused(g.id,g.revision,a,null,true)='uncertain';
  update public.club_members set is_active=false where id=m;
  assert public.club_access_retire_unused(g.id,g.revision,a,b,true)='uncertain';
  update public.club_members set is_active=true where id=m;
  begin
    insert into auth.sessions(id,user_id) values(gen_random_uuid(),u);
    assert public.club_access_retire_unused(g.id,g.revision,a,b,true)='used';
    delete from auth.sessions where user_id=u;
    assert public.club_access_retire_unused(g.id,g.revision,a,b,true)='used';
    raise sqlstate 'ZX001'; -- roll back this synthetic use subcase
  exception when sqlstate 'ZX001' then null; end;
  set local role service_role;
  assert public.club_access_retire_unused(g.id,g.revision,a,b,true)='corrected';
  assert exists(select from public.club_access_grants where id=g.id and retired_member_id=m
    and retired_auth_id=u and retirement_basis='legacy_member_reverified' and replacement_id is not null);
  assert exists(select from public.club_access_grants where member_id=m and email=b and user_id is null
    and not login_enabled and not finance_read);
  reset role;
end $$;

do $$
declare
  a text:='partial-viewer@example.invalid'; b text:='fresh-viewer@example.invalid';
  c text:='colliding@example.invalid'; pending text:='pending@example.invalid';
  u uuid; collision uuid; g public.club_access_grants%rowtype;
begin
  insert into public.club_access_grants(email) values(a) returning * into g;
  u:=pg_temp.identity(a); -- Admin creation succeeded, V1 bind never happened.
  collision:=pg_temp.identity(c);
  assert pg_temp.retire(a,c)='conflict', 'existing unbound destination identity';
  update auth.users set email_change=pending where id=collision;
  assert pg_temp.retire(a,pending)='conflict', 'another account is changing to destination';
  insert into public.club_access_grants(email) values('reserved@example.invalid');
  assert pg_temp.retire(a,'reserved@example.invalid')='conflict', 'reserved grant target';
  assert exists(select from public.club_access_grants where id=g.id and revision=g.revision);
  assert pg_temp.retire(a,b)='corrected';
  assert exists(select from public.club_access_grants where id=g.id and user_id is null
    and retired_auth_id=u and retired_member_id is null);
  assert exists(select from public.club_access_grants where email=b and member_id is null
    and user_id is null and not login_enabled and not finance_read);
  assert pg_temp.retire(b,a)='conflict', 'retired address cannot be a destination';
  assert pg_temp.retire(b)='canceled', 'no-Auth reservation';
  -- Stale GoTrue creation after cancellation, then a provider address change.
  u:=pg_temp.identity(b);
  update auth.users set email='alias@example.invalid' where id=u;
  begin
    insert into public.club_access_grants(email) values('alias@example.invalid');
    raise exception 'late retired identity reusable as viewer';
  exception when check_violation then null; end;
end $$;

do $$
declare
  a text:='use-evidence@example.invalid'; used_session text:='provider-only@example.invalid';
  lost text:='deleted-before-bind@example.invalid'; recovered text:='v1-recovery@example.invalid';
  u uuid; other uuid; s uuid:=gen_random_uuid();
begin
  insert into public.club_access_grants(email) values(a),(used_session),(lost),(recovered);
  u:=pg_temp.identity(a);
  update auth.users set last_sign_in_at=now() where id=u;
  assert pg_temp.retire(a)='used', 'unbound source was used';
  update auth.users set last_sign_in_at=null where id=u;
  assert pg_temp.retire(a)='used', 'erasing the timestamp is not proof of non-use';

  u:=pg_temp.identity(used_session);
  insert into auth.audit_log_entries(id,payload) values(gen_random_uuid(),
    json_build_object('actor_id',u,'actor_username',used_session,'action','login'));
  assert pg_temp.retire(used_session)='used', 'surviving legacy successful-login evidence';
  delete from auth.audit_log_entries where payload->>'actor_id'=u::text;
  insert into auth.sessions(id,user_id) values(s,u);
  assert pg_temp.retire(used_session)='used';
  delete from auth.sessions where id=s;
  assert pg_temp.retire(used_session)='used', 'deleted provider session';
  u:=pg_temp.identity(lost);
  delete from auth.users where id=u;
  assert pg_temp.retire(lost)='uncertain', 'interrupted provisioning and Auth deletion';
  other:=pg_temp.identity(lost);
  assert pg_temp.retire(lost)='uncertain', 'same-address replacement does not erase deletion';

  u:=pg_temp.identity(recovered);
  update public.club_access_grants set user_id=u,login_enabled=true where email=recovered;
  delete from auth.users where id=u;
  other:=pg_temp.identity(recovered);
  update public.club_access_grants set user_id=other where email=recovered;
  assert exists(select from public.club_access_grants where email=recovered and user_id=other
    and not login_enabled and not finance_read), 'non-retired V1 reviewed recovery remains possible';
  assert pg_temp.retire(recovered)='uncertain', 'recovered identity is never classified unused';
end $$;

do $$
declare
  a text:='pending-source@example.invalid'; b text:='prior-auth@example.invalid';
  c text:='lost-cookie@example.invalid'; u uuid; provider uuid; sid uuid:=gen_random_uuid();
begin
  insert into public.club_access_grants(email) values(a),(c);
  u:=pg_temp.identity(a);
  update auth.users set email_change='elsewhere@example.invalid' where id=u;
  assert pg_temp.retire(a)='uncertain';
  update auth.users set email_change='' where id=u;
  assert pg_temp.retire(a)='uncertain', 'pending change history survives reversal';
  u:=pg_temp.identity(b);
  insert into public.club_access_grants(email) values(b);
  assert pg_temp.retire(b)='uncertain', 'unbound identity predates reservation';
  u:=pg_temp.identity(c);
  -- Fabricate inconsistent app-only evidence: it must not be ignored merely
  -- because the provider session can no longer be matched to this user.
  provider:=pg_temp.identity('independent@example.invalid');
  insert into auth.sessions(id,user_id) values(sid,provider);
  insert into ksw_access.sessions values(repeat('b',64),sid,u,gen_random_uuid(),now());
  assert pg_temp.retire(c)='used';
  delete from ksw_access.sessions where user_id=u;
  assert pg_temp.retire(c)='used', 'purged app session';
end $$;
rollback;
