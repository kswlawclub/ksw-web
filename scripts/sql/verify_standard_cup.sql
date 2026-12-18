begin transaction read only;
with checks(label,ok) as (
 values
 ('revision', exists(select 1 from information_schema.columns where table_schema='public'
   and table_name='competition_knockout_configs' and column_name='organizer_revision' and data_type='integer')),
 ('service',has_function_privilege('service_role','public.apply_standard_cup(uuid,integer,jsonb)','execute')
   and has_function_privilege('service_role','public.standard_cup_state(uuid)','execute')
   and has_function_privilege('service_role','public.standard_cup_timing_valid(uuid)','execute')
   and has_column_privilege('service_role','public.standard_cup_slots','spec','update')
   and not exists(select 1 from unnest(array['ref','ordinal','node_id','competition_id']) c
     where has_column_privilege('service_role','public.standard_cup_slots',c,'update'))
   and has_column_privilege('service_role','public.standard_cup_slots','match_id','update')
   and has_table_privilege('service_role','public.standard_cup_decisions','insert')),
 ('isolation',not exists(select 1 from pg_class c cross join (values ('anon'),('authenticated')) r(role_name)
   where c.oid in ('public.standard_cup_slots'::regclass,'public.standard_cup_decisions'::regclass)
   and (not c.relrowsecurity or has_any_column_privilege(r.role_name,c.oid,'select,insert,update,references')
      or has_table_privilege(r.role_name,c.oid,'delete,truncate,trigger')
      or has_function_privilege(r.role_name,'public.apply_standard_cup(uuid,integer,jsonb)','execute')
      or has_function_privilege(r.role_name,'public.standard_cup_timing_valid(uuid)','execute')
      or has_function_privilege(r.role_name,'public.standard_cup_state(uuid)','execute')))),
 ('guards',(select count(*)=6 from pg_trigger where tgfoid='public.guard_standard_cup()'::regprocedure
    and tgenabled in ('O','A') and tgname='standard_cup_guard')),
 ('timing_guard',exists(select 1 from pg_trigger where tgfoid='public.guard_standard_cup()'::regprocedure
    and tgrelid='public.standard_cup_slots'::regclass and tgenabled in ('O','A') and tgname='standard_cup_timing_guard')),
 ('timing',not exists(select 1 from (select distinct competition_id from public.standard_cup_slots) cups
    where not public.standard_cup_timing_valid(competition_id))),
 ('amendments',not exists(select 1 from public.standard_cup_decisions d
    cross join lateral jsonb_array_elements(d.decision->'amendments') a
    left join public.standard_cup_slots s on s.competition_id=d.competition_id and s.ref=(a->>'ref')::int
    where s.ref is null or length(trim(coalesce(d.decision->>'reason','')))<3
       or not coalesce((a->'before') ?& array['start','end','venue'],false)
       or not coalesce((a->'after') ?& array['start','end','venue'],false)
       or a->'before'=a->'after')),
 ('links',not exists(select 1 from public.standard_cup_slots s
    left join public.matches m on m.id=s.match_id
    left join public.competition_bracket_nodes n on n.id=s.node_id
    where (s.match_id is not null and (m.league_id is distinct from s.competition_id or
       m.venue is distinct from s.spec->>'venue' or m.match_date is distinct from (s.spec->>'start')::timestamptz))
       or (s.node_id is not null and (n.competition_id is distinct from s.competition_id
           or n.linked_match_id is distinct from s.match_id))))
)
select bool_and(ok is true) overall_pass, coalesce(array_agg(label) filter(where ok is not true),'{}') failed_checks from checks;
rollback;
