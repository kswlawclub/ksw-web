begin transaction read only;
with checks(label,ok) as (
 values
 ('revision', exists(select 1 from information_schema.columns where table_schema='public'
   and table_name='competition_knockout_configs' and column_name='organizer_revision' and data_type='integer')),
 ('service',has_function_privilege('service_role','public.apply_standard_cup(uuid,integer,jsonb)','execute')
   and has_function_privilege('service_role','public.standard_cup_state(uuid)','execute')
   and has_column_privilege('service_role','public.standard_cup_slots','match_id','update')
   and has_table_privilege('service_role','public.standard_cup_decisions','insert')),
 ('isolation',not exists(select 1 from pg_class c cross join (values ('anon'),('authenticated')) r(role_name)
   where c.oid in ('public.standard_cup_slots'::regclass,'public.standard_cup_decisions'::regclass)
   and (not c.relrowsecurity or has_any_column_privilege(r.role_name,c.oid,'select,insert,update,references')
      or has_table_privilege(r.role_name,c.oid,'delete,truncate,trigger')
      or has_function_privilege(r.role_name,'public.apply_standard_cup(uuid,integer,jsonb)','execute')
      or has_function_privilege(r.role_name,'public.standard_cup_state(uuid)','execute')))),
 ('guards',(select count(*)=6 from pg_trigger where tgfoid='public.guard_standard_cup()'::regprocedure
    and tgenabled in ('O','A') and tgname='standard_cup_guard')),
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
