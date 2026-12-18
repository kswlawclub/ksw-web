begin;

-- No row means unclassified. This is an Admin register preference, not a sporting rule.
create table public.competition_admin_classifications (
  competition_id uuid primary key references public.leagues(id) on delete cascade,
  classification text not null check (classification in ('real', 'test'))
);
alter table public.competition_admin_classifications enable row level security;
revoke all on public.competition_admin_classifications from public, anon, authenticated, service_role;
grant select, insert, update on public.competition_admin_classifications to service_role;

-- Project only the register/editor fields. Scalar subqueries avoid multiplying teams,
-- groups and fixtures; the caller filters and ranges the outer query before projection.
create view public.admin_competition_register with (security_invoker = true) as
select l.id, l.name, l.season, l.slug, l.short_description, l.description,
  l.cover_image_url, l.edition_number, l.start_date, l.end_date, l.location,
  l.location_maps_url, l.display_order, l.competition_type, l.season_status,
  l.is_active, l.is_featured, l.is_published, l.created_at,
  concat_ws(' ', l.name, l.season, l.slug) as search_text,
  coalesce(c.classification, 'unknown') as classification,
  k.template_key,
  (select count(distinct t.team_id) from public.competition_teams t
    where t.competition_id = l.id and t.is_active) as team_count,
  case when l.competition_type = 'cup' then
    (select count(*) from public.competition_groups g where g.competition_id = l.id)
  end as group_count,
  case when k.organizer_revision is not null then
    (select jsonb_build_object('total', count(*), 'finished', count(*) filter (
        where m.status in ('finished','completed') and m.home_score is not null and m.away_score is not null))
      from public.standard_cup_slots s
      left join public.matches m on m.id = s.match_id and m.league_id = s.competition_id
      where s.competition_id = l.id)
  else
    (select jsonb_build_object('total', count(*), 'finished', count(*) filter (
        where m.status in ('finished','completed') and m.home_score is not null and m.away_score is not null))
      from public.matches m where m.league_id = l.id
        and (v.fixture_version is null or m.league_fixture_version = v.fixture_version))
  end as progress
from public.leagues l
left join public.competition_admin_classifications c on c.competition_id = l.id
left join public.competition_knockout_configs k on k.competition_id = l.id and l.competition_type = 'cup'
left join public.competition_league_configs v on v.competition_id = l.id
  and l.competition_type = 'league' and v.template_key = 'standard_league';

revoke all on public.admin_competition_register from public, anon, authenticated, service_role;
grant select on public.admin_competition_register to service_role;
commit;
