-- Pre-activation. No address, name, identifier or status of any person is returned.
begin transaction read only;
with tables as (
  select oid, relrowsecurity from pg_class where oid in
    ('ksw_access.email_requests'::regclass, 'ksw_access.email_intake'::regclass)
), rpcs as (
  select * from pg_proc where pronamespace='public'::regnamespace and proname like 'club_intake_%'
), roles(r) as (values ('anon'),('authenticated'),('service_role'))
select (
  (select count(*)=2 and bool_and(relrowsecurity) from tables)
  and not exists(select from roles cross join tables where
    has_schema_privilege(r,'ksw_access','usage') or
    has_table_privilege(r,oid,'select,insert,update,delete,truncate,references,trigger') or
    has_any_column_privilege(r,oid,'select,insert,update,references') or
    has_function_privilege(r,'ksw_access.intake_conflict(uuid,text)','execute'))
  and (select count(*)=5 and bool_and(proowner='postgres'::regrole and prosecdef and proconfig=array['search_path=""']
    and has_function_privilege('service_role',oid,'execute')
    and not has_function_privilege('anon',oid,'execute')
    and not has_function_privilege('authenticated',oid,'execute')) from rpcs)
  and not exists(select from rpcs f cross join lateral aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) a
    where a.grantee not in (f.proowner,'service_role'::regrole::oid) or (a.grantee<>f.proowner and a.is_grantable))
  and (select count(*)=1 and bool_and(not accepting) from public.club_intake_status())
  and public.club_hub_subject('invalid') is null
) as overall_pass;
rollback;
