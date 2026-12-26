begin;
set local lock_timeout = '3s';
set local statement_timeout = '15s';

-- Fail closed if the installed rule differs from the reviewed baseline.
lock table public.club_members in access exclusive mode;
do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conrelid = 'public.club_members'::regclass
      and conname = 'club_members_birth_year_be_check'
      and contype = 'c'
      and pg_catalog.pg_get_expr(conbin, conrelid) =
        '((birth_year_be IS NULL) OR ((birth_year_be >= 2510) AND (birth_year_be <= 2545)))'
  ) then
    raise exception 'Unexpected club_members birth year constraint; review before proceeding';
  end if;
end $$;

-- Check existing rows under the wider rule before retiring the original.
alter table public.club_members
  add constraint club_members_birth_year_be_expanded
  check (birth_year_be is null or birth_year_be between 2508 and 2545);
alter table public.club_members drop constraint club_members_birth_year_be_check;
alter table public.club_members
  rename constraint club_members_birth_year_be_expanded to club_members_birth_year_be_check;

commit;
