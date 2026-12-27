begin;
set local lock_timeout = '3s';

-- Fail before installing dependent readers against an unexpected access boundary.
do $guard$
begin
  if current_user <> 'postgres' or current_setting('server_version_num')::int < 150000
    or to_regclass('ksw_access.eligible') is null
    -- FOR SHARE requires an update privilege as well as read access.
    or not has_any_column_privilege('auth.sessions','update')
    or not has_any_column_privilege('auth.users','update')
    or not exists (
    select from pg_proc p where p.oid = to_regprocedure('public.club_hub_subject(text)')
      and p.proowner='postgres'::regrole and p.prosecdef and p.proconfig=array['search_path=""']
      and has_function_privilege('service_role',p.oid,'execute')
      and not has_function_privilege('anon',p.oid,'execute')
      and not has_function_privilege('authenticated',p.oid,'execute')
  ) or to_regprocedure('public.club_access_current(text)') is null
    or to_regclass('ksw_access.sessions') is null
    or to_regclass('public.club_access_grants') is null
    or not exists (select from pg_attribute where attrelid='public.club_members'::regclass
      and attname='birth_year_be' and not attisdropped)
    or exists(select from pg_proc where pronamespace in ('public'::regnamespace,'ksw_access'::regnamespace)
      and proname like 'club_activity_%')
  then raise exception 'Unexpected Member Hub baseline or existing Activity Center'; end if;
end;
$guard$;

create table ksw_access.activities (
  id uuid primary key,
  version integer not null default 1 check (version > 0),
  status text not null default 'draft' check (status in ('draft','open','closed')),
  title text not null check (length(btrim(title)) between 1 and 100 and length(title)<=100 and title !~ '[[:cntrl:]]'),
  venue text not null check (length(btrim(venue)) between 1 and 120 and length(venue)<=120 and venue !~ '[[:cntrl:]]'),
  note text not null default '' check (length(note)<=360),
  kind text not null check (kind in ('ordinary','formal')),
  reference_be integer,
  starts_at timestamptz not null,
  cutoff timestamptz not null,
  check (isfinite(starts_at) and isfinite(cutoff) and cutoff<=starts_at),
  check ((kind='ordinary' and reference_be is null) or
         (kind='formal' and reference_be is not null and reference_be between 2500 and 2699))
);
create index activities_list on ksw_access.activities (status,starts_at,id);

create table ksw_access.activity_responses (
  activity_id uuid not null references ksw_access.activities(id) on delete restrict,
  member_id uuid not null references public.club_members(id) on delete restrict,
  choice text not null check (choice in ('join','decline')),
  version integer not null check (version>0),
  answered_at timestamptz not null default clock_timestamp(),
  primary key(activity_id,member_id)
);
create index activity_member on ksw_access.activity_responses(member_id,activity_id);

-- One append per material revision. No session, contact information or answer history.
create table ksw_access.activity_log (
  activity_id uuid not null references ksw_access.activities(id),
  actor text not null check (actor in ('admin','member')),
  member_id uuid references public.club_members(id),
  operation text not null,
  version integer not null check (version>0),
  recorded_at timestamptz not null default clock_timestamp(),
  check ((actor='admin' and member_id is null and operation in ('create','edit','publish','close'))
    or (actor='member' and member_id is not null and operation='respond')),
  unique nulls not distinct (activity_id,member_id,version)
);
alter table ksw_access.activities enable row level security;
alter table ksw_access.activity_responses enable row level security;
alter table ksw_access.activity_log enable row level security;
revoke all on ksw_access.activities,ksw_access.activity_responses,ksw_access.activity_log
  from public,anon,authenticated,service_role;

-- Band is the lower bound, not an assigned playing position or an on-field quota.
create function ksw_access.club_activity_snapshot(a ksw_access.activities, person uuid, detail boolean)
returns jsonb language sql stable set search_path='' as $$
  select to_jsonb(a) || jsonb_build_object(
    'status', case when a.status='open' and a.cutoff<=statement_timestamp() then 'closed' else a.status end,
    'as_of',statement_timestamp(),
    'mine',(select jsonb_build_object('choice',r.choice,'version',r.version)
      from ksw_access.activity_responses r where r.activity_id=a.id and r.member_id=person),
    'joined',(select count(*) from ksw_access.activity_responses r where r.activity_id=a.id and r.choice='join'),
    'participants',case when detail then coalesce((
      select jsonb_agg(jsonb_build_object(
        'nickname',case when m.is_active then m.nickname end,
        'membership_type',case when m.is_active then m.membership_type end,
        'band',case when m.is_active and a.kind='formal' and m.birth_year_be between 2508 and 2545
          and a.reference_be-m.birth_year_be>=25
          then least(50,((a.reference_be-m.birth_year_be)/5)*5) end
      ) order by m.nickname,r.member_id)
      from ksw_access.activity_responses r join public.club_members m on m.id=r.member_id
      where r.activity_id=a.id and r.choice='join'
    ),'[]'::jsonb) else '[]'::jsonb end
  );
$$;
revoke all on function ksw_access.club_activity_snapshot(ksw_access.activities,uuid,boolean)
  from public,anon,authenticated,service_role;

create function public.club_activity_member(p_digest text,p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare person uuid := public.club_hub_subject(p_digest);
begin
  if person is null then return null; end if;
  if p_id is null then
    return (select coalesce(jsonb_agg(ksw_access.club_activity_snapshot(a,person,false)
      order by a.starts_at,a.id),'[]'::jsonb) from ksw_access.activities a
      where a.status<>'draft' and a.starts_at>=statement_timestamp());
  end if;
  return (select ksw_access.club_activity_snapshot(a,person,true) from ksw_access.activities a
    where id=p_id and status<>'draft');
end;
$$;

create function public.club_activity_admin_list() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(ksw_access.club_activity_snapshot(a,null,true) ||
    jsonb_build_object('declined',(select count(*) from ksw_access.activity_responses r
      where r.activity_id=a.id and r.choice='decline'),
      'review',(select count(*) from ksw_access.activity_responses r
        join public.club_members m on m.id=r.member_id and not m.is_active
        where r.activity_id=a.id and r.choice='join'),
      'unanswered',(select count(distinct e.member_id) from ksw_access.eligible e
        join public.club_members m on m.id=e.member_id and m.is_active
        where not exists(select from ksw_access.activity_responses r
          where r.activity_id=a.id and r.member_id=m.id)))
    order by case when status='open' and cutoff>statement_timestamp() then 0
                  when status='draft' then 1 else 2 end,
      case when starts_at>=statement_timestamp() then starts_at end, starts_at desc,id),'[]'::jsonb)
  from ksw_access.activities a;
$$;

create function public.club_activity_manage(p_id uuid,p_version integer,p_operation text,
  p_title text default null,p_venue text default null,p_note text default null,
  p_kind text default null,p_reference_be integer default null,
  p_starts_at timestamptz default null,p_cutoff timestamptz default null)
returns integer language plpgsql security definer set search_path='' as $$
declare a ksw_access.activities;
begin
  if p_id is null or p_version is null then return null; end if;
  if p_operation='create' and p_version=0 and p_cutoff>clock_timestamp() then
    insert into ksw_access.activities(id,title,venue,note,kind,reference_be,starts_at,cutoff)
    values(p_id,p_title,p_venue,p_note,p_kind,p_reference_be,p_starts_at,p_cutoff)
    on conflict (id) do nothing returning * into a;
    if not found then return null; end if;
  else
    select * into a from ksw_access.activities where id=p_id for update;
    if not found or a.version<>p_version then return null; end if;
    if p_operation='edit' and a.status='draft' and p_cutoff>clock_timestamp() then
      update ksw_access.activities set title=p_title,venue=p_venue,note=p_note,kind=p_kind,
        reference_be=p_reference_be,starts_at=p_starts_at,cutoff=p_cutoff,version=version+1
        where id=p_id returning * into a;
    elsif p_operation='publish' and a.status='draft' and a.cutoff>clock_timestamp() then
      update ksw_access.activities set status='open',version=version+1 where id=p_id returning * into a;
    elsif p_operation='close' and a.status='open' and a.cutoff>clock_timestamp() then
      update ksw_access.activities set status='closed',version=version+1 where id=p_id returning * into a;
    else return null;
    end if;
  end if;
  insert into ksw_access.activity_log(activity_id,actor,operation,version)
    values(p_id,'admin',p_operation,a.version);
  return a.version;
end;
$$;

create function public.club_activity_answer(p_digest text,p_id uuid,p_version integer,p_choice text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  a ksw_access.activities;
  r ksw_access.activity_responses;
  person uuid;
  stamp timestamptz;
begin
  if p_version is null or p_version<0 or p_choice is null or p_choice not in ('join','decline')
    or public.club_hub_subject(p_digest) is null then return null; end if;
  -- Close and all writers use the same parent first. Never rely on a pre-lock clock.
  select * into a from ksw_access.activities where id=p_id and status='open' for update;
  if not found then return null; end if;
  select m.id into person from ksw_access.sessions t
    join public.club_access_grants g on g.user_id=t.user_id and g.revision=t.revision
    join public.club_members m on m.id=g.member_id
    join auth.users u on u.id=t.user_id
    join auth.sessions s on s.id=t.session_id and s.user_id=t.user_id
    where t.digest=p_digest and m.is_active and g.login_enabled and g.retired_at is null
    for share of t,g,m,u,s;
  if person is null or public.club_hub_subject(p_digest) is distinct from person then return null; end if;
  select * into r from ksw_access.activity_responses where activity_id=p_id and member_id=person;
  stamp := clock_timestamp();
  if stamp>=a.cutoff or not exists (select from ksw_access.sessions t join auth.sessions s on s.id=t.session_id
    where t.digest=p_digest and t.expires_at>stamp and (s.not_after is null or s.not_after>stamp))
    then return null; end if;
  -- The current version is a durable receipt. Repeating a choice never advances it.
  if p_version>coalesce(r.version,0) then return null; end if;
  if r.choice is distinct from p_choice then
    if p_version<>coalesce(r.version,0) then return null; end if;
    insert into ksw_access.activity_responses(activity_id,member_id,choice,version,answered_at)
      values(p_id,person,p_choice,p_version+1,stamp)
      on conflict (activity_id,member_id) do update
      set choice=excluded.choice,version=excluded.version,answered_at=excluded.answered_at
      where ksw_access.activity_responses.version=p_version returning * into r;
    if not found then return null; end if;
    insert into ksw_access.activity_log(activity_id,actor,member_id,operation,version)
      values(p_id,'member',person,'respond',r.version);
  end if;
  return jsonb_build_object('choice',r.choice,'version',r.version);
end;
$$;

revoke all on function public.club_activity_member(text,uuid), public.club_activity_admin_list(),
  public.club_activity_manage(uuid,integer,text,text,text,text,text,integer,timestamptz,timestamptz),
  public.club_activity_answer(text,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.club_activity_member(text,uuid), public.club_activity_admin_list(),
  public.club_activity_manage(uuid,integer,text,text,text,text,text,integer,timestamptz,timestamptz),
  public.club_activity_answer(text,uuid,integer,text) to service_role;

commit;
