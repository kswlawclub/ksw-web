-- #156: run before and after the approved change. Expect source, then fixed.
-- No invocation of the write RPC, no contact data or gate revision.
begin transaction read only;
with target as (
  select p.*, encode(sha256(convert_to(p.prosrc, 'UTF8')), 'hex') as source_sha256
  from pg_catalog.pg_proc p
  where p.oid = to_regprocedure('public.club_intake_submit(uuid,uuid,text)')
)
select
  case (select source_sha256 from target)
    when 'cdd6263f3e60923885a6b71ac5b58af9c936625b52e977269d86f72b7242a4ea' then 'source'
    when '5cc6735ce421a6788807b87efc569730ddd6d6916bf29cdf3e7b458c08f17abc' then 'fixed'
    else 'unexpected'
  end as definition,
  exists (
    select from target t
    where proowner = 'postgres'::regrole and prosecdef and proconfig = array['search_path=""']
      and prorettype = 'text'::regtype and not proretset
      and prolang = (select oid from pg_language where lanname = 'plpgsql')
      and proargnames = array['p_revision','p_member','p_email']
      and has_function_privilege('service_role', t.oid, 'execute')
      and not has_function_privilege('anon', t.oid, 'execute')
      and not has_function_privilege('authenticated', t.oid, 'execute')
      and not exists (
        select from aclexplode(coalesce(t.proacl, acldefault('f', t.proowner))) a
        where a.grantee not in (t.proowner, 'service_role'::regrole::oid)
           or (a.grantee <> t.proowner and a.is_grantable)
      )
  ) as security_ok,
  (select count(*) = 1 and bool_and(singleton) from ksw_access.email_intake) as singleton_ok,
  exists (
    select from pg_db_role_setting r cross join lateral unnest(r.setconfig) setting
    where r.setrole = 'authenticator'::regrole
      and r.setdatabase in (0, (select oid from pg_database where datname = current_database()))
      and setting like 'session_preload_libraries=%'
      and 'safeupdate' = any(string_to_array(translate(split_part(setting, '=', 2), ' "', ''), ','))
  ) as safeupdate_configured;
rollback;
