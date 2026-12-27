begin;

-- A scalar subquery denies missing rows and raises on ambiguity. A false
-- finance_read still represents a valid session; it is not a Hub permission.
create function public.club_hub_subject(p_digest text) returns uuid
language sql stable security definer set search_path = '' as $$
  select (
    select m.id
    from public.club_access_current(p_digest)
    cross join ksw_access.sessions s
    join public.club_access_grants g on g.user_id = s.user_id and g.revision = s.revision
    join public.club_members m on m.id = g.member_id and m.is_active
    where s.digest = p_digest and g.login_enabled and g.retired_at is null
  );
$$;

revoke all on function public.club_hub_subject(text) from public, anon, authenticated;
grant execute on function public.club_hub_subject(text) to service_role;

commit;
