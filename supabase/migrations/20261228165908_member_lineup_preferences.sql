-- #181. Absence inherits the original value. No member update or backfill.
begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog, public;

do $$
begin
  if current_user <> 'postgres'
     or not exists (select from pg_roles where rolname='service_role' and rolbypassrls)
     or exists (select from pg_proc where pronamespace='public'::regnamespace
                and proname='club_set_lineup_preference')
     or (select count(*) from pg_attribute where attrelid='public.club_members'::regclass
         and attname in ('is_active','lineup_enabled') and attnotnull
         and atttypid='boolean'::regtype and not attisdropped) <> 2
  then raise exception 'Unexpected lineup prerequisites'; end if;
end $$;

create table public.club_lineup_preferences (
  member_id uuid primary key references public.club_members(id) on delete restrict,
  enabled boolean not null,
  revision uuid not null default gen_random_uuid()
);
alter table public.club_lineup_preferences enable row level security;
revoke all on public.club_lineup_preferences from public, anon, authenticated, service_role;
grant select on public.club_lineup_preferences to service_role;

-- Serialize first insert, later writes and deactivation on the same parent.
-- A row lock does not run the member UPDATE trigger. Null revision means absent.
create function public.club_set_lineup_preference(
  p_member_id uuid, p_enabled boolean, p_expected_revision uuid
) returns table(member_id uuid, enabled boolean, revision uuid)
language plpgsql security definer set search_path = '' as $$
begin
  if p_member_id is null or p_enabled is null then
    raise exception 'Invalid lineup preference' using errcode='22023';
  end if;
  perform from public.club_members m where m.id=p_member_id and m.is_active for update;
  if not found then return; end if;

  if p_expected_revision is null then
    return query
      insert into public.club_lineup_preferences as p (member_id,enabled)
      values (p_member_id,p_enabled)
      on conflict do nothing
      returning p.member_id,p.enabled,p.revision;
  else
    return query
      update public.club_lineup_preferences as p
      set enabled=p_enabled, revision=gen_random_uuid()
      where p.member_id=p_member_id and p.revision=p_expected_revision
      returning p.member_id,p.enabled,p.revision;
  end if;
end $$;
revoke all on function public.club_set_lineup_preference(uuid,boolean,uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.club_set_lineup_preference(uuid,boolean,uuid) to service_role;

do $$
declare r text;
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_table_privilege(r,'public.club_lineup_preferences','insert,update,delete,truncate,references,trigger,maintain')
       or has_any_column_privilege(r,'public.club_lineup_preferences','insert,update,references')
       or has_any_column_privilege(r,'public.club_lineup_preferences','select') <> (r='service_role')
       or has_function_privilege(r,'public.club_set_lineup_preference(uuid,boolean,uuid)','execute') <> (r='service_role')
    then raise exception 'Unexpected lineup privileges'; end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
