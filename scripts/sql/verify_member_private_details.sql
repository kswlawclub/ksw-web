begin transaction read only;
with expected(col) as (values ('contact_email'),('jersey_name')),
checks as (
 select col, a.attnum is not null and a.atttypid='text'::regtype and not a.attnotnull
   and not a.atthasdef as nullable_text_no_default,
   coalesce((select bool_and(not has_column_privilege(role_name,c.oid,a.attnum,p))
     from (values ('anon'),('authenticated')) r(role_name)
     cross join (values ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) priv(p)),false) as private,
   coalesce((select bool_and(has_column_privilege('service_role',c.oid,a.attnum,p))
     from (values ('SELECT'),('INSERT'),('UPDATE')) priv(p)),false) as admin_rw,
   c.relrowsecurity as rls
 from (expected cross join pg_class c) left join pg_attribute a on a.attrelid=c.oid
   and a.attname=col and not a.attisdropped
 where c.oid='public.club_members'::regclass
)
select coalesce(bool_and(nullable_text_no_default and private and admin_rw and rls),false) as overall_pass,
 jsonb_agg(to_jsonb(checks) order by col) as details from checks;
rollback;
