begin read only;
with roles as (select unnest(array['anon','authenticated']) as name),
checks(label,ok) as (values
  ('private metadata', (select relrowsecurity from pg_class where oid='public.team_admin_classifications'::regclass)
    and not exists(select from roles where has_any_column_privilege(name,'public.team_admin_classifications','SELECT,INSERT,UPDATE,REFERENCES')
      or has_table_privilege(name,'public.team_admin_classifications','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))),
  ('invoker RPC service only', not (select prosecdef from pg_proc where oid='public.admin_save_classified_team(uuid,boolean,text,text,text,boolean,boolean,text)'::regprocedure)
    and not exists(select from roles where has_function_privilege(name,'public.admin_save_classified_team(uuid,boolean,text,text,text,boolean,boolean,text)','EXECUTE'))
    and has_function_privilege('service_role','public.admin_save_classified_team(uuid,boolean,text,text,text,boolean,boolean,text)','EXECUTE')),
  ('service writes', (select bool_and(has_table_privilege('service_role','public.team_admin_classifications',p)) from unnest(array['SELECT','INSERT','UPDATE']) as p)),
  ('one classification per team', exists(select from pg_constraint where conrelid='public.team_admin_classifications'::regclass and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (team_id)')
    and exists(select from pg_constraint where conrelid='public.team_admin_classifications'::regclass and contype='f' and confrelid='public.teams'::regclass and confdeltype='c')),
  ('explicit classifications', exists(select from pg_constraint where conrelid='public.team_admin_classifications'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%classification%real%test%')),
  ('public team contract unchanged', not exists(select from information_schema.columns where table_schema='public' and table_name='teams' and column_name='classification'))
)
select bool_and(ok is true) as overall_pass, array(select label from checks where ok is not true) as failed_checks from checks;
rollback;
