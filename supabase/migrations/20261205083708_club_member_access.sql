begin;
create schema ksw_access;
revoke all on schema ksw_access from public, anon, authenticated, service_role;

-- A revoked binding is retained; a viewer cannot reuse its email, user or member ID.
create table public.club_access_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  member_id uuid unique references public.club_members(id) on delete restrict,
  email text not null unique check (email = lower(btrim(email)) and email <> ''),
  revision uuid not null default gen_random_uuid(),
  login_enabled boolean not null default false,
  finance_read boolean not null default false check (not finance_read or login_enabled)
);
alter table public.club_access_grants enable row level security;
revoke all on public.club_access_grants from public, anon, authenticated, service_role;
grant select on public.club_access_grants to service_role;
grant insert (member_id, email), update (user_id, login_enabled, finance_read)
      on public.club_access_grants to service_role;

create table ksw_access.sessions (
  digest text primary key check (digest ~ '^[0-9a-f]{64}$'),
  session_id uuid unique not null references auth.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  revision uuid not null,
  expires_at timestamptz not null
);
create index on ksw_access.sessions(user_id);
create table ksw_access.attempts (
  user_id uuid references auth.users(id) on delete cascade,
  operation text, since timestamptz not null, attempts int not null,
  primary key(user_id, operation)
);
create table ksw_access.grant_history (
  changed_at timestamptz not null default now(), grant_id uuid not null, user_id uuid,
  login_enabled boolean not null, finance_read boolean not null,
  actor text not null default 'shared_admin'
);
revoke all on all tables in schema ksw_access from public, anon, authenticated, service_role;

create function ksw_access.binding_status(member uuid, identity_id uuid, address text) returns text
language sql stable set search_path='' as $$
select case
  when member is not null and not exists(select from public.club_members m where m.id=member and m.is_active) then 'inactive'
  when identity_id is null then 'unbound'
  when not exists(select from auth.users u where u.id=identity_id and lower(u.email)=address
    and u.email_confirmed_at is not null and u.deleted_at is null and coalesce(u.email_change,'')=''
    and (u.banned_until is null or u.banned_until<=now()))
    or exists(select from auth.users other where lower(other.email)=address and other.id<>identity_id and other.deleted_at is null)
    then 'identity_unavailable'
  else 'eligible' end;
$$;

create function ksw_access.changed() returns trigger language plpgsql security definer set search_path='' as $$
declare actor_name text := 'shared_admin'; status text;
begin
  status := ksw_access.binding_status(new.member_id,new.user_id,new.email);
  if tg_op='INSERT' and status<>'unbound' then raise exception 'Reservation unavailable'; end if;
  if tg_op='UPDATE' and old.user_id is not null and new.user_id is null then
    new.login_enabled := false;
    new.finance_read := false;
    actor_name := 'auth_deletion';
  elsif tg_op='UPDATE' and old.user_id is not null and old.user_id is distinct from new.user_id then
    raise exception 'Binding cannot be transferred';
  elsif new.login_enabled or (tg_op='UPDATE' and new.user_id is distinct from old.user_id) then
    if status<>'eligible' then raise exception 'Identity unavailable'; end if;
  elsif pg_trigger_depth()>1 then
    actor_name := 'auth_email_change';
  end if;
  new.revision := gen_random_uuid();
  insert into ksw_access.grant_history(grant_id,user_id,login_enabled,finance_read,actor)
    values (new.id,coalesce(new.user_id,old.user_id),new.login_enabled,new.finance_read,actor_name);
  if tg_op='UPDATE' then delete from ksw_access.sessions where user_id=old.user_id; end if;
  return new;
end $$;
create trigger club_access_changed before insert or update on public.club_access_grants
for each row execute function ksw_access.changed();

-- An Auth email replacement must not transfer (or later revive) the old grant.
create function ksw_access.email_replaced() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.club_access_grants set login_enabled=false,finance_read=false where user_id=new.id;
  return new;
end $$;
create trigger ksw_access_email_replaced after update of email on auth.users
for each row when (lower(old.email) is distinct from lower(new.email))
execute function ksw_access.email_replaced();

create view ksw_access.eligible as
select g.* from public.club_access_grants g where g.login_enabled
and ksw_access.binding_status(g.member_id,g.user_id,g.email)='eligible';

create function public.club_access_admin_list() returns table
  (id uuid,revision uuid,member_id uuid,email text,login_enabled boolean,finance_read boolean,status text)
language sql stable security definer set search_path='' as $$
select g.id,g.revision,g.member_id,g.email,g.login_enabled,g.finance_read,
  ksw_access.binding_status(g.member_id,g.user_id,g.email)
from public.club_access_grants g order by g.email;
$$;

-- Service-only resolution for explicit provisioning; never bind on sign-in.
create function public.club_access_identity(p_email text) returns uuid
language plpgsql stable security definer set search_path='' as $$
declare uid uuid;
begin
  if not exists(select from auth.users where lower(email)=p_email and deleted_at is null) then return null; end if;
  select id into strict uid from auth.users where lower(email)=p_email and deleted_at is null;
  if not exists(select from auth.users where id=uid and email_confirmed_at is not null and coalesce(email_change,'')='')
  then raise exception 'Identity unavailable'; end if;
  return uid;
end
$$;

-- Per-binding budgets are atomic across instances. Unknown emails neither send mail
-- nor allocate rate-limit rows. Auth's own OTP expiry/replay and rate limits also apply.
create function public.club_access_attempt(p_email text,p_operation text) returns boolean
language plpgsql security definer set search_path='' as $$
declare uid uuid; allowed boolean;
begin
  if p_operation not in ('send','verify') then return false; end if;
  select user_id into uid from ksw_access.eligible where email=p_email;
  if uid is null then return false; end if;
  insert into ksw_access.attempts as a values(uid,p_operation,now(),1)
  on conflict (user_id,operation) do update set
    since=case when a.since<=now()-interval '10 minutes' then now() else a.since end,
    attempts=case when a.since<=now()-interval '10 minutes' then 1 else a.attempts+1 end
    where a.since<=now()-interval '10 minutes' or a.attempts < case when p_operation='send' then 3 else 8 end
  returning true into allowed;
  return coalesce(allowed,false);
end $$;

create function public.club_access_start(p_user uuid,p_email text,p_session uuid,p_digest text,p_expires timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  delete from ksw_access.sessions where user_id=p_user and expires_at<=now();
  insert into ksw_access.sessions(digest,user_id,revision,session_id,expires_at)
  select p_digest,g.user_id,g.revision,s.id,least(p_expires,now()+interval '1 hour')
  from ksw_access.eligible g join auth.sessions s on s.user_id=g.user_id
  where g.user_id=p_user and g.email=p_email and s.id=p_session and p_expires>now()
    and (s.not_after is null or s.not_after>now());
  return found;
end $$;

create function public.club_access_current(p_digest text) returns table(finance_read boolean)
language sql stable security definer set search_path='' as $$
select g.finance_read from ksw_access.sessions t
join ksw_access.eligible g using(user_id)
join auth.sessions s on s.id=t.session_id and s.user_id=t.user_id
left join public.club_members m on m.id=g.member_id
where t.digest=p_digest and t.revision=g.revision and t.expires_at>now() and (s.not_after is null or s.not_after>now())
and (m.id is null or m.updated_at <= s.created_at);
$$;
create function public.club_access_end(p_digest text) returns void language sql security definer set search_path='' as $$
delete from ksw_access.sessions where digest=p_digest;
$$;
revoke all on function ksw_access.binding_status(uuid,uuid,text),ksw_access.changed(), ksw_access.email_replaced() from public,anon,authenticated;
revoke all on function public.club_access_admin_list() from public,anon,authenticated;
grant execute on function public.club_access_admin_list() to service_role;
revoke all on function public.club_access_identity(text),public.club_access_attempt(text,text),
 public.club_access_start(uuid,text,uuid,text,timestamptz),public.club_access_current(text),public.club_access_end(text)
from public,anon,authenticated;
grant execute on function public.club_access_identity(text),public.club_access_attempt(text,text),
 public.club_access_start(uuid,text,uuid,text,timestamptz),public.club_access_current(text),public.club_access_end(text)
to service_role;
commit;
