-- Read-only post-install contract. No identifiers or participant data returned.
begin transaction read only;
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
select bool_and(pass is true) overall_pass, coalesce(jsonb_agg(name) filter(where pass is not true),'[]') failed_checks from checks;
rollback;
