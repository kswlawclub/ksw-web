begin;

-- Keep the V1 issuer intact for the old deployment. Existing sessions never gain time.
create function public.club_access_start_persistent(
  p_user uuid, p_email text, p_session uuid, p_digest text
) returns timestamptz
language plpgsql security definer set search_path='' as $$
declare deadline timestamptz;
begin
  delete from ksw_access.sessions where user_id=p_user and expires_at<=now();
  insert into ksw_access.sessions(digest,user_id,revision,session_id,expires_at)
  select p_digest,g.user_id,g.revision,s.id,d.expires_at
  from ksw_access.eligible g join auth.sessions s on s.user_id=g.user_id
  cross join lateral (
    select date_trunc('second',least(s.created_at + interval '4320 hours',s.not_after)) as expires_at
  ) d
  where g.user_id=p_user and g.email=p_email and s.id=p_session
    and s.created_at<=now() and d.expires_at>now()
  returning expires_at into deadline;
  return deadline;
end $$;
revoke all on function public.club_access_start_persistent(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.club_access_start_persistent(uuid,text,uuid,text) to service_role;

commit;
