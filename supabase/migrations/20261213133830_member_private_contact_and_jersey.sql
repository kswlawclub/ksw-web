begin;
alter table public.club_members
  add column contact_email text,
  add column jersey_name text;

-- Existing roles use an explicit column allowlist; do not expand it or rely on RLS to hide fields.
do $$
declare col text; actor text; privilege text;
begin
  foreach col in array array['contact_email','jersey_name'] loop
    foreach actor in array array['anon','authenticated'] loop
      foreach privilege in array array['SELECT','INSERT','UPDATE','REFERENCES'] loop
        if has_column_privilege(actor,'public.club_members',col,privilege) then
          raise exception 'Unexpected public privilege on new private member field';
        end if;
      end loop;
    end loop;
    foreach privilege in array array['SELECT','INSERT','UPDATE'] loop
      if not has_column_privilege('service_role','public.club_members',col,privilege) then
        raise exception 'Missing Admin member field privilege';
      end if;
    end loop;
  end loop;
end $$;
commit;
