-- No account identifiers or receipt values are returned.
begin transaction read only;
with expected(fn,digest) as (values
  ('club_first_access_pending','b764a8a0119f7a693ece24474262ef0199ded199d0cd96f5fe499fd7c0d67829'),
  ('club_first_access_ack','3f703bdd701a9b28beb71967951715f0865600f261ede83cca12337fbd83a643'),
  ('club_first_access_report','8320694139b57f93ce126347d34bdff5a651857eb1158189461810bf09539f8a')
), funcs as (
  select p.*,e.digest from pg_proc p join expected e on e.fn=p.proname
    where p.pronamespace='public'::regnamespace
), receipt as (
  select * from pg_class where oid='ksw_access.first_access'::regclass
), checks(name,pass) as (values
  ('owner_rls', (select relowner='postgres'::regrole and relrowsecurity and not relforcerowsecurity
    and not exists(select from pg_policy where polrelid=receipt.oid) from receipt)),
  ('storage', (select array_agg(attname::text order by attnum)=array['grant_id','user_id','confirmed_at']
    and bool_and(attnotnull) and array_agg(atttypid order by attnum)=array['uuid'::regtype::oid,
      'uuid'::regtype::oid,'timestamptz'::regtype::oid]
    from pg_attribute where attrelid=(select oid from receipt) and attnum>0 and not attisdropped)
    and exists(select from pg_constraint where conrelid=(select oid from receipt) and contype='p'
      and conkey=array[1,2]::smallint[])
    and exists(select from pg_constraint where conrelid=(select oid from receipt) and contype='f'
      and confrelid='public.club_access_grants'::regclass and conkey=array[1]::smallint[] and confdeltype='a')
    and exists(select from pg_attrdef where adrelid=(select oid from receipt) and adnum=3
      and pg_get_expr(adbin,adrelid)='clock_timestamp()')),
  ('private', not exists(select from (values ('anon'),('authenticated'),('service_role')) roles(r)
    where has_schema_privilege(r,'ksw_access','usage') or
      has_table_privilege(r,'ksw_access.first_access','select,insert,update,delete,truncate,references,trigger,maintain')
      or has_any_column_privilege(r,'ksw_access.first_access','select,insert,update,references'))
    and not exists(select from receipt t cross join lateral aclexplode(t.relacl) a where a.grantee<>t.relowner)),
  ('definitions', (select count(*)=3 and count(distinct proname)=3 from funcs)
    and not exists(select from funcs f where encode(sha256(convert_to(f.prosrc,'UTF8')),'hex')<>f.digest
      or not f.prosecdef or f.proowner<>'postgres'::regrole or f.proconfig is distinct from array['search_path=""']
      or f.provolatile<>case when f.proname='club_first_access_ack' then 'v'::"char" else 's'::"char" end)),
  ('rpc_acl', not exists(select from funcs f where has_function_privilege('anon',oid,'execute')
      or has_function_privilege('authenticated',oid,'execute') or not has_function_privilege('service_role',oid,'execute'))
    and not exists(select from funcs f cross join lateral aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) a
      where a.grantee not in (f.proowner,'service_role'::regrole::oid) or (a.grantee<>f.proowner and a.is_grantable))),
  ('no_subject', not public.club_first_access_pending('invalid') and public.club_hub_subject('invalid') is null),
  ('current_bindings', not exists(
    select from public.club_first_access_report() r full join
      (select g.id,g.revision,a.grant_id is not null as confirmed from ksw_access.eligible g
        left join ksw_access.first_access a on a.grant_id=g.id and a.user_id=g.user_id where g.member_id is not null) e
    on e.id=r.grant_id and e.revision=r.revision where e.id is null or r.grant_id is null or e.confirmed is distinct from r.confirmed))
)
select bool_and(pass is true) overall_pass,coalesce(json_agg(name order by name) filter(where pass is not true),'[]') failed_checks
from checks;
rollback;
