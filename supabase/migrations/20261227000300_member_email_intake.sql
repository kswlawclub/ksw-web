begin;

-- One private switch serializes open/close, the rolling limits and submissions.
create table ksw_access.email_intake (
  singleton boolean primary key default true check (singleton),
  accepting boolean not null default false,
  revision uuid not null default gen_random_uuid(),
  window_start timestamptz not null default now(),
  attempts integer not null default 0 check (attempts between 0 and 180)
);
insert into ksw_access.email_intake default values;

create table ksw_access.email_requests (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.club_members(id) on delete restrict,
  email text not null check (email = lower(btrim(email)) and octet_length(email) between 5 and 254),
  created_at timestamptz not null default now(),
  state text not null default 'pending' check (state in ('pending','reviewed','rejected','completed')),
  reviewed_at timestamptz,
  revision uuid not null default gen_random_uuid(),
  check ((state = 'pending') = (reviewed_at is null)),
  unique (member_id, email)
);
create index email_requests_recent on ksw_access.email_requests(created_at);
create index email_requests_address on ksw_access.email_requests(email);
alter table ksw_access.email_intake enable row level security;
alter table ksw_access.email_requests enable row level security;
revoke all on ksw_access.email_intake, ksw_access.email_requests from public, anon, authenticated, service_role;

create function public.club_intake_status()
returns table(accepting boolean, revision uuid)
language sql stable security definer set search_path = '' as $$
  select s.accepting,s.revision from ksw_access.email_intake s;
$$;

create function public.club_intake_switch(p_revision uuid, p_open boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update ksw_access.email_intake set accepting=p_open, revision=gen_random_uuid()
    where revision=p_revision and accepting<>p_open;
  return found;
end;
$$;

-- "received" deliberately does not disclose eligibility, duplicates or throttling.
-- No read of the enrollment registry, provider or mailbox on this path.
create function public.club_intake_submit(p_revision uuid, p_member uuid, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  gate ksw_access.email_intake;
  stamp timestamptz;
begin
  select * into strict gate from ksw_access.email_intake for update;
  if not gate.accepting or gate.revision is distinct from p_revision then return 'closed'; end if;
  stamp := clock_timestamp();
  if stamp >= gate.window_start + interval '5 minutes' then
    gate.window_start := stamp;
    gate.attempts := 0;
  end if;
  if gate.attempts >= 180 then return 'received'; end if;
  update ksw_access.email_intake set window_start=gate.window_start, attempts=gate.attempts+1;
  if p_member is null or p_email is null or octet_length(p_email)>254 or
     p_email <> lower(btrim(p_email)) or length(split_part(p_email,'@',1))>64 or
     p_email !~ '^[a-z0-9!#$%&''*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&''*+/=?^_`{|}~-]+)*@[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
     then return 'invalid'; end if;

  -- Only distinct requests consume a target's short quota. Retries do not
  -- extend the window, reopen decisions, replace claims or grow an attempt log.
  if (select count(*) from ksw_access.email_requests) >= 500 or
     (select count(*) from ksw_access.email_requests where created_at>stamp-interval '24 hours') >= 160 or
     (select count(*) from ksw_access.email_requests where created_at>stamp-interval '15 minutes'
       and member_id=p_member) >= 3 or
     (select count(*) from ksw_access.email_requests where created_at>stamp-interval '15 minutes'
       and email=p_email) >= 3 then return 'received'; end if;
  perform 1 from public.club_members where id=p_member and is_active for share;
  if found then
    insert into ksw_access.email_requests(member_id,email,created_at)
      values (p_member,p_email,stamp) on conflict (member_id,email) do nothing;
  end if;
  return 'received';
end;
$$;

-- A claim can never correct, recover or adopt an existing identity. Those
-- require the normal registry workflow, even if the submitted address matches.
create function ksw_access.intake_conflict(person uuid, address text) returns text
language sql stable set search_path = '' as $$
  select case
    when not exists(select from public.club_members where id=person and is_active) then 'inactive'
    when exists(select from public.club_access_grants where member_id=person and retired_at is null) then 'registered'
    when exists(select from public.club_access_grants where retired_member_id=person or email=address)
      or exists(select from ksw_access.identity_addresses where email=address)
      or exists(select from auth.users where lower(btrim(email))=address or lower(btrim(email_change))=address)
      then 'history'
    when exists(select from ksw_access.email_requests where state='pending'
      and ((member_id=person and email<>address) or (member_id<>person and email=address))) then 'competing'
    else null end;
$$;

create function public.club_intake_inbox()
returns table(id uuid, revision uuid, member_id uuid, email text, created_at timestamptz, state text, conflict text)
language sql stable security definer set search_path = '' as $$
  select r.id,r.revision,r.member_id,r.email,r.created_at,r.state,
    ksw_access.intake_conflict(r.member_id,r.email)
  from ksw_access.email_requests r where r.state in ('pending','reviewed')
  order by r.state,r.created_at,r.id;
$$;

-- Take the exact displayed revision once, before any external provider call.
-- A failed/ambiguous handoff stays reviewed for manual registry reconciliation.
create function public.club_intake_review(p_id uuid, p_revision uuid, p_action text,
  p_member uuid default null, p_email text default null)
returns table(member_id uuid,email text,revision uuid)
language plpgsql security definer set search_path = '' as $$
declare
  item ksw_access.email_requests;
  decision text;
begin
  perform 1 from ksw_access.email_intake for update;
  select * into item from ksw_access.email_requests r where r.id=p_id and r.revision=p_revision for update;
  if not found then return; end if;
  if p_action='complete' and item.state='reviewed' then
    if not exists(select from ksw_access.eligible e where e.member_id=item.member_id
      and e.email=item.email and e.login_enabled and not e.finance_read) then return; end if;
    decision := 'completed';
  elsif item.state='pending' and p_action='take' then
    if item.member_id is distinct from p_member or item.email is distinct from p_email
      or ksw_access.intake_conflict(item.member_id,item.email) is not null then return; end if;
    decision := 'reviewed';
  elsif item.state='pending' and p_action in ('reviewed','rejected') then
    decision := p_action;
  else return;
  end if;
  return query update ksw_access.email_requests r
    set state=decision,reviewed_at=clock_timestamp(),revision=gen_random_uuid()
    where r.id=item.id returning r.member_id,r.email,r.revision;
end;
$$;

revoke all on function ksw_access.intake_conflict(uuid,text) from public,anon,authenticated,service_role;
revoke all on function public.club_intake_status(), public.club_intake_switch(uuid,boolean),
  public.club_intake_submit(uuid,uuid,text), public.club_intake_inbox(),
  public.club_intake_review(uuid,uuid,text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.club_intake_status(), public.club_intake_switch(uuid,boolean),
  public.club_intake_submit(uuid,uuid,text), public.club_intake_inbox(),
  public.club_intake_review(uuid,uuid,text,uuid,text) to service_role;

commit;
