begin;

-- The existing validator checks the binding, grant revision, live Auth session,
-- deadlines and member update time. Both predicates use the same SQL snapshot.
create function public.club_access_tactical(p_digest text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.club_access_current(p_digest)
    where exists (
      select from ksw_access.sessions s
      join public.club_access_grants g on g.user_id = s.user_id and g.revision = s.revision
      join public.club_members m on m.id = g.member_id and m.is_active
      where s.digest = p_digest
    )
  );
$$;
revoke all on function public.club_access_tactical(text) from public, anon, authenticated;
grant execute on function public.club_access_tactical(text) to service_role;

commit;
