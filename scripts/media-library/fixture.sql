create role anon;
create role authenticated;
create role service_role bypassrls;
create role authenticator login password 'fixture-only';
grant anon,authenticated,service_role to authenticator;
create table public.gallery_items (
  id uuid primary key default gen_random_uuid(), title text, category text,
  image_url text, thumbnail_url text, sort_order integer, is_featured boolean,
  is_active boolean, created_at timestamptz default now()
);
alter table public.gallery_items enable row level security;
create policy gallery_public on public.gallery_items for select using(is_active);
grant all on public.gallery_items to anon,authenticated,service_role;
insert into public.gallery_items(title,category,image_url,is_active)
  values ('Legacy fixture','other','/images/gallery/team-photo-01.jpg',true);
