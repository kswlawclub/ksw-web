begin;
set local lock_timeout = '3s';

-- Require the reviewed #161 submission path and original intake contracts.
do $guard$
begin
  if exists (
    select from (values
      ('public.club_intake_submit(uuid,uuid,text)', '5cc6735ce421a6788807b87efc569730ddd6d6916bf29cdf3e7b458c08f17abc'),
      ('public.club_intake_review(uuid,uuid,text,uuid,text)', 'ed276ef115319bad6276b7a4e3a708c59d47cd29108cc4b99074e16b55cab398'),
      ('public.club_intake_inbox()', '2436609b50330525a5a2651ef1a481da0878e97cd1eeab65546641457f864c91'),
      ('ksw_access.intake_conflict(uuid,text)', 'bfddfc201575d59972a1d308c1005938c04363270edf8c02650264727541d127')
    ) expected(signature, digest)
    left join pg_proc p on p.oid=to_regprocedure(expected.signature)
    where encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') is distinct from expected.digest
       or p.proowner <> 'postgres'::regrole or p.proconfig is distinct from array['search_path=""']
       or p.prosecdef <> (p.pronamespace='public'::regnamespace)
  ) or current_user <> 'postgres' then
    raise exception 'Unexpected intake baseline or owner; review the deployed functions first';
  end if;
end;
$guard$;

-- NULL preserves historical reviews. Only a new take records a selected level.
-- Acknowledgement is a resolved review, never a new enrollment or a rejection.
alter table ksw_access.email_requests add column review_kind text
  constraint intake_review_kind check (
    review_kind is null or
    (review_kind in ('member','finance') and state in ('reviewed','completed')) or
    (review_kind='acknowledged' and state='reviewed')
  );

create or replace function ksw_access.intake_conflict(person uuid, address text) returns text
language sql stable set search_path = '' as $$
  select case
    when not exists(select from public.club_members where id=person and is_active) then 'inactive'
    when exists(select from ksw_access.email_requests where state='pending'
      and ((member_id=person and email<>address) or (member_id<>person and email=address))) then 'competing'
    when exists(select from public.club_access_grants where retired_at is not null
      and (retired_member_id=person or email=address)) then 'history'
    when exists(select from public.club_access_grants where member_id=person and email<>address) then 'different'
    when exists(select from public.club_access_grants where member_id=person and user_id is null) then 'unbound'
    when exists(select from public.club_access_grants where member_id=person and not login_enabled) then 'disabled'
    when exists(select from ksw_access.eligible e where e.member_id=person and e.email=address
      and ksw_access.single_email_owner(e.user_id,address)) then 'matched'
    when exists(select from public.club_access_grants where member_id=person or email=address)
      or exists(select from ksw_access.identity_addresses where email=address)
      or exists(select from auth.users where lower(btrim(email))=address or lower(btrim(email_change))=address)
      then 'history'
    else null end;
$$;

create or replace function public.club_intake_inbox()
returns table(id uuid, revision uuid, member_id uuid, email text, created_at timestamptz, state text, conflict text)
language sql stable security definer set search_path = '' as $$
  select r.id,r.revision,r.member_id,r.email,r.created_at,r.state,
    ksw_access.intake_conflict(r.member_id,r.email)
  from ksw_access.email_requests r where r.state in ('pending','reviewed')
    and r.review_kind is distinct from 'acknowledged'
  order by r.state,r.created_at,r.id;
$$;

create or replace function public.club_intake_review(p_id uuid, p_revision uuid, p_action text,
  p_member uuid default null, p_email text default null)
returns table(member_id uuid,email text,revision uuid)
language plpgsql security definer set search_path = '' as $$
declare
  item ksw_access.email_requests;
  decision text;
  kind text;
begin
  perform 1 from ksw_access.email_intake for update;
  select * into item from ksw_access.email_requests r where r.id=p_id and r.revision=p_revision for update;
  if not found then return; end if;
  kind := item.review_kind;
  -- Preserve the deployed take/complete actions for member-only clients.
  if p_action in ('complete','complete_finance') and item.state='reviewed' then
    if kind is distinct from (case when p_action='complete_finance' then 'finance' else 'member' end)
      then return; end if;
    perform ksw_access.lock_addresses(array[item.email],true);
    perform 1 from public.club_access_grants g join public.club_members m on m.id=g.member_id
      join auth.users u on u.id=g.user_id
      where g.member_id=item.member_id and g.email=item.email and g.retired_at is null
      for share of g,m,u nowait;
    if not found or ksw_access.intake_conflict(item.member_id,item.email) is distinct from 'matched'
      or not exists(select from ksw_access.eligible e where e.member_id=item.member_id
        and e.email=item.email and e.login_enabled and e.finance_read=(kind='finance'))
      then return; end if;
    decision := 'completed';
  elsif item.state='pending' and p_action in ('take','take_finance') then
    if item.member_id is distinct from p_member or item.email is distinct from p_email
      or ksw_access.intake_conflict(item.member_id,item.email) is not null then return; end if;
    kind := case when p_action='take_finance' then 'finance' else 'member' end;
    decision := 'reviewed';
  elsif item.state='pending' and p_action in ('reviewed','rejected') then
    decision := p_action;
  else return;
  end if;
  return query update ksw_access.email_requests r
    set state=decision,review_kind=kind,reviewed_at=clock_timestamp(),revision=gen_random_uuid()
    where r.id=item.id returning r.member_id,r.email,r.revision;
end;
$$;

-- No provider calls or grant writes. Serialize competing claims, then recheck
-- both revisions and live identity while the matching binding is locked.
create function public.club_intake_acknowledge(p_id uuid, p_revision uuid, p_grant uuid, p_grant_revision uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  item ksw_access.email_requests;
begin
  perform 1 from ksw_access.email_intake for update;
  select * into item from ksw_access.email_requests r
    where r.id=p_id and r.revision=p_revision and r.state='pending' for update;
  if not found then return false; end if;
  perform ksw_access.lock_addresses(array[item.email],true);
  perform 1 from public.club_access_grants g join public.club_members m on m.id=g.member_id
    join auth.users u on u.id=g.user_id
    where g.id=p_grant and g.revision=p_grant_revision and g.retired_at is null
      and g.member_id=item.member_id and g.email=item.email and g.login_enabled and m.is_active
    for share of g,m,u nowait;
  if not found or ksw_access.intake_conflict(item.member_id,item.email) is distinct from 'matched'
    then return false; end if;
  update ksw_access.email_requests set state='reviewed',review_kind='acknowledged',
    reviewed_at=clock_timestamp(),revision=gen_random_uuid()
    where id=p_id and revision=p_revision and state='pending';
  return found;
end;
$$;

revoke all on function public.club_intake_acknowledge(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.club_intake_acknowledge(uuid,uuid,uuid,uuid) to service_role;

commit;
