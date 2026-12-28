-- A current binding, not a person, login event, rotating revision or session.
begin;
do $guard$
begin
  if current_user <> 'postgres'
    or to_regclass('ksw_access.first_access') is not null
    or exists (select from pg_proc where pronamespace='public'::regnamespace
      and proname in ('club_first_access_pending','club_first_access_ack','club_first_access_report'))
    or exists (
      with expected(ns,fn,digest) as (values
      ('public','club_access_current','aa32a9b3b48aa77a9d1b793266be55962a1d67062a037e9bb12159ba31a5195d'),
      ('public','club_hub_subject','2c25c994189608c402ffdf680a5185550ed13661436b9e2d61091905e59a6b37'),
      ('public','club_activity_member','ad2f7ceaef77e71677f6de39f1fefcd1c096d573ad909d6b000765a27b636c20'),
      ('ksw_access','binding_status','48dbd8290a17c7945b8fa094df1b15367b992fa3fb35c599f0d92f78e16db31e'),
      ('ksw_access','changed','dba3331aa52884b1fd4f1a44cbccb42c115b5067e2198bcd3a29a7c6d196b12a'),
      ('ksw_access','retired_identity','7d766cd11cb97382d10fa400927a423d41899d3697e5a6863dd41cce0944f45a'),
      ('public','club_access_replace_used_member','57447fb506276f57ad80e7e39da783509ee0ccf0237957f958b94314bdd968b8'),
      ('public','club_access_admin_list','8b90e022be768148faae73fb9ac82ab3d223a7bc6276f79ad3da17266d4cdd6a')
      )
      select from expected e left join pg_proc f on f.pronamespace=e.ns::regnamespace and f.proname=e.fn
      where encode(sha256(convert_to(f.prosrc,'UTF8')),'hex') is distinct from e.digest
         or f.proowner<>'postgres'::regrole or f.proconfig is distinct from array['search_path=""']
    )
    or not exists(select from pg_trigger where tgrelid='public.club_access_grants'::regclass
      and tgfoid='ksw_access.changed()'::regprocedure and tgenabled in ('O','A') and tgtype=23)
    or not exists(select from pg_index i where indrelid='public.club_access_grants'::regclass
      and indisunique and indisvalid and indpred is null and indnkeyatts=1
      and indkey[0]=(select attnum from pg_attribute where attrelid=i.indrelid and attname='user_id'))
    or exists(select from (values ('anon'),('authenticated'),('service_role')) roles(r)
      where has_schema_privilege(r,'ksw_access','usage')
         or has_column_privilege(r,'public.club_access_grants','email','update')
         or has_column_privilege(r,'public.club_access_grants','member_id','update'))
    or exists(select from (values ('ksw_access.sessions'),('public.club_access_grants'),('public.club_members')) rel(t)
      where row_security_active(t) or not has_any_column_privilege(t,'update'))
    or public.club_hub_subject('invalid') is not null
  then raise exception 'First access preflight failed: check owner, binding and installed session contracts'; end if;
end $guard$;

-- The application cannot update a grant address or transfer a bound identity.
-- Replacement creates a new grant. Auth deletion must not erase an old receipt.
create table ksw_access.first_access (
  grant_id uuid not null references public.club_access_grants(id),
  user_id uuid not null,
  confirmed_at timestamptz not null default clock_timestamp(),
  primary key (grant_id,user_id)
);
alter table ksw_access.first_access enable row level security;
revoke all on table ksw_access.first_access from public,anon,authenticated,service_role;

create function public.club_first_access_pending(p_digest text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select from ksw_access.sessions s
    join public.club_access_grants g on g.user_id=s.user_id and g.revision=s.revision
    where s.digest=p_digest and g.member_id=public.club_hub_subject(p_digest)
      and not exists(select from ksw_access.first_access r where r.grant_id=g.id and r.user_id=g.user_id)
  );
$$;

-- One statement rechecks the live provider session, roster, revision and access.
-- Do not wait behind a concurrent revocation just to record this milestone.
create function public.club_first_access_ack(p_digest text,p_activity uuid) returns boolean
language sql volatile security definer set search_path='' as $$
  with binding as (
    select g.id,g.user_id
    from ksw_access.sessions s
    join public.club_access_grants g on g.user_id=s.user_id and g.revision=s.revision
    join public.club_members m on m.id=g.member_id and m.is_active
    where s.digest=p_digest and s.expires_at>statement_timestamp()
      and g.login_enabled and g.retired_at is null and m.id=public.club_hub_subject(p_digest)
      and (p_activity is null or exists(select from ksw_access.activities
        where id=p_activity and status in ('open','closed')))
    for share of s,g,m nowait
  ), recorded as (
    insert into ksw_access.first_access(grant_id,user_id)
      select id,user_id from binding
    on conflict (grant_id,user_id) do nothing
    returning 1
  )
  select exists(select from recorded);
$$;

-- Positive evidence of absence for each eligible grant. A missing row is unknown.
create function public.club_first_access_report()
returns table(grant_id uuid,revision uuid,confirmed boolean)
language sql stable security definer set search_path='' as $$
  select g.id,g.revision,r.grant_id is not null
  from ksw_access.eligible g
  join public.club_members m on m.id=g.member_id and m.is_active
  left join ksw_access.first_access r on r.grant_id=g.id and r.user_id=g.user_id;
$$;

revoke all on function public.club_first_access_pending(text),public.club_first_access_ack(text,uuid),
  public.club_first_access_report() from public,anon,authenticated,service_role;
grant execute on function public.club_first_access_pending(text),public.club_first_access_ack(text,uuid),
  public.club_first_access_report() to service_role;

notify pgrst,'reload schema';
commit;
