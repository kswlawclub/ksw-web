begin read only;
-- Exercise the invoker view as the application role, not the SQL editor owner.
set local role service_role;
with objects as (
  select 'public.competition_admin_classifications'::regclass as metadata,
         'public.admin_competition_register'::regclass as register
), checks as (
  select 'rls' as name, relrowsecurity as ok from objects join pg_class on oid = metadata
  union all select 'invoker', 'security_invoker=true' = any(reloptions) from objects join pg_class on oid = register
  union all select 'primary_key', exists (select 1 from pg_constraint, objects where conrelid=metadata
    and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (competition_id)')
  union all select 'cascade', exists (select 1 from pg_constraint, objects where conrelid=metadata
    and contype='f' and confrelid='public.leagues'::regclass and confdeltype='c' and convalidated)
  union all select 'required', exists (select 1 from pg_attribute, objects where attrelid=metadata
    and attname='classification' and atttypid='text'::regtype and attnotnull and not attisdropped)
  union all select 'classification', exists (select 1 from pg_constraint, objects where conrelid=metadata
    and contype='c' and convalidated and pg_get_constraintdef(oid) like '%classification%''real''%''test''%')
  union all select 'restricted', not exists (
    select 1 from objects, unnest(array[metadata,register]) as rel, unnest(array['anon','authenticated']) as r
    where has_table_privilege(r,rel,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
       or has_any_column_privilege(r,rel,'SELECT, INSERT, UPDATE, REFERENCES'))
  union all select 'service', has_table_privilege('service_role',register,'select')
    and has_table_privilege('service_role',metadata,'select')
    and has_table_privilege('service_role',metadata,'insert')
    and has_table_privilege('service_role',metadata,'update')
    and not has_table_privilege('service_role',metadata,'delete,truncate')
    and not has_table_privilege('service_role',register,'insert,update,delete,truncate') from objects
  union all select 'coverage', (select count(*) = count(distinct id)
      and count(*) = (select count(*) from public.leagues) from public.admin_competition_register)
  union all select 'projection', not exists (select 1 from public.admin_competition_register
    where classification not in ('unknown','real','test') or classification is null or team_count is null
       or progress is null or (progress->>'finished')::int > (progress->>'total')::int)
)
select bool_and(ok is true) as overall_pass, coalesce(array_agg(name) filter(where ok is not true),'{}') as failed_checks from checks;
rollback;
