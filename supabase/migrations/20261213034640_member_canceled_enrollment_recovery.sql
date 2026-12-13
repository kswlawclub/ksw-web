begin;
set local lock_timeout='3s';

do $$
declare t regclass;
begin
  foreach t in array array['auth.users'::regclass,'auth.identities'::regclass,'auth.sessions'::regclass,
    'auth.refresh_tokens'::regclass,'auth.one_time_tokens'::regclass,'auth.audit_log_entries'::regclass,
    'auth.mfa_factors'::regclass,'ksw_access.sessions'::regclass,'ksw_access.grant_history'::regclass,
    'ksw_access.identity_addresses'::regclass,'ksw_access.successful_users'::regclass,'public.club_members'::regclass]
  loop
    if not has_table_privilege(t,'select') or row_security_active(t) then
      raise exception 'Recovery requires unfiltered evidence access to %',t; end if;
  end loop;
  if not has_table_privilege('auth.identities','trigger') or not has_table_privilege('auth.users','trigger')
    or not has_table_privilege('auth.users','update')
    or not has_any_column_privilege('public.club_members','update') then
    raise exception 'Recovery owner cannot install the provider guard or lock the required records'; end if;
end $$;

-- Keep each historical row and globally unique UID. An address may have one
-- current grant; the insert trigger below continues to reserve historical addresses.
lock table public.club_access_grants in access exclusive mode;
create unique index club_access_current_email on public.club_access_grants(email) where retired_at is null;
create index club_access_address_history on public.club_access_grants(email);
alter table public.club_access_grants drop constraint club_access_grants_email_key;

create table ksw_access.canceled_recoveries (
  source uuid primary key references public.club_access_grants(id),
  source_revision uuid not null, member_id uuid not null references public.club_members(id),
  email text not null unique, old_uid uuid not null unique, child uuid not null unique default gen_random_uuid(),
  parking_email text not null unique default (gen_random_uuid()::text||'@retired.invalid'),
  verified_at timestamptz not null default clock_timestamp(), parked_at timestamptz, parking_xid xid8,
  new_uid uuid unique check (new_uid<>old_uid), bound_at timestamptz
);
revoke all on ksw_access.canceled_recoveries from public,anon,authenticated,service_role;

-- The old UID, including any surviving provider credential, stays retired.
-- Only the newly created, explicitly witnessed UID may use its birth address.
create or replace function ksw_access.retired_identity(uid uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from public.club_access_grants where retired_auth_id=uid)
    or exists(select from ksw_access.identity_addresses a join public.club_access_grants g
      on g.email=a.email where a.user_id=uid and g.retired_at is not null
      and not exists(select from ksw_access.canceled_recoveries r where r.source=g.id and
        r.new_uid=uid and r.child=a.created_for and r.email=a.email and not a.ambiguous));
$$;

create function ksw_access.guard_reserved_email() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform ksw_access.lock_addresses(array[new.email],true);
  if exists(select from public.club_access_grants g where g.email=new.email and g.retired_at is not null
    and not exists(select from ksw_access.canceled_recoveries r where r.source=g.id and r.email=new.email
      and r.member_id=new.member_id and r.child=new.id and r.parked_at is not null and r.new_uid is null))
  then raise exception 'Address reserved' using errcode='23505'; end if;
  return new;
end $$;
create trigger club_access_before_reserved_email before insert on public.club_access_grants
for each row execute function ksw_access.guard_reserved_email();

create function ksw_access.never_used(uid uuid,address text) returns boolean
language sql stable set search_path='' as $$
  select exists(select from auth.users where id=uid and last_sign_in_at is null and
    nullif(recovery_token,'') is null and nullif(confirmation_token,'') is null and
    nullif(reauthentication_token,'') is null and reauthentication_sent_at is null)
    and not exists(select from ksw_access.successful_users where user_id=uid)
    and not exists(select from auth.sessions where user_id=uid)
    and not exists(select from auth.refresh_tokens where user_id=uid::text)
    and not exists(select from ksw_access.sessions where user_id=uid)
    and not exists(select from auth.one_time_tokens where user_id=uid)
    and not exists(select from auth.mfa_factors where user_id=uid)
    and not exists(select from auth.audit_log_entries where payload->>'action' in ('login','logout','token_refreshed')
      and (payload->>'actor_id'=uid::text or lower(btrim(payload->>'actor_username'))=address));
$$;

create function ksw_access.provable_cancellation(g public.club_access_grants) returns boolean
language sql stable set search_path='' as $$
  select g.retirement_basis='unused' and g.history_complete and g.retired_at is not null
    and g.member_id is null and g.retired_member_id is not null and g.replacement_id is null
    and g.retired_auth_id=g.user_id and not g.login_enabled and not g.finance_read
    and exists(select from public.club_members where id=g.retired_member_id and is_active)
    and not exists(select from public.club_access_grants where member_id=g.retired_member_id)
    and not exists(select from public.club_access_grants where id<>g.id and (email=g.email or retired_auth_id=g.user_id))
    and (select count(*) from public.club_access_grants where replacement_id=g.id)<=1
    and not exists(select from public.club_access_grants parent join public.club_access_grants earlier
      on earlier.replacement_id=parent.id where parent.replacement_id=g.id)
    and not exists(select from public.club_access_grants where replacement_id=g.id and
      (retired_member_id is distinct from g.retired_member_id or retirement_basis is distinct from 'unused' or not history_complete))
    and exists(select from auth.users u where u.id=g.user_id and lower(btrim(u.email))=g.email
      and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
      and u.role='authenticated' and not u.is_anonymous and not u.is_sso_user and not coalesce(u.is_super_admin,false)
      and u.raw_app_meta_data->>'provider'='email' and u.raw_app_meta_data->'providers'='["email"]'::jsonb
      and u.raw_app_meta_data->>'ksw_enrollment_id'=g.id::text and nullif(u.email_change,'') is null
      and u.email_change_sent_at is null and nullif(u.email_change_token_new,'') is null
      and nullif(u.email_change_token_current,'') is null and coalesce(u.email_change_confirm_status,0)=0
      and nullif(u.phone,'') is null and nullif(u.phone_change,'') is null)
    and not exists(select from auth.users where id<>g.user_id and (lower(btrim(email))=g.email or lower(btrim(email_change))=g.email))
    and (select count(*) from auth.identities where user_id=g.user_id or lower(email)=g.email)=1
    and exists(select from auth.identities where user_id=g.user_id and provider_id=g.user_id::text
      and provider='email' and identity_data->>'sub'=g.user_id::text and lower(btrim(email))=g.email)
    and (select count(*) from ksw_access.identity_addresses where user_id=g.user_id or email=g.email)=1
    and exists(select from ksw_access.identity_addresses where user_id=g.user_id and email=g.email
      and created_for=g.id and not ambiguous and not legacy_identity)
    and exists(select from ksw_access.grant_history where grant_id=g.id and user_id=g.user_id)
    and not exists(select from ksw_access.grant_history where
      (grant_id=g.id and (actor<>'shared_admin' or (user_id is not null and user_id<>g.user_id))) or
      (user_id=g.user_id and grant_id<>g.id))
    and ksw_access.never_used(g.user_id,g.email);
$$;

-- Read-only offer, then separately attested compare-and-set. A durable receipt
-- makes interrupted provider/registry calls resumable without new privileges.
create function public.club_access_canceled_recovery(p_member uuid,p_email text,p_source uuid default null,p_revision uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.club_access_grants%rowtype; r ksw_access.canceled_recoveries%rowtype; c public.club_access_grants%rowtype;
begin
  if current_setting('transaction_isolation')<>'read committed' or p_email is null or length(p_email)>254
    or p_member is null or (p_source is null)<>(p_revision is null) then return null; end if;
  perform ksw_access.lock_addresses(array[p_email],true);
  perform from public.club_members where id=p_member and is_active for update nowait;
  if not found then return null; end if;
  select * into strict g from public.club_access_grants where email=p_email and retired_member_id=p_member
    and retired_at is not null and replacement_id is null for update nowait;
  if p_source is not null and (p_source<>g.id or p_revision<>g.revision) then return null; end if;
  select * into r from ksw_access.canceled_recoveries where source=g.id for update nowait;
  if found and (r.source_revision<>g.revision or r.member_id<>p_member or r.email<>p_email or r.new_uid is not null)
    then return null; end if;
  if exists(select from public.club_access_grants where member_id=p_member and id is distinct from r.child)
    then return null; end if;
  perform from auth.users where id=g.retired_auth_id for update nowait;
  if not found then return null; end if;
  if r.parked_at is null and ksw_access.provable_cancellation(g) is not true then return null; end if;
  if p_source is null then return jsonb_build_object('id',g.id,'revision',g.revision); end if;
  if r.source is null then
    insert into ksw_access.canceled_recoveries(source,source_revision,member_id,email,old_uid)
      values(g.id,g.revision,p_member,p_email,g.retired_auth_id) returning * into r;
  end if;
  if r.parked_at is null then return jsonb_build_object('park',r.old_uid,'address',r.parking_email); end if;
  if not exists(select from auth.users where id=r.old_uid and email=r.parking_email and banned_until>now())
    or not exists(select from auth.identities where user_id=r.old_uid and email=r.parking_email)
    then return null; end if;
  select * into c from public.club_access_grants where id=r.child for update nowait;
  if not found then
    if exists(select from auth.users where lower(btrim(email))=p_email or lower(btrim(email_change))=p_email)
      or exists(select from auth.identities where lower(email)=p_email)
      or exists(select from ksw_access.identity_addresses where email=p_email and user_id<>r.old_uid)
      then return null; end if;
    insert into public.club_access_grants(id,member_id,email) values(r.child,p_member,p_email) returning * into c;
  end if;
  if c.member_id is distinct from p_member or c.retired_at is not null or c.email<>p_email or c.user_id is not null
     or c.login_enabled or c.finance_read then return null; end if;
  return jsonb_build_object('id',c.id,'revision',c.revision,'email',c.email);
exception when no_data_found or too_many_rows or lock_not_available or deadlock_detected or unique_violation then return null;
end $$;

-- GoTrue owns the email/identity changes. Recheck under its actual transaction
-- and roll the whole provider update back if provenance or non-use changed.
create function ksw_access.guard_parking() returns trigger
language plpgsql security definer set search_path='' as $$
declare r ksw_access.canceled_recoveries%rowtype; g public.club_access_grants%rowtype;
begin
  select * into r from ksw_access.canceled_recoveries where old_uid=old.user_id and parking_email=new.identity_data->>'email' for update nowait;
  if not found then return new; end if;
  perform ksw_access.lock_addresses(array[r.email,r.parking_email],true);
  perform from public.club_members where id=r.member_id and is_active for update nowait;
  if not found then raise exception 'Recovery unavailable'; end if;
  select * into strict g from public.club_access_grants where id=r.source for update nowait;
  perform from auth.users where id=r.old_uid for update nowait;
  if current_setting('transaction_isolation')<>'read committed' or r.parked_at is not null or
    old.email is distinct from r.email or new.user_id is distinct from old.user_id or
    g.revision<>r.source_revision or ksw_access.provable_cancellation(g) is not true or
    exists(select from ksw_access.identity_addresses where email=r.parking_email)
    then raise exception 'Recovery unavailable'; end if;
  update ksw_access.canceled_recoveries set parked_at=clock_timestamp(),parking_xid=pg_current_xact_id() where source=r.source;
  return new;
end $$;
create trigger ksw_access_guard_parking before update of identity_data on auth.identities
  for each row when (old.identity_data->>'email' is distinct from new.identity_data->>'email'
    and new.identity_data->>'email' like '%@retired.invalid')
  execute function ksw_access.guard_parking();

-- If the identity vanished or was recreated, GoTrue may INSERT instead of
-- updating it. Never rename/ban on this path without the same-transaction proof.
create function ksw_access.require_parking_witness() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select from ksw_access.canceled_recoveries where parking_email=new.email and
    (old_uid<>new.id or parking_xid is distinct from pg_current_xact_id()))
    then raise exception 'Recovery parking not witnessed'; end if;
  return new;
end $$;
create trigger ksw_access_require_parking_witness before update of email,banned_until on auth.users
  for each row when (new.email like '%@retired.invalid' and
    (new.email is distinct from old.email or new.banned_until is distinct from old.banned_until))
  execute function ksw_access.require_parking_witness();

-- GoTrue updates the email identity, user email and ban in that order.
-- An identity-only change must never leave a committed parking receipt.
create function ksw_access.verify_parking_commit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from auth.users where id=new.old_uid and email=new.parking_email
      and deleted_at is null and banned_until>now())
    or not exists(select from auth.identities where user_id=new.old_uid and email=new.parking_email and provider='email')
    or not ksw_access.never_used(new.old_uid,new.email)
  then raise exception 'Recovery parking incomplete'; end if;
  return null;
end $$;
create constraint trigger ksw_access_verify_park after update on ksw_access.canceled_recoveries
  deferrable initially deferred for each row when (old.parked_at is null and new.parked_at is not null)
  execute function ksw_access.verify_parking_commit();

create function ksw_access.guard_recovered_birth() returns trigger
language plpgsql security definer set search_path='' as $$
declare r ksw_access.canceled_recoveries%rowtype;
begin
  select * into r from ksw_access.canceled_recoveries where child=new.id for update nowait;
  if not found then return new; end if;
  perform ksw_access.lock_addresses(array[new.email],true);
  perform from public.club_members where id=r.member_id and is_active for update nowait;
  if not found then raise exception 'Recovery unavailable'; end if;
  perform from auth.users where id=new.user_id for update nowait;
  if not found or r.parked_at is null or r.new_uid is not null or new.user_id=r.old_uid or new.login_enabled or new.finance_read
    or new.member_id is distinct from r.member_id or new.email<>r.email
    or not exists(select from ksw_access.identity_addresses a join auth.users u on u.id=a.user_id where a.user_id=new.user_id
      and a.email=r.email and a.created_for=new.id and not a.ambiguous and not a.legacy_identity
      and u.raw_app_meta_data->>'ksw_enrollment_id'=new.id::text and u.email=r.email and u.email_confirmed_at is not null
      and u.deleted_at is null and u.raw_app_meta_data->>'provider'='email' and u.raw_app_meta_data->'providers'='["email"]'::jsonb
      and u.role='authenticated' and not u.is_anonymous and not u.is_sso_user and not coalesce(u.is_super_admin,false)
      and nullif(u.phone,'') is null and nullif(u.phone_change,'') is null and nullif(u.email_change,'') is null
      and u.email_change_sent_at is null and nullif(u.email_change_token_new,'') is null
      and nullif(u.email_change_token_current,'') is null and coalesce(u.email_change_confirm_status,0)=0)
    or exists(select from auth.users where id<>new.user_id and (lower(btrim(email))=r.email or lower(btrim(email_change))=r.email))
    or (select count(*) from auth.identities where user_id=new.user_id or email=r.email)<>1
    or not exists(select from auth.identities where user_id=new.user_id and provider='email'
      and provider_id=new.user_id::text and identity_data->>'sub'=new.user_id::text and email=r.email)
    or exists(select from ksw_access.identity_addresses where (user_id=new.user_id and email<>r.email)
      or (email=r.email and user_id not in(r.old_uid,new.user_id)))
    or not ksw_access.never_used(new.user_id,r.email)
    then raise exception 'Recovery unavailable'; end if;
  update ksw_access.canceled_recoveries set new_uid=new.user_id,bound_at=clock_timestamp() where source=r.source;
  return new;
end $$;
-- Alphabetically before the existing retirement guard. Both run in the same transaction.
create trigger club_access_before_recovered_birth before update of user_id on public.club_access_grants
  for each row when (old.user_id is null and new.user_id is not null) execute function ksw_access.guard_recovered_birth();
revoke all on function ksw_access.guard_reserved_email(),ksw_access.never_used(uuid,text),
  ksw_access.provable_cancellation(public.club_access_grants),ksw_access.guard_parking(),ksw_access.require_parking_witness(),
  ksw_access.verify_parking_commit(),ksw_access.guard_recovered_birth(),
  public.club_access_canceled_recovery(uuid,text,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.club_access_canceled_recovery(uuid,text,uuid,uuid) to service_role;

-- Only the sealed predecessor is historical evidence rather than a competing
-- owner for this specific *new* binding. All other identity evidence remains.
create function ksw_access.parked_predecessor(previous_uid uuid,current_uid uuid,address text) returns boolean
language sql stable set search_path='' as $$
  select exists(select from ksw_access.canceled_recoveries r join auth.users u on u.id=r.old_uid
    where r.email=address and r.old_uid=previous_uid and r.new_uid=current_uid and r.bound_at is not null
      and u.email=r.parking_email and u.banned_until>now() and u.deleted_at is null);
$$;
revoke all on function ksw_access.parked_predecessor(uuid,uuid,text) from public,anon,authenticated,service_role;

-- Preserve V1.4 used correction and V1.2 unused cancellation/correction for
-- the new binding. Only the competing-address predicate changes in each body.
create or replace function ksw_access.single_email_owner(uid uuid, address text) returns boolean
language sql stable set search_path='' as $$
  select exists(select from auth.users u where u.id=uid and lower(btrim(u.email))=address
    and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
    and not coalesce(u.is_super_admin,false) and not u.is_anonymous and not u.is_sso_user
    and u.role='authenticated' and u.raw_app_meta_data->>'provider'='email'
    and u.raw_app_meta_data->'providers'='["email"]'::jsonb
    and nullif(u.phone,'') is null and nullif(u.phone_change,'') is null
    and nullif(u.email_change,'') is null and u.email_change_sent_at is null
    and nullif(u.email_change_token_new,'') is null and nullif(u.email_change_token_current,'') is null
    and coalesce(u.email_change_confirm_status,0)=0 and u.reauthentication_sent_at is null)
  and not exists(select from auth.mfa_factors where user_id=uid)
  and not exists(select from auth.one_time_tokens where user_id=uid and token_type in
    ('email_change_token_current','email_change_token_new'))
  and not exists(select from auth.users where id<>uid and
    (lower(btrim(email))=address or lower(btrim(email_change))=address))
  and (select count(*) from auth.identities where user_id=uid or lower(email)=address)=1
  and exists(select from auth.identities where user_id=uid and provider='email'
    and provider_id=uid::text and lower(btrim(identity_data->>'email'))=address)
  and (select count(*) from ksw_access.identity_addresses where (user_id=uid or email=address)
    and not ksw_access.parked_predecessor(user_id,uid,address))=1
  and exists(select from ksw_access.identity_addresses where user_id=uid and email=address and not ambiguous)
  and not ksw_access.retired_identity(uid);
$$;
create or replace function public.club_access_retire_unused(p_id uuid,p_revision uuid,p_old_email text,p_new_email text,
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
      and not ksw_access.parked_predecessor(a.user_id,uid,original)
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
commit;
