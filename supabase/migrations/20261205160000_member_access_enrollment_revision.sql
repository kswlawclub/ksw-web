begin;

-- Read-only release preflight, under the actual migration/SECURITY DEFINER
-- owner. Never "fix" a failure by granting Auth DML to an API role.
do $$
declare t regclass;
begin
  if not has_schema_privilege('auth','usage') or not has_schema_privilege('ksw_access','create') then
    raise exception 'Enrollment migration owner lacks required schema access';
  end if;
  foreach t in array array['auth.users'::regclass,'auth.identities'::regclass,'auth.sessions'::regclass,
    'auth.refresh_tokens'::regclass,'auth.one_time_tokens'::regclass,'auth.audit_log_entries'::regclass,
    'ksw_access.grant_history'::regclass,'ksw_access.sessions'::regclass,'public.club_access_grants'::regclass,
    'public.club_members'::regclass] loop
    if not has_table_privilege(t,'select') or row_security_active(t) then
      raise exception 'Enrollment migration owner lacks unfiltered evidence access to %',t;
    end if;
  end loop;
  foreach t in array array['auth.users'::regclass,'auth.identities'::regclass,'auth.sessions'::regclass,
    'ksw_access.sessions'::regclass] loop
    if not has_table_privilege(t,'trigger') then raise exception 'Missing trigger privilege on %',t; end if;
  end loop;
  if not has_table_privilege('auth.users','update') or not has_any_column_privilege('public.club_members','update')
    or has_table_privilege('service_role','public.club_access_grants','insert,update,delete,truncate,trigger')
  then raise exception 'Unsupported enrollment owner or service-role privileges'; end if;
end $$;

-- Preserve both V1 unique constraints. Only the active member slot can be
-- released. Unlike user_id, retired_auth_id survives an Auth hard delete.
alter table public.club_access_grants
  add column history_complete boolean not null default false,
  add column retired_at timestamptz,
  add column retired_member_id uuid references public.club_members(id) on delete restrict,
  add column retired_auth_id uuid,
  add column retirement_basis text,
  add column replacement_id uuid references public.club_access_grants(id) deferrable initially deferred,
  add constraint retired_grant_disabled check
    ((retired_at is null and retirement_basis is null) or (retired_at is not null and member_id is null
     and not login_enabled and not finance_read and retirement_basis is not null
     and retirement_basis in ('unused','legacy_member_reverified')));
alter table public.club_access_grants alter column history_complete set default true;
create index club_access_retired_identity on public.club_access_grants(retired_auth_id)
  where retired_auth_id is not null;
create index club_access_history_identity on ksw_access.grant_history(user_id,grant_id);

-- Monotonic evidence, not a copy of credentials or sessions. No cascading FK.
create table ksw_access.identity_addresses (
  user_id uuid not null, email text not null, ambiguous boolean not null,
  created_for uuid, birth_xid xid8, legacy_identity boolean not null default false, legacy_revoked_grant uuid,
  primary key(user_id,email)
);
create index on ksw_access.identity_addresses(email,user_id);
create table ksw_access.successful_users (user_id uuid primary key);
revoke all on ksw_access.identity_addresses, ksw_access.successful_users
  from public,anon,authenticated,service_role;

lock table auth.users in share row exclusive mode;
insert into ksw_access.identity_addresses(user_id,email,ambiguous,legacy_identity,legacy_revoked_grant)
  select distinct u.id,lower(btrim(address)),u.deleted_at is not null
    or nullif(u.email_change,'') is not null or u.email_change_sent_at is not null
    or nullif(u.email_change_token_new,'') is not null or nullif(u.email_change_token_current,'') is not null
    or coalesce(u.email_change_confirm_status,0)<>0,true,g.id
    from auth.users u
  cross join lateral unnest(array[u.email,u.email_change]) address
  left join public.club_access_grants g on g.user_id=u.id and g.email=lower(btrim(address))
    and g.member_id is not null and not g.login_enabled and not g.finance_read
  where nullif(btrim(address),'') is not null;

-- Address-scoped predicate locks cover absent rows too. GoTrue and this rare
-- admin operation share keys only for the particular addresses in flight.
create function ksw_access.lock_addresses(addresses text[], try_only boolean) returns void
language plpgsql set search_path='' as $$
declare k bigint;
begin
  for k in select distinct hashtextextended(lower(btrim(x)),160000)
    from unnest(addresses) x where nullif(btrim(x),'') is not null order by 1
  loop
    if try_only then
      if not pg_try_advisory_xact_lock(k) then raise lock_not_available; end if;
    else perform pg_advisory_xact_lock(k);
    end if;
  end loop;
end $$;

create function ksw_access.observe_user() returns trigger
language plpgsql security definer set search_path='' as $$
declare address text; ambiguous_now boolean; reservation uuid;
begin
  perform ksw_access.lock_addresses(array[old.email,old.email_change,new.email,new.email_change],false);
  if tg_op='DELETE' or (tg_op='UPDATE' and old.id<>new.id) then
    update ksw_access.identity_addresses set ambiguous=true where user_id=old.id;
    if old.last_sign_in_at is not null then
      insert into ksw_access.successful_users values(old.id) on conflict do nothing;
    end if;
    if tg_op='DELETE' then return old; end if;
  end if;
  ambiguous_now := new.deleted_at is not null or new.email_change_sent_at is not null
    or nullif(new.email_change,'') is not null
    or nullif(new.email_change_token_new,'') is not null
    or nullif(new.email_change_token_current,'') is not null
    or coalesce(new.email_change_confirm_status,0)<>0
    or (tg_op='UPDATE' and (lower(old.email) is distinct from lower(new.email) or old.id<>new.id));
  if ambiguous_now then
    update ksw_access.identity_addresses set ambiguous=true where user_id=new.id and not ambiguous;
  end if;
  -- GoTrue admin.createUser may set app_metadata in a second statement of
  -- its creation transaction. A later transaction cannot mint this receipt.
  if tg_op='INSERT' or exists(select from ksw_access.identity_addresses a
    where a.user_id=new.id and a.email=lower(btrim(new.email)) and a.birth_xid=pg_current_xact_id()) then
    select id into reservation from public.club_access_grants
    where email=lower(btrim(new.email)) and retired_at is null
      and new.raw_app_meta_data->>'ksw_enrollment_id'=id::text;
  end if;
  for address in select distinct lower(btrim(x))
      from unnest(array[new.email,new.email_change]) x where nullif(btrim(x),'') is not null
  loop
    insert into ksw_access.identity_addresses as a(user_id,email,ambiguous,created_for,birth_xid)
      values(new.id,address,ambiguous_now,reservation,case when tg_op='INSERT' then pg_current_xact_id() end)
    on conflict(user_id,email) do update set ambiguous=a.ambiguous or excluded.ambiguous,
      created_for=coalesce(a.created_for,excluded.created_for)
      where (excluded.ambiguous and not a.ambiguous) or (excluded.created_for is not null and a.created_for is null);
  end loop;
  return new;
end $$;
create trigger ksw_access_observe_user after insert or update of id,email,email_change,
  email_change_token_new,email_change_token_current,email_change_confirm_status,
  email_change_sent_at,deleted_at or delete on auth.users
  for each row execute function ksw_access.observe_user();
create trigger ksw_access_observe_creation_receipt after update of raw_app_meta_data on auth.users
  for each row when ((old.raw_app_meta_data->>'ksw_enrollment_id') is distinct from
                     (new.raw_app_meta_data->>'ksw_enrollment_id'))
  execute function ksw_access.observe_user();

create function ksw_access.lock_provider_identity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform ksw_access.lock_addresses(array[old.identity_data->>'email',new.identity_data->>'email'],false);
  return null;
end $$;
create trigger ksw_access_lock_provider_identity after insert or update of identity_data,user_id,provider
  or delete on auth.identities for each row execute function ksw_access.lock_provider_identity();

-- Record only the loss of evidence, not normal token issuance, refresh or reads.
create function ksw_access.remember_success() returns trigger
language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
  if tg_table_name='users' then uid:=old.id; else uid:=old.user_id; end if;
  insert into ksw_access.successful_users values(uid) on conflict do nothing;
  return null;
end $$;
create trigger ksw_access_remember_signin after update of last_sign_in_at on auth.users
  for each row when (old.last_sign_in_at is not null and new.last_sign_in_at is null)
  execute function ksw_access.remember_success();
create trigger ksw_access_remember_session after delete or update of user_id on auth.sessions
  for each row execute function ksw_access.remember_success();
create trigger ksw_access_remember_session after delete or update of user_id on ksw_access.sessions
  for each row execute function ksw_access.remember_success();

create function ksw_access.retired_identity(uid uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from public.club_access_grants where retired_auth_id=uid)
    or exists(select from ksw_access.identity_addresses a join public.club_access_grants g
      on g.email=a.email where a.user_id=uid and g.retired_at is not null);
$$;

-- Keep the exact V1 projection and both session issuers. An enabled row whose
-- Auth ID subsequently touched a retired address cannot regain cookie rights.
create or replace view ksw_access.eligible as
select g.id,g.user_id,g.member_id,g.email,g.revision,g.login_enabled,g.finance_read
from public.club_access_grants g where g.login_enabled and g.retired_at is null
  and not ksw_access.retired_identity(g.user_id)
  and ksw_access.binding_status(g.member_id,g.user_id,g.email)='eligible';

-- Runs before the V1 changed trigger. Service ACLs do not include any of the
-- new columns. Auth can still clear its FK and V1 can still revoke on change.
create function ksw_access.guard_retirement() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and old.retired_at is not null then
    if pg_trigger_depth()>1 and old.user_id is not null and new.user_id is null
       and not exists(select from auth.users where id=old.user_id) then return new; end if;
    raise exception 'Enrollment retired' using errcode='23514';
  end if;
  if new.retired_at is null and (tg_op='INSERT' or new.login_enabled
      or (new.user_id is not null and new.user_id is distinct from old.user_id)) then
    if current_setting('transaction_isolation') not in ('read committed','read uncommitted')
       or ksw_access.retired_identity(new.user_id)
       or exists(select from auth.users u where lower(btrim(u.email))=new.email
                 and ksw_access.retired_identity(u.id)) then
      raise exception 'Identity unavailable' using errcode='23514';
    end if;
  end if;
  return new;
end $$;
create trigger club_access_before_retirement before insert or update on public.club_access_grants
  for each row execute function ksw_access.guard_retirement();

create or replace function ksw_access.email_replaced() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.club_access_grants set login_enabled=false,finance_read=false
    where user_id=new.id and retired_at is null;
  return new;
end $$;

create or replace function public.club_access_admin_list() returns table
  (id uuid,revision uuid,member_id uuid,email text,login_enabled boolean,finance_read boolean,status text)
language sql stable security definer set search_path='' as $$
  select g.id,g.revision,g.member_id,g.email,g.login_enabled,g.finance_read,
    case when ksw_access.retired_identity(g.user_id) then 'identity_unavailable'
      else ksw_access.binding_status(g.member_id,g.user_id,g.email) end
  from public.club_access_grants g where g.retired_at is null order by g.email;
$$;

create function public.club_access_retire_unused(p_id uuid,p_revision uuid,p_old_email text,p_new_email text,
  p_legacy_reviewed boolean default false)
returns text language plpgsql security definer set search_path='' as $$
declare
  g public.club_access_grants%rowtype;
  u auth.users%rowtype;
  address text := lower(btrim(p_new_email));
  original text := lower(btrim(p_old_email));
  uid uuid;
  replacement uuid;
begin
  if p_legacy_reviewed is null or p_id is null or p_revision is null or original is null or length(original)>254
     or original !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or (address is not null and (length(address)>254 or address=original
       or address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')) then
    return 'invalid';
  end if;
  if current_setting('transaction_isolation') not in ('read committed','read uncommitted') then
    return 'uncertain';
  end if;

  perform ksw_access.lock_addresses(array[original,address],true);
  select * into g from public.club_access_grants where id=p_id for update nowait;
  if not found or g.revision<>p_revision or g.email<>original or g.retired_at is not null then
    return 'stale';
  end if;

  -- FOR UPDATE also conflicts with FK key-share locks when either kind of
  -- session is minted. Check live and lost evidence in a single MVCC snapshot.
  perform from auth.users where id=g.user_id or lower(btrim(email))=original for update nowait;
  select id into uid from auth.users where lower(btrim(email))=original;
  if exists(select from ksw_access.successful_users s where s.user_id=g.user_id
    or exists(select from ksw_access.identity_addresses a where a.email=g.email and a.user_id=s.user_id)
    or exists(select from ksw_access.grant_history h where h.grant_id=g.id and h.user_id=s.user_id))
    or exists(select from auth.sessions where user_id in (uid,g.user_id))
    or exists(select from ksw_access.sessions where user_id in (uid,g.user_id))
    or exists(select from auth.users where id in (uid,g.user_id) and last_sign_in_at is not null)
    or exists(select from auth.refresh_tokens where user_id in (uid::text,g.user_id::text))
    -- Legacy logs may retain positive evidence after logout. Unknown or
    -- disabled provider logging is never a substitute for the other checks.
    or exists(select from auth.audit_log_entries l where l.payload->>'action'
      in ('login','logout','token_refreshed') and (l.payload->>'actor_id' in (uid::text,g.user_id::text)
      or lower(l.payload->>'actor_username')=original))
  then return 'used'; end if;
  if exists(select from ksw_access.grant_history h where h.grant_id=g.id
    and (h.actor<>'shared_admin'
      or (h.user_id is not null and h.user_id is distinct from g.user_id)))
  then return 'uncertain'; end if;

  if exists(select from ksw_access.identity_addresses a where a.email=original
      and (a.ambiguous or a.user_id is distinct from uid or (a.legacy_identity and g.history_complete)))
    or exists(select from auth.identities where email=original and user_id is distinct from uid)
    or (g.user_id is not null and g.user_id is distinct from uid)
  then return 'uncertain'; end if;
  if uid is not null then
    select * into strict u from auth.users where id=uid;
    if u.deleted_at is not null or u.email_confirmed_at is null or u.banned_until>now()
       or u.is_sso_user or u.is_anonymous or u.is_super_admin or nullif(u.phone,'') is not null
       or nullif(u.phone_change,'') is not null or u.reauthentication_sent_at is not null
       or nullif(u.email_change,'') is not null or nullif(u.email_change_token_new,'') is not null
       or nullif(u.email_change_token_current,'') is not null or coalesce(u.email_change_confirm_status,0)<>0
       or exists(select from auth.one_time_tokens where user_id=uid
          and token_type in ('email_change_token_current','email_change_token_new'))
       or not exists(select from ksw_access.identity_addresses a where a.user_id=uid and a.email=original
          and not a.ambiguous and (g.user_id=uid or
            (a.created_for=g.id and u.raw_app_meta_data->>'ksw_enrollment_id'=g.id::text)))
       or not exists(select from auth.identities where user_id=uid and provider='email')
       or exists(select from auth.identities i where i.user_id=uid
          and (i.provider<>'email' or i.provider_id<>uid::text
               or lower(i.identity_data->>'email') is distinct from original))
       or exists(select from ksw_access.grant_history h where h.user_id=uid and h.grant_id<>g.id)
       or ksw_access.retired_identity(uid)
    then return 'uncertain'; end if;
  end if;
  if address is not null then
    if exists(select from public.club_access_grants where email=address)
      or exists(select from ksw_access.identity_addresses where email=address)
      or exists(select from auth.identities where email=address)
      or exists(select from auth.audit_log_entries l where l.payload->>'action'
        in ('login','logout','token_refreshed') and lower(l.payload->>'actor_username')=address)
    then return 'conflict'; end if;
    if g.member_id is not null then
      perform from public.club_members where id=g.member_id and is_active for share nowait;
      if not found then return 'uncertain'; end if;
    end if;
    replacement := gen_random_uuid();
  end if;
  -- V1 cannot disprove a vanished, never-bound Auth account. No automatic
  -- legacy correction/cancellation. This distinct, attested member recovery
  -- requires a revoked binding witnessed at cutover, and never grants access.
  if not g.history_complete then
    if g.member_id is null or g.user_id is null or address is null or g.login_enabled or g.finance_read
      or not exists(select from ksw_access.identity_addresses a where a.user_id=g.user_id
        and a.email=original and a.legacy_revoked_grant=g.id)
      or (select count(*) from ksw_access.grant_history h where h.grant_id=g.id and h.user_id is null)<>1
      or not exists(select from ksw_access.grant_history h where h.grant_id=g.id and h.user_id=g.user_id
        and h.login_enabled)
      or not exists(select from ksw_access.grant_history h where h.grant_id=g.id and h.user_id=g.user_id
        and not h.login_enabled and not h.finance_read)
    then return 'uncertain'; end if;
    if not p_legacy_reviewed then return 'legacy_review'; end if;
  elsif p_legacy_reviewed then return 'invalid';
  end if;
  update public.club_access_grants set retired_at=clock_timestamp(),retired_auth_id=uid,
    retired_member_id=g.member_id,member_id=null,
    retirement_basis=case when p_legacy_reviewed then 'legacy_member_reverified' else 'unused' end,
    replacement_id=replacement,login_enabled=false,finance_read=false where id=g.id;
  if replacement is null then return 'canceled'; end if;
  insert into public.club_access_grants(id,member_id,email) values(replacement,g.member_id,address);
  return 'corrected';
exception when lock_not_available or deadlock_detected then return 'busy';
          when unique_violation then return 'conflict';
end $$;
revoke all on function ksw_access.observe_user(),ksw_access.remember_success(),
  ksw_access.lock_addresses(text[],boolean),ksw_access.lock_provider_identity(),
  ksw_access.retired_identity(uuid),ksw_access.guard_retirement()
  from public,anon,authenticated,service_role;
revoke all on function public.club_access_retire_unused(uuid,uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.club_access_retire_unused(uuid,uuid,text,text,boolean) to service_role;
commit;
