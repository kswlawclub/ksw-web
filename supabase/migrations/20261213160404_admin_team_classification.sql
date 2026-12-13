begin;

-- Absence means unclassified. Never attach operational metadata to public team rows.
create table public.team_admin_classifications (
  team_id uuid primary key references public.teams(id) on delete cascade,
  classification text not null check (classification in ('real','test'))
);
alter table public.team_admin_classifications enable row level security;
revoke all on public.team_admin_classifications from public, anon, authenticated, service_role;
grant select, insert, update on public.team_admin_classifications to service_role;

create function public.admin_save_classified_team(
  p_id uuid, p_create boolean, p_name text, p_short_name text, p_logo_url text,
  p_is_ksw boolean, p_is_active boolean, p_classification text
) returns uuid language plpgsql security invoker set search_path = '' as $$
begin
  if p_id is null or p_create is null or p_is_active is null or p_is_ksw is null
     or nullif(trim(p_name),'') is null or nullif(trim(p_short_name),'') is null
     or p_classification is null or p_classification not in ('real','test') then
    raise exception 'Invalid team details' using errcode='22023';
  end if;
  if p_create then
    insert into public.teams(id,name,short_name,logo_url,is_ksw,is_active)
    values(p_id,p_name,p_short_name,p_logo_url,p_is_ksw,p_is_active)
    on conflict(id) do nothing;
    if not found then
      -- Only acknowledge an identical retry; never repurpose or overwrite a team ID.
      if exists(select 1 from public.teams t join public.team_admin_classifications c on c.team_id=t.id
        where t.id=p_id and (t.name,t.short_name,t.logo_url,t.is_ksw,t.is_active,c.classification)
          is not distinct from (p_name,p_short_name,p_logo_url,p_is_ksw,p_is_active,p_classification)) then
        return p_id;
      end if;
      raise exception 'Team identity conflict' using errcode='23505';
    end if;
  else
    update public.teams set name=p_name,short_name=p_short_name,logo_url=p_logo_url,
      is_ksw=p_is_ksw,is_active=p_is_active where id=p_id;
    if not found then raise exception 'Team not found' using errcode='P0002'; end if;
  end if;
  insert into public.team_admin_classifications(team_id,classification) values(p_id,p_classification)
    on conflict(team_id) do update set classification=excluded.classification;
  return p_id;
end;
$$;
revoke all on function public.admin_save_classified_team(uuid,boolean,text,text,text,boolean,boolean,text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_save_classified_team(uuid,boolean,text,text,text,boolean,boolean,text)
  to service_role;
commit;
