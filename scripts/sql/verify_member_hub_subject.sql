-- No member rows or session values returned. Compare with the reviewed migration too.
begin transaction read only;
with f as (
  select * from pg_catalog.pg_proc where oid = 'public.club_hub_subject(text)'::regprocedure
)
select (
  f.prosecdef and f.provolatile = 's' and not f.proretset and f.prorettype = 'uuid'::regtype
  and f.proconfig = array['search_path=""']
  and has_function_privilege('service_role', f.oid, 'execute')
  and not exists (
    select from aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
    where a.grantee not in (f.proowner, 'service_role'::regrole::oid)
       or (a.grantee <> f.proowner and a.is_grantable)
  )
  and not exists (
    select from (values ('anon'),('authenticated')) roles(r)
    where has_function_privilege(r, f.oid, 'execute')
       or has_any_column_privilege(r, 'public.club_access_grants', 'select')
  )
  and not exists (
    select from (values ('anon'),('authenticated'),('service_role')) roles(r)
    where has_schema_privilege(r, 'ksw_access', 'usage')
  )
  and pg_get_function_result('public.club_access_current(text)'::regprocedure) = 'TABLE(finance_read boolean)'
  and public.club_hub_subject('invalid') is null
) as overall_pass from f;
rollback;
