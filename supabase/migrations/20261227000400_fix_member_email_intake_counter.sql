begin;

-- #156: fail closed on a missing, drifted or previously replaced function.
-- SHA-256 covers the exact UTF-8 prosrc of the original intake migration.
do $guard$
begin
  if not exists (
    select from pg_catalog.pg_proc
    where oid = pg_catalog.to_regprocedure('public.club_intake_submit(uuid,uuid,text)')
      and proowner = 'postgres'::regrole and prosecdef and proconfig = array['search_path=""']
      and encode(sha256(convert_to(prosrc, 'UTF8')), 'hex') =
        'cdd6263f3e60923885a6b71ac5b58af9c936625b52e977269d86f72b7242a4ea'
  ) then
    raise exception 'Unexpected club_intake_submit baseline; stop and check the reviewed definition';
  end if;
end;
$guard$;

create or replace function public.club_intake_submit(p_revision uuid, p_member uuid, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  gate ksw_access.email_intake;
  stamp timestamptz;
begin
  select * into strict gate from ksw_access.email_intake for update;
  if not gate.accepting or gate.revision is distinct from p_revision then return 'closed'; end if;
  stamp := clock_timestamp();
  if stamp >= gate.window_start + interval '5 minutes' then
    gate.window_start := stamp;
    gate.attempts := 0;
  end if;
  if gate.attempts >= 180 then return 'received'; end if;
  update ksw_access.email_intake set window_start=gate.window_start, attempts=gate.attempts+1
    where singleton = gate.singleton;
  if p_member is null or p_email is null or octet_length(p_email)>254 or
     p_email <> lower(btrim(p_email)) or length(split_part(p_email,'@',1))>64 or
     p_email !~ '^[a-z0-9!#$%&''*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&''*+/=?^_`{|}~-]+)*@[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
     then return 'invalid'; end if;

  -- Only distinct requests consume a target's short quota. Retries do not
  -- extend the window, reopen decisions, replace claims or grow an attempt log.
  if (select count(*) from ksw_access.email_requests) >= 500 or
     (select count(*) from ksw_access.email_requests where created_at>stamp-interval '24 hours') >= 160 or
     (select count(*) from ksw_access.email_requests where created_at>stamp-interval '15 minutes'
       and member_id=p_member) >= 3 or
     (select count(*) from ksw_access.email_requests where created_at>stamp-interval '15 minutes'
       and email=p_email) >= 3 then return 'received'; end if;
  perform 1 from public.club_members where id=p_member and is_active for share;
  if found then
    insert into ksw_access.email_requests(member_id,email,created_at)
      values (p_member,p_email,stamp) on conflict (member_id,email) do nothing;
  end if;
  return 'received';
end;
$$;

commit;
