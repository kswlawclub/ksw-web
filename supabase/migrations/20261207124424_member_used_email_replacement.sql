begin;

do $$ begin
  if not has_table_privilege('auth.mfa_factors','select') or row_security_active('auth.mfa_factors')
    then raise exception 'Replacement requires unfiltered factor evidence'; end if;
end $$;

-- Keep the original retirement/cancellation RPC intact. A used binding has a
-- different audit basis: it is retired, not certified as never having signed in.
alter table public.club_access_grants drop constraint retired_grant_disabled,
  add constraint retired_grant_disabled check
    ((retired_at is null and retirement_basis is null) or (retired_at is not null
     and member_id is null and not login_enabled and not finance_read and retirement_basis is not null
     and (retirement_basis in ('unused','legacy_member_reverified') or
       (retirement_basis='used_member_reverified' and retired_member_id is not null
        and retired_auth_id is not null and replacement_id is not null))));

create function ksw_access.single_email_owner(uid uuid, address text) returns boolean
language sql stable set search_path='' as $$
  select exists(select from auth.users u where u.id=uid and lower(btrim(u.email))=address
    and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
    and not coalesce(u.is_super_admin,false) and not u.is_anonymous and not u.is_sso_user
    and u.role='authenticated' and u.raw_app_meta_data->>'provider'='email'
    and u.raw_app_meta_data->'providers'='["email"]'::jsonb
    and nullif(u.phone,'') is null and nullif(u.phone_change,'') is null
    and nullif(u.email_change,'') is null and u.email_change_sent_at is null
    and nullif(u.email_change_token_new,'') is null and nullif(u.email_change_token_current,'') is null
    and coalesce(u.email_change_confirm_status,0)=0 and u.reauthentication_sent_at is null)
  and not exists(select from auth.mfa_factors where user_id=uid)
  and not exists(select from auth.one_time_tokens where user_id=uid and token_type in
    ('email_change_token_current','email_change_token_new'))
  and not exists(select from auth.users where id<>uid and
    (lower(btrim(email))=address or lower(btrim(email_change))=address))
  and (select count(*) from auth.identities where user_id=uid or lower(email)=address)=1
  and exists(select from auth.identities where user_id=uid and provider='email'
    and provider_id=uid::text and lower(btrim(identity_data->>'email'))=address)
  and (select count(*) from ksw_access.identity_addresses where user_id=uid or email=address)=1
  and exists(select from ksw_access.identity_addresses where user_id=uid and email=address and not ambiguous)
  and not ksw_access.retired_identity(uid);
$$;

create function public.club_access_replace_used_member(p_id uuid,p_revision uuid,p_old_email text,p_new_email text)
returns text language plpgsql security definer set search_path='' as $$
declare
  g public.club_access_grants%rowtype;
  dest text := lower(btrim(p_new_email));
  child uuid := gen_random_uuid();
begin
  if dest is null or length(dest)>254 or dest=p_old_email or
    dest !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then return 'invalid'; end if;
  if current_setting('transaction_isolation')<>'read committed' then return 'uncertain'; end if;
  perform ksw_access.lock_addresses(array[p_old_email,dest],true);
  select * into g from public.club_access_grants where id=p_id for update nowait;
  if not found or g.revision is distinct from p_revision or g.email is distinct from p_old_email
    or g.retired_at is not null then return 'stale'; end if;
  if g.member_id is null or g.user_id is null then return 'uncertain'; end if;
  perform from public.club_members where id=g.member_id and is_active for share nowait;
  if not found then return 'uncertain'; end if;
  perform from auth.users where id=g.user_id for update nowait;
  if not found then return 'uncertain'; end if;
  if not exists(select from auth.users where id=g.user_id and last_sign_in_at is not null)
    and not exists(select from ksw_access.successful_users where user_id=g.user_id)
    and not exists(select from auth.sessions where user_id=g.user_id)
  then return 'not_used'; end if;
  if not ksw_access.single_email_owner(g.user_id,g.email)
    or not exists(select from ksw_access.identity_addresses a join auth.users u on u.id=a.user_id
      where a.user_id=g.user_id and a.email=g.email and
      ((a.created_for=g.id and u.raw_app_meta_data->>'ksw_enrollment_id'=g.id::text)
       or (a.legacy_identity and not g.history_complete and
         coalesce(u.raw_app_meta_data->>'ksw_enrollment_id',g.id::text)=g.id::text)))
    or not exists(select from ksw_access.grant_history where grant_id=g.id and user_id=g.user_id)
    or exists(select from ksw_access.grant_history h where (h.grant_id=g.id and
      (h.actor<>'shared_admin' or (h.user_id is not null and h.user_id<>g.user_id)))
      or (h.user_id=g.user_id and h.grant_id<>g.id))
  then return 'uncertain'; end if;
  if exists(select from public.club_access_grants where email=dest)
    or exists(select from ksw_access.identity_addresses where email=dest)
    or exists(select from auth.users where lower(btrim(email))=dest or lower(btrim(email_change))=dest)
    or exists(select from auth.identities where lower(email)=dest)
    or exists(select from auth.audit_log_entries where payload->>'action' in ('login','logout','token_refreshed')
      and lower(payload->>'actor_username')=dest)
  then return 'conflict'; end if;

  -- V1 changed() removes every KSW session; eligible excludes the old UID
  -- permanently. Other transactions can only see the tombstone and child together.
  update public.club_access_grants set retired_at=clock_timestamp(),retired_auth_id=g.user_id,
    retired_member_id=g.member_id,member_id=null,retirement_basis='used_member_reverified',
    replacement_id=child,login_enabled=false,finance_read=false where id=g.id;
  insert into public.club_access_grants(id,member_id,email) values(child,g.member_id,dest);
  return 'corrected';
exception when lock_not_available or deadlock_detected then return 'busy';
          when unique_violation then return 'conflict';
end $$;

-- Provider creation is outside the registry transaction. Even a retry via the
-- existing editor must prove birth provenance (not just matching app metadata).
create function ksw_access.guard_used_replacement_bind() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from public.club_access_grants where replacement_id=new.id
      and retirement_basis='used_member_reverified') then return new; end if;
  perform ksw_access.lock_addresses(array[new.email],true);
  perform from public.club_members where id=new.member_id and is_active for share nowait;
  if not found then raise exception 'Replacement member unavailable' using errcode='23514'; end if;
  perform from auth.users where id=new.user_id for update nowait;
  if current_setting('transaction_isolation')<>'read committed'
    or not ksw_access.single_email_owner(new.user_id,new.email)
    or not exists(select from ksw_access.identity_addresses a join auth.users u on u.id=a.user_id
      where a.user_id=new.user_id and a.email=new.email and a.created_for=new.id
      and u.raw_app_meta_data->>'ksw_enrollment_id'=new.id::text and u.last_sign_in_at is null
      and nullif(u.recovery_token,'') is null and nullif(u.confirmation_token,'') is null)
    or exists(select from ksw_access.successful_users where user_id=new.user_id)
    or exists(select from auth.sessions where user_id=new.user_id)
    or exists(select from auth.one_time_tokens where user_id=new.user_id)
    then raise exception 'Replacement identity unavailable' using errcode='23514'; end if;
  return new;
end $$;
create trigger club_access_before_used_replacement_bind before update of user_id on public.club_access_grants
  for each row when (old.user_id is null and new.user_id is not null)
  execute function ksw_access.guard_used_replacement_bind();
revoke all on function ksw_access.single_email_owner(uuid,text),ksw_access.guard_used_replacement_bind(),
  public.club_access_replace_used_member(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.club_access_replace_used_member(uuid,uuid,text,text) to service_role;
commit;
