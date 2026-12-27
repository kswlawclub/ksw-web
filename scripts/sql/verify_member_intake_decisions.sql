-- #162: verify the exact definitions without opening, closing or submitting.
begin transaction read only;
with expected(signature, digest) as (
  values
    ('ksw_access.intake_conflict(uuid,text)', 'a9366a08880231a5c6de105551e47c2d228fa6c14439d358260de14678f1a8a1'),
    ('public.club_intake_inbox()', '25a0955c2975ba540e8c971dcff4f0fcbfeb943de459ed28f4b3fa3fc706fbb7'),
    ('public.club_intake_review(uuid,uuid,text,uuid,text)', '9db03453b8bba8d6ebde029f89f508221e3173741714b4da8d789957d4175dd0'),
    ('public.club_intake_acknowledge(uuid,uuid,uuid,uuid)', '9af026f9e41b560173755316afffd53d63603e2c88dafe38356c67c6768a830f'),
    ('public.club_intake_submit(uuid,uuid,text)', '5cc6735ce421a6788807b87efc569730ddd6d6916bf29cdf3e7b458c08f17abc')
), rpcs as (
  select * from pg_proc where pronamespace='public'::regnamespace and proname like 'club_intake_%'
), private_tables as (
  select * from pg_class where oid in ('ksw_access.email_intake'::regclass,'ksw_access.email_requests'::regclass)
), roles(r) as (values ('anon'),('authenticated'),('service_role'))
select (
  not exists (
    select from expected e left join pg_proc p on p.oid=to_regprocedure(e.signature)
    where encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') is distinct from e.digest
      or p.proowner<>'postgres'::regrole or p.proconfig is distinct from array['search_path=""']
      or p.prosecdef <> (p.pronamespace='public'::regnamespace)
  )
  and (select count(*)=6 and bool_and(proowner='postgres'::regrole and prosecdef and
    proconfig is not distinct from array['search_path=""'] and has_function_privilege('service_role',oid,'execute')
    and not has_function_privilege('anon',oid,'execute')
    and not has_function_privilege('authenticated',oid,'execute')) from rpcs)
  and not exists(select from rpcs f cross join lateral aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) a
    where a.grantee not in (f.proowner,'service_role'::regrole::oid) or (a.grantee<>f.proowner and a.is_grantable))
  and (select count(*)=2 and bool_and(relrowsecurity) from private_tables)
  and not exists(select from roles cross join private_tables where
    has_schema_privilege(r,'ksw_access','usage') or
    has_table_privilege(r,oid,'select,insert,update,delete,truncate,references,trigger') or
    has_any_column_privilege(r,oid,'select,insert,update,references') or
    has_function_privilege(r,'ksw_access.intake_conflict(uuid,text)','execute'))
  and exists(select from pg_constraint where conrelid='ksw_access.email_requests'::regclass
    and conname='intake_review_kind' and convalidated)
  and (select count(*)=1 and bool_and(singleton) from ksw_access.email_intake)
) as overall_pass;
rollback;
