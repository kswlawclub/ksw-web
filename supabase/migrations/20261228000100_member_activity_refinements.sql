begin;
set local lock_timeout = '3s';

-- Require the exact V1.0 routines, service boundary, response key and authenticator.
do $guard$
declare ready boolean;
begin
  with expected(ns,fn,digest) as (values
      ('ksw_access','club_activity_snapshot','9ac1054898e209937fcb134999f624720a1833abc4f92e5bfbb776032d6610ca'),
      ('public','club_activity_member','2558be93dc8c76c045a00fc69f70d1a7b0eb84d11bf7a466c17e1c8d076b4e00'),
      ('public','club_activity_admin_list','9e4dcf76ce679f04aa6bdbe4b05d531de4ee9c8d0f1255567e3323f7c685280f'),
      ('public','club_activity_manage','9722d275fecaa244fea04ac08e239c9583029767287b0e6decc7c38dd6ccda3e'),
      ('public','club_activity_answer','53f31d527b2ab799acdc77b61d43b2cfc04924814a3a2714c7e4b40e46941f78')
  ), funcs as (
    select p.* from pg_proc p where p.pronamespace in ('public'::regnamespace,'ksw_access'::regnamespace)
      and p.proname like 'club_activity_%'
  ), relations as (
    select * from pg_class where relnamespace='ksw_access'::regnamespace
      and relname in ('activities','activity_responses','activity_log')
  ), checks(name,pass) as (values
    ('definitions', (select count(*)=5 from funcs) and not exists(
      select from expected e left join funcs f on f.proname=e.fn and f.pronamespace=e.ns::regnamespace
      where encode(sha256(convert_to(f.prosrc,'UTF8')),'hex') is distinct from e.digest
        or f.proowner<>'postgres'::regrole or f.proconfig is distinct from array['search_path=""']
        or f.prosecdef<>(e.ns='public'))),
    ('service_only', not exists(select from funcs f where has_function_privilege('anon',oid,'execute')
      or has_function_privilege('authenticated',oid,'execute')
      or has_function_privilege('service_role',oid,'execute')<>(f.pronamespace='public'::regnamespace))
      and not exists(select from funcs f cross join lateral aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) a
        where a.grantee<>f.proowner and (a.grantee<>'service_role'::regrole or a.is_grantable))),
    ('private_tables', (select count(*)=3 and bool_and(relrowsecurity and relowner='postgres'::regrole) from relations)
      and not exists(select from relations t cross join (values ('anon'),('authenticated'),('service_role')) roles(r)
        where has_schema_privilege(r,'ksw_access','usage') or
          has_table_privilege(r,t.oid,'select,insert,update,delete,truncate,references,trigger')
          or has_any_column_privilege(r,t.oid,'select,insert,update,references'))),
    ('unique_subject',exists(select from pg_constraint where conrelid='ksw_access.activity_responses'::regclass
      and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (activity_id, member_id)')),
    ('foreign_keys',(select count(*)=2 and count(distinct confrelid)=2 from pg_constraint
      where conrelid='ksw_access.activity_responses'::regclass and contype='f' and convalidated
      and confrelid in ('ksw_access.activities'::regclass,'public.club_members'::regclass) and confdeltype='r')),
    ('guard', exists(select from pg_db_role_setting s cross join lateral unnest(s.setconfig) c
      where s.setrole='authenticator'::regrole and s.setdatabase in (0,(select oid from pg_database where datname=current_database()))
        and c like 'session_preload_libraries=%'
        and 'safeupdate'=any(string_to_array(translate(split_part(c,'=',2),' "', ''),',')))),
    ('anonymous_denied', public.club_activity_member('invalid',null) is null)
  )
  select bool_and(pass is true) into ready from checks;
  if current_user <> 'postgres' or ready is not true then
    raise exception 'Activity Center V1.0 preflight failed';
  end if;
end;
$guard$;

-- A second boundary for direct service calls. Only the web tier parses and
-- shares pins. No link resolution or fetch, including for short links.
alter table ksw_access.activities
  add column ends_at timestamptz,
  add column map_url text,
  add column edited_at timestamptz,
  add column canceled_at timestamptz,
  add constraint activity_duration check (ends_at is null or (isfinite(ends_at) and ends_at>=starts_at)),
  add constraint activity_cancellation check (canceled_at is null or (isfinite(canceled_at) and status='closed')),
  add constraint activity_map check (map_url is null or (
    length(map_url)<=1024 and position(chr(92) in map_url)=0
    and map_url !~* '([[:space:][:cntrl:]#]|%([01][0-9a-f]|2e|2f|5c|25|40)|/[.]{1,2}(/|[?]|$))'
    and map_url ~ '^https://((maps[.]app[.]goo[.]gl|goo[.]gl/maps)/[a-zA-Z0-9_-]+/?|(www[.]|maps[.])?google[.]com/maps(/(search/?|(place|search)/[^?]+|@[-0-9.,a-z]+(/[^?]*)?)?)?|maps[.]google[.]com/)([?](api|query|q|query_place_id|cid|ll|z|hl|entry|g_ep|g_st|g_il|utm_source|utm_medium|utm_campaign|share|daddr|ftid|data|s)=[^?&]+(&(api|query|q|query_place_id|cid|ll|z|hl|entry|g_ep|g_st|g_il|utm_source|utm_medium|utm_campaign|share|daddr|ftid|data|s)=[^?&]+)*)?$'
    and (map_url !~ 'google[.]com/(maps(/search)?/?)?([?]|$)' or map_url ~ '[?&](q|query|cid|ll|daddr|ftid)=[^&]+')
    and substring(map_url from 9) !~* '(:/{2}|%3a%2f|javascript:|data:|mailto:|tel:)'
  ));

alter table ksw_access.activity_log
  drop constraint activity_log_check,
  add constraint activity_log_operation check (
    (actor='admin' and member_id is null and operation in ('create','edit','publish','close','amend','cancel'))
    or (actor='member' and member_id is not null and operation='respond'));

create or replace function ksw_access.club_activity_snapshot(a ksw_access.activities, person uuid, detail boolean)
returns jsonb language sql stable set search_path='' as $$
  select to_jsonb(a) || jsonb_build_object(
    -- Older applications can only represent closed. Mark their title and copied text too.
    'title',case when a.canceled_at is null then a.title else 'ยกเลิกกิจกรรมแล้ว: ' || a.title end,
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

create or replace function public.club_activity_member(p_digest text,p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare person uuid := public.club_hub_subject(p_digest);
begin
  if person is null then return null; end if;
  if p_id is null then
    return (select coalesce(jsonb_agg(ksw_access.club_activity_snapshot(a,person,false)
      order by a.starts_at,a.id),'[]'::jsonb) from ksw_access.activities a
      where a.status<>'draft' and coalesce(a.ends_at,a.starts_at)>=statement_timestamp());
  end if;
  return (select ksw_access.club_activity_snapshot(a,person,true) from ksw_access.activities a
    where id=p_id and status<>'draft');
end;
$$;

-- V1.0 create/edit still work; old edits never assign the new columns.
-- V1.0 publish and close remain the only implementations of those commands.
create function public.club_activity_manage_v11(p_id uuid,p_version integer,p_operation text,
  p_title text default null,p_venue text default null,p_note text default null,
  p_kind text default null,p_reference_be integer default null,
  p_starts_at timestamptz default null,p_cutoff timestamptz default null,
  p_ends_at timestamptz default null,p_map_url text default null)
returns integer language plpgsql security definer set search_path='' as $$
declare a ksw_access.activities;
begin
  if p_operation='create' then
    if public.club_activity_manage(p_id,p_version,'create',p_title,p_venue,p_note,
        p_kind,p_reference_be,p_starts_at,p_cutoff) is null then return null; end if;
    update ksw_access.activities set ends_at=p_ends_at,map_url=p_map_url where id=p_id;
    return 1;
  end if;

  select * into a from ksw_access.activities where id=p_id for update;
  if not found or a.version is distinct from p_version or a.canceled_at is not null then return null; end if;

  if p_operation='cancel' and a.status<>'draft' then
    update ksw_access.activities set status='closed',canceled_at=clock_timestamp(),version=version+1
      where id=p_id returning * into a;
  elsif p_operation='edit' and a.status='draft' and p_cutoff>clock_timestamp() then
    update ksw_access.activities set title=p_title,venue=p_venue,note=p_note,kind=p_kind,
      reference_be=p_reference_be,starts_at=p_starts_at,cutoff=p_cutoff,ends_at=p_ends_at,
      map_url=p_map_url,version=version+1 where id=p_id returning * into a;
  elsif p_operation='amend' and a.status<>'draft' and p_kind is null and p_reference_be is null
        and p_cutoff is null and p_starts_at>=a.cutoff then
    update ksw_access.activities set title=p_title,venue=p_venue,note=p_note,
      starts_at=p_starts_at,ends_at=p_ends_at,map_url=p_map_url,version=version+1,edited_at=clock_timestamp()
      where id=p_id and (title,venue,note,starts_at,ends_at,map_url) is distinct from
        (p_title,p_venue,p_note,p_starts_at,p_ends_at,p_map_url) returning * into a;
    if not found then return null; end if;
  else return null;
  end if;
  insert into ksw_access.activity_log(activity_id,actor,operation,version)
    values(p_id,'admin',p_operation,a.version);
  return a.version;
end;
$$;

-- Lock the exact revision the member saw. The original writer then rechecks
-- the subject, session, deadline and durable response receipt under that lock.
create function public.club_activity_answer_v11(p_digest text,p_id uuid,p_version integer,
  p_choice text,p_event_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform 1 from ksw_access.activities where id=p_id and version=p_event_version and status='open' for update;
  if not found then return null; end if;
  return public.club_activity_answer(p_digest,p_id,p_version,p_choice);
end;
$$;

-- Only requested on Admin expansion. One row per active member plus inactive
-- responders, never a cross product of the whole roster with every event.
create function public.club_activity_roster(p_id uuid,p_version integer) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'event',ksw_access.club_activity_snapshot(a,null,true),
    'roster',coalesce((select jsonb_agg(jsonb_build_object(
      'nickname',m.nickname,'membership_type',m.membership_type,
      'active',m.is_active,'choice',r.choice,
      'eligible',m.is_active and exists(select from ksw_access.eligible e where e.member_id=m.id)
    ) order by m.nickname,m.id)
    from public.club_members m left join ksw_access.activity_responses r
      on r.member_id=m.id and r.activity_id=a.id
    where m.is_active or r.choice is not null),'[]'::jsonb))
  from ksw_access.activities a where a.id=p_id and a.version=p_version and a.status<>'draft';
$$;

revoke all on function public.club_activity_manage_v11(uuid,integer,text,text,text,text,text,integer,timestamptz,timestamptz,timestamptz,text),
  public.club_activity_answer_v11(text,uuid,integer,text,integer),public.club_activity_roster(uuid,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.club_activity_manage_v11(uuid,integer,text,text,text,text,text,integer,timestamptz,timestamptz,timestamptz,text),
  public.club_activity_answer_v11(text,uuid,integer,text,integer),public.club_activity_roster(uuid,integer)
  to service_role;

notify pgrst,'reload schema';
commit;
