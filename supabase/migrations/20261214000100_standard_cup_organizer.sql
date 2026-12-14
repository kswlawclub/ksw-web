-- Opt-in only. No legacy row backfill. The title tree and results stay in V2.
begin;

alter table public.competition_knockout_configs add column organizer_revision integer
  check (organizer_revision > 0);

create table public.standard_cup_slots (
  competition_id uuid not null references public.competition_knockout_configs(competition_id) on delete restrict,
  ref integer not null check (ref > 0),
  ordinal integer not null check (ordinal > 0),
  spec jsonb not null,
  node_id uuid unique references public.competition_bracket_nodes(id) on delete restrict,
  match_id uuid unique references public.matches(id) on delete restrict,
  primary key (competition_id, ref),
  unique (competition_id, ordinal),
  check ((spec->>'ref')::integer = ref and spec->>'kind' in ('group','title','final','bronze')),
  check ((spec->>'kind' in ('title','final')) = (node_id is not null)),
  check ((spec->>'start')::timestamptz < (spec->>'end')::timestamptz and length(trim(spec->>'venue')) > 0)
);
create unique index standard_cup_terminal on public.standard_cup_slots (competition_id,(spec->>'kind'))
  where spec->>'kind' in ('final','bronze');

create table public.standard_cup_decisions (
  competition_id uuid not null references public.competition_knockout_configs(competition_id) on delete restrict,
  revision integer not null,
  recorded_at timestamptz not null default now(),
  previous_result jsonb,
  decision jsonb not null,
  primary key (competition_id,revision)
);
alter table public.standard_cup_slots enable row level security;
alter table public.standard_cup_decisions enable row level security;
revoke all on public.standard_cup_slots,public.standard_cup_decisions from public,anon,authenticated,service_role;
grant select,insert on public.standard_cup_slots,public.standard_cup_decisions to service_role;
grant update(match_id,spec) on public.standard_cup_slots to service_role;

-- Consistent snapshot for validation and projection. No decision reasons are read here.
create function public.standard_cup_state(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
select jsonb_build_object(
  'id',l.id,'completed',l.season_status is not distinct from 'completed',
  'revision',coalesce(c.organizer_revision,0),'snapshot',c.qualification_snapshot,
  'groups',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,
    'qualifiers_count',g.qualifiers_count) order by g.sort_order,g.name,g.id)
    from public.competition_groups g where g.competition_id=l.id),'[]'),
  'teams',coalesce((select jsonb_agg(jsonb_build_object('team_id',t.id,'name',t.name,'group_id',ct.group_id)
    order by ct.display_order, t.id) from public.competition_teams ct
    join public.teams t on t.id=ct.team_id where ct.competition_id=l.id and ct.is_active),'[]'),
  'slots',coalesce((select jsonb_agg(s.spec || jsonb_build_object('match',case when m.id is not null then
    jsonb_build_object('id',m.id,'status',m.status,'home_team_id',m.home_team_id,'away_team_id',m.away_team_id,
      'home_score',m.home_score,'away_score',m.away_score,'penalty_home_score',m.penalty_home_score,
      'penalty_away_score',m.penalty_away_score,'winner_team_id',m.winner_team_id) end) order by s.ordinal)
    from public.standard_cup_slots s left join public.matches m on m.id=s.match_id and m.league_id=l.id
    where s.competition_id=l.id),'[]'))
from public.leagues l join public.competition_knockout_configs c on c.competition_id=l.id
where l.id=p_id and l.competition_type='cup' and c.template_key='ksw_standard'
  and not c.extra_rank_enabled;
$$;

-- Serialize opt-in against old editors too. A stale form must not bypass approval or
-- clear a played result via the legacy correction / reset / completion actions.
create function public.guard_standard_cup() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a uuid; b uuid; k uuid;
begin
  if tg_op <> 'INSERT' then a := (to_jsonb(old)->>tg_argv[0])::uuid; end if;
  if tg_op <> 'DELETE' then b := (to_jsonb(new)->>tg_argv[0])::uuid; end if;
  for k in select distinct u from unnest(array[a,b]) u where u is not null order by u loop
    if current_setting('ksw.cup_write',true) = k::text and current_setting('role') in ('service_role','postgres') then
      continue;
    end if;
    if exists(select 1 from public.competition_knockout_configs where competition_id=k and template_key='ksw_standard') then
      perform pg_advisory_xact_lock(hashtextextended(k::text,87));
      if exists(select 1 from public.standard_cup_slots where competition_id=k) then
        raise exception 'organizer_schedule_locked';
      end if;
    end if;
  end loop;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;

create trigger standard_cup_guard before insert or update or delete on public.matches
  for each row execute function public.guard_standard_cup('league_id');
create trigger standard_cup_timing_guard before update of spec on public.standard_cup_slots
  for each row execute function public.guard_standard_cup('competition_id');
create trigger standard_cup_guard before insert or update or delete on public.competition_teams
  for each row execute function public.guard_standard_cup('competition_id');
create trigger standard_cup_guard before insert or update or delete on public.competition_groups
  for each row execute function public.guard_standard_cup('competition_id');
create trigger standard_cup_guard before insert or update or delete on public.competition_bracket_nodes
  for each row execute function public.guard_standard_cup('competition_id');
create trigger standard_cup_guard before update or delete on public.competition_knockout_configs
  for each row execute function public.guard_standard_cup('competition_id');
create trigger standard_cup_guard before update of season_status,competition_type on public.leagues
  for each row when (old.competition_type is distinct from new.competition_type or
    (old.season_status is distinct from new.season_status and
      (old.season_status='completed' or new.season_status='completed')))
  execute function public.guard_standard_cup('id');

-- Check the final batch, allowing swaps. Bronze waits for the same round as the final.
create function public.standard_cup_timing_valid(p_id uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
with plan as (
  select ref,lower(spec->>'venue') venue,(spec->>'start')::timestamptz kickoff,
    (spec->>'end')::timestamptz finish,spec->>'home' h,spec->>'away' a,
    case spec->>'kind' when 'group' then -1
      when 'bronze' then max((spec#>>'{node,roundIndex}')::int) over ()
      else (spec#>>'{node,roundIndex}')::int end stage
  from public.standard_cup_slots where competition_id=p_id
), resources as (
  select 'venue:'||venue resource,kickoff,finish from plan
  union all select h,kickoff,finish from plan where stage=-1
  union all select a,kickoff,finish from plan where stage=-1
), conflicts as (
  select kickoff,lag(finish) over (partition by resource order by kickoff) previous_end from resources
), rounds as (
  select stage,min(kickoff) first_start,max(finish) last_end from plan group by stage
)
select not exists(select 1 from conflicts where previous_end>kickoff)
   and not exists(select 1 from rounds r join rounds earlier on earlier.stage=r.stage-1
     where earlier.last_end>r.first_start);
$$;

-- Service-only. The authenticated server computes V2 sources/approval, never the browser.
create function public.apply_standard_cup(p_id uuid,p_revision integer,p_change jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  current_revision integer;
  s jsonb; n jsonb; x jsonb; old_score jsonb;
  slot public.standard_cup_slots%rowtype;
  mid uuid; champion uuid; entrants integer; seq integer:=0;
  amended jsonb:='[]'; before_schedule jsonb; after_schedule jsonb;
  closing boolean:=coalesce((p_change->>'complete')::boolean,false);
begin
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,87));
  select coalesce(c.organizer_revision,0) into current_revision
    from public.competition_knockout_configs c join public.leagues l on l.id=c.competition_id
    where c.competition_id=p_id and c.template_key='ksw_standard' and not c.extra_rank_enabled
      and l.competition_type='cup' for update of c,l;
  if not found or current_revision is distinct from p_revision then raise exception 'stale_schedule'; end if;
  perform set_config('ksw.cup_write',p_id::text,true);

  if p_change ? 'amendments' then
    if current_revision=0 or p_change - 'amendments' - 'reason' <> '{}'::jsonb
      or jsonb_typeof(p_change->'reason') is distinct from 'string'
      or length(trim(p_change->>'reason')) not between 3 and 500
      or jsonb_array_length(p_change->'amendments')=0
      or (select count(distinct (v->>'ref')::int) from jsonb_array_elements(p_change->'amendments') v)
          <>jsonb_array_length(p_change->'amendments')
      or exists(select 1 from public.leagues where id=p_id and season_status='completed')
    then raise exception 'invalid_amendment'; end if;

    for x in select value from jsonb_array_elements(p_change->'amendments') loop
      select * into strict slot from public.standard_cup_slots
        where competition_id=p_id and ref=(x->>'ref')::int for update;
      before_schedule:=jsonb_build_object('start',slot.spec->'start','end',slot.spec->'end','venue',slot.spec->'venue');
      after_schedule:=x-'ref';
      if after_schedule - 'start' - 'end' - 'venue' <> '{}'::jsonb or after_schedule=before_schedule
        or jsonb_typeof(x->'venue') is distinct from 'string'
        or length(x->>'venue') not between 1 and 160 or x->>'venue' ~ '(^[[:space:]]|[[:space:]]$|[[:space:]]{2})'
        or left(x->>'start',10)<>left(x->>'end',10)
        or exists(select 1 from unnest(array[x->>'start',x->>'end']) t
          where t is null or t !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:00[+]07:00$')
        or (x->>'start')::timestamptz >= (x->>'end')::timestamptz
      then raise exception 'invalid_timing'; end if;

      if slot.match_id is not null then
        update public.matches set match_date=(x->>'start')::timestamptz,venue=x->>'venue'
          where id=slot.match_id and league_id=p_id and status='scheduled'
            and home_score is null and away_score is null and penalty_home_score is null
            and penalty_away_score is null and winner_team_id is null and manual_winner_team_id is null;
        if not found then raise exception 'played_dependency'; end if;
      end if;
      update public.standard_cup_slots set spec=spec||after_schedule
        where competition_id=p_id and ref=slot.ref;
      amended:=amended||jsonb_build_object('ref',slot.ref,'before',before_schedule,'after',after_schedule);
    end loop;
    if not public.standard_cup_timing_valid(p_id) then raise exception 'schedule_conflict'; end if;
    p_change:=jsonb_build_object('amendments',amended,'reason',p_change->>'reason');
  elsif current_revision=0 then
    if jsonb_array_length(p_change->'slots') is null or jsonb_array_length(p_change->'slots')<1
      or exists(select 1 from public.matches where league_id=p_id)
      or exists(select 1 from public.competition_bracket_nodes where competition_id=p_id)
      or exists(select 1 from public.competition_knockout_configs where competition_id=p_id and qualification_status='approved')
      or exists(select 1 from public.leagues where id=p_id and season_status='completed')
      or (public.standard_cup_state(p_id) - 'slots' - 'snapshot') is distinct from p_change->'draw'
    then raise exception 'not_empty_or_draw_changed'; end if;
    select sum(qualifiers_count) into entrants from public.competition_groups where competition_id=p_id;
    update public.competition_knockout_configs set entrant_count=entrants,bracket_capacity=entrants,
      group_stage_enabled=true,entry_mode='bye',status='reviewed' where competition_id=p_id;

    for n in select value->'node' from jsonb_array_elements(p_change->'slots')
      where value ? 'node' order by (value->'node'->>'roundIndex')::int loop
      insert into public.competition_bracket_nodes(id,competition_id,round_index,round_label,match_order,bracket_position,
        home_source_type,away_source_type,home_source_group_id,away_source_group_id,
        home_source_rank,away_source_rank,home_source_node_id,away_source_node_id)
      values ((n->>'id')::uuid,p_id,(n->>'roundIndex')::int,n->>'roundLabel',(n->>'matchOrder')::int,
        (n->>'bracketPosition')::int,n#>>'{homeSource,type}',n#>>'{awaySource,type}',
        (n#>>'{homeSource,groupId}')::uuid,(n#>>'{awaySource,groupId}')::uuid,
        (n#>>'{homeSource,rank}')::int,(n#>>'{awaySource,rank}')::int,
        (n#>>'{homeSource,nodeId}')::uuid,(n#>>'{awaySource,nodeId}')::uuid);
    end loop;
    for s in select value from jsonb_array_elements(p_change->'slots') loop
      seq:=seq+1;
      insert into public.standard_cup_slots(competition_id,ref,ordinal,spec,node_id)
        values(p_id,(s->>'ref')::int,seq,s,(s#>>'{node,id}')::uuid);
    end loop;
  elsif p_change ? 'slots' then raise exception 'already_scheduled';
  end if;

  if p_change ? 'score' then
    x:=p_change->'score';
    select jsonb_build_object('id',m.id,'status',m.status,'home_score',m.home_score,'away_score',m.away_score,
      'penalty_home_score',m.penalty_home_score,'penalty_away_score',m.penalty_away_score,
      'winner_team_id',m.winner_team_id) into old_score from public.matches m
      join public.standard_cup_slots t on t.match_id=m.id and t.competition_id=m.league_id
      where m.id=(x->>'id')::uuid and m.league_id=p_id for update of m;
    if not found or (old_score->>'status' in ('finished','completed') and
      length(trim(coalesce(p_change->>'reason','')))<3) then raise exception 'invalid_correction'; end if;
    update public.matches set home_score=(x->>'home_score')::int,away_score=(x->>'away_score')::int,
      penalty_home_score=(x->>'penalty_home_score')::int,penalty_away_score=(x->>'penalty_away_score')::int,
      winner_team_id=(x->>'winner_team_id')::uuid,status='finished' where id=(x->>'id')::uuid and league_id=p_id;
  end if;

  if p_change ? 'approved' then
    if jsonb_array_length(p_change->'approved') is distinct from
       (select entrant_count from public.competition_knockout_configs where competition_id=p_id)
       or exists(select 1 from public.matches where league_id=p_id and competition_stage='group'
         and (status not in ('finished','completed') or home_score is null or away_score is null))
      then raise exception 'incomplete_groups'; end if;
    update public.competition_knockout_configs set qualification_status='approved',qualification_snapshot=p_change->'approved',
      qualification_approved_at=now(),qualification_approved_by_label='Administrator session',status='fixtures_created'
      where competition_id=p_id;
  end if;

  for x in select value from jsonb_array_elements(p_change->'bindings') loop
    select * into strict slot from public.standard_cup_slots where competition_id=p_id and ref=(x->>'ref')::int;
    s:=slot.spec;
    if x->>'home'=x->>'away' or (select count(*) from public.competition_teams
        where competition_id=p_id and is_active and team_id in ((x->>'home')::uuid,(x->>'away')::uuid))<>2
      then raise exception 'invalid_participants'; end if;
    if s->>'kind'<>'group' and (select count(distinct v->>'teamId') from public.competition_knockout_configs c,
      lateral jsonb_array_elements(c.qualification_snapshot) v where c.competition_id=p_id
      and c.qualification_status='approved' and v->>'teamId' in (x->>'home',x->>'away'))<>2
      then raise exception 'unapproved_participants'; end if;
    if slot.match_id is null then
      insert into public.matches(league_id,competition_stage,fixture_source,match_type,group_id,match_date,venue,
        home_team_id,away_team_id,home_score,away_score,status)
      values(p_id,case when s->>'kind'='group' then 'group' else 'knockout' end,'generated','cup',
        (s->>'groupId')::uuid,(s->>'start')::timestamptz,s->>'venue',(x->>'home')::uuid,(x->>'away')::uuid,null,null,'scheduled')
        returning id into mid;
      update public.standard_cup_slots set match_id=mid where competition_id=p_id and ref=slot.ref;
      if slot.node_id is not null then
        update public.competition_bracket_nodes set linked_match_id=mid
          where competition_id=p_id and id=slot.node_id and linked_match_id is null;
        if not found then raise exception 'node_already_linked'; end if;
      end if;
    else
      update public.matches set home_team_id=(x->>'home')::uuid,away_team_id=(x->>'away')::uuid
        where id=slot.match_id and league_id=p_id and status='scheduled' and home_score is null and away_score is null
          and winner_team_id is null and manual_winner_team_id is null and penalty_home_score is null and penalty_away_score is null;
      if not found then raise exception 'played_dependency'; end if;
    end if;
  end loop;

  if closing then
    if exists(select 1 from public.standard_cup_slots t left join public.matches m on t.match_id=m.id and m.league_id=p_id
      where t.competition_id=p_id and (m.id is null or m.status not in ('finished','completed') or
      m.home_score is null or m.away_score is null or (t.spec->>'kind'<>'group' and m.winner_team_id is null)))
      then raise exception 'unfinished_slot'; end if;
    select m.winner_team_id into champion from public.standard_cup_slots t join public.matches m on m.id=t.match_id
      where t.competition_id=p_id and t.spec->>'kind'='final';
    if champion is null then raise exception 'missing_champion'; end if;
    update public.leagues set season_status='completed' where id=p_id;
  elsif old_score is not null then
    update public.leagues set season_status='active' where id=p_id and season_status='completed';
  end if;
  if closing or (old_score is not null and old_score->>'status' in ('finished','completed')) then
    insert into public.competition_knockout_partitions(competition_id,partition_key,partition_label,champion_team_id,champion_at,status)
      values(p_id,'main','Knockout',champion,case when closing then now() end,case when closing then 'completed' else 'active' end)
      on conflict(competition_id,partition_key) do update set champion_team_id=excluded.champion_team_id,
        champion_at=excluded.champion_at,status=excluded.status;
  end if;
  update public.competition_knockout_configs set organizer_revision=current_revision+1,updated_at=now(),
    status=case when closing then 'completed' when status='completed' then 'active' else status end where competition_id=p_id;
  insert into public.standard_cup_decisions values (p_id,current_revision+1,now(),old_score,p_change-'slots'-'draw');
  perform set_config('ksw.cup_write','',true);
  return current_revision+1;
end;
$$;

revoke all on function public.guard_standard_cup(),public.standard_cup_state(uuid),public.standard_cup_timing_valid(uuid),
  public.apply_standard_cup(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.standard_cup_state(uuid),public.standard_cup_timing_valid(uuid),
  public.apply_standard_cup(uuid,integer,jsonb) to service_role;
commit;
