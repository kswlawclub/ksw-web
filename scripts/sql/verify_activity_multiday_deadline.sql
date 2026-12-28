-- Read-only post-install contract. No identifiers or participant data returned.
begin transaction read only;
with expected(ns,fn,digest) as (values
    ('ksw_access','club_activity_snapshot','208e336f64dba57dddc34f88cb50071ae41b2bb58001b82793d32845dbf53d5d'),
    ('public','club_activity_member','ad2f7ceaef77e71677f6de39f1fefcd1c096d573ad909d6b000765a27b636c20'),
    ('public','club_activity_admin_list','9e4dcf76ce679f04aa6bdbe4b05d531de4ee9c8d0f1255567e3323f7c685280f'),
    ('public','club_activity_manage','9722d275fecaa244fea04ac08e239c9583029767287b0e6decc7c38dd6ccda3e'),
    ('public','club_activity_answer','53f31d527b2ab799acdc77b61d43b2cfc04924814a3a2714c7e4b40e46941f78'),
    ('public','club_activity_manage_v11','5b584010eb56779b977d197a8060497d1dd5f1b8df3e95ac5ced77f81095af86'),
    ('public','club_activity_answer_v11','cee358b3d65ab6e1b3c9628923c0d42f7010232c4b14bfd926f59b45e0fd8463'),
    ('public','club_activity_roster','697f4e936d594f1e40d1634b99abe48bbc03a0277d0175b967111f4d713c5dd5')
), funcs as (
  select p.* from pg_proc p where p.pronamespace in ('public'::regnamespace,'ksw_access'::regnamespace)
    and p.proname like 'club_activity_%'
), relations as (
  select * from pg_class where relnamespace='ksw_access'::regnamespace
    and relname in ('activities','activity_responses','activity_log')
), checks(name,pass) as (values
  ('definitions', (select count(*)=8 from funcs) and not exists(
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
  ('extensions',(select count(*)=4 from pg_attribute where attrelid='ksw_access.activities'::regclass
    and not attisdropped and not attnotnull and not atthasdef and ((attname='map_url' and atttypid='text'::regtype)
      or (attname in ('ends_at','edited_at','canceled_at') and atttypid='timestamptz'::regtype)))),
  ('constraints',(select count(*)=4 from pg_constraint where convalidated and contype='c' and (
    (conrelid='ksw_access.activities'::regclass and conname in ('activity_duration','activity_cancellation','activity_map'))
    or (conrelid='ksw_access.activity_log'::regclass and conname='activity_log_operation'
      and pg_get_constraintdef(oid) like '%amend%cancel%')))),
  ('deadline',exists(select from pg_constraint where conrelid='ksw_access.activities'::regclass
    and conname='activity_deadline' and convalidated and pg_get_constraintdef(oid)=$def$CHECK ((isfinite(starts_at) AND isfinite(cutoff) AND ((cutoff <= starts_at) OR ((kind = 'formal'::text) AND (ends_at IS NOT NULL) AND ((timezone('Asia/Bangkok'::text, ends_at))::date > (timezone('Asia/Bangkok'::text, starts_at))::date) AND (cutoff <= ends_at)))))$def$)
    and not exists(select from pg_constraint where conrelid='ksw_access.activities'::regclass and conname='activities_check')),
  ('duration',exists(select from pg_constraint where conrelid='ksw_access.activities'::regclass
    and convalidated and conname='activity_duration' and pg_get_constraintdef(oid)=$def$CHECK (((ends_at IS NULL) OR (isfinite(ends_at) AND (ends_at >= starts_at))))$def$)),
  ('retained_state',not exists(select from ksw_access.activities
    where (canceled_at is not null and status<>'closed') or ends_at<starts_at or not isfinite(ends_at))),
  ('anonymous_denied', public.club_activity_member('invalid',null) is null)
)
select bool_and(pass is true) overall_pass, coalesce(jsonb_agg(name) filter(where pass is not true),'[]') failed_checks from checks;
rollback;
