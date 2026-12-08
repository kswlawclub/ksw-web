-- Reviewed candidate only. Reuse gallery UUIDs; no object import, move or delete.
begin;
alter table public.gallery_items
  add column if not exists media_state text not null default 'legacy'
    check (media_state in ('legacy','ready','archived') and
           (media_state <> 'archived' or is_active is false)),
  add column if not exists media_revision integer not null default 1 check (media_revision > 0);
create unique index if not exists gallery_media_identity_state
  on public.gallery_items(id,media_state);

create table if not exists public.media_draft_slots (
  slot text primary key check (slot in ('home.hero','life.feature','life.sideline','life.community')),
  asset_id uuid,
  required_state text not null default 'ready' check (required_state='ready'),
  revision integer not null default 1 check (revision>0),
  foreign key (asset_id,required_state) references public.gallery_items(id,media_state)
    on delete restrict on update restrict
);
create index if not exists media_draft_slots_asset on public.media_draft_slots(asset_id);
insert into public.media_draft_slots(slot) values
  ('home.hero'),('life.feature'),('life.sideline'),('life.community') on conflict do nothing;
alter table public.media_draft_slots enable row level security;
revoke all on public.media_draft_slots from public,anon,authenticated,service_role;
grant select on public.media_draft_slots to service_role;

-- Preserve the existing public Gallery query, including its sort/filter columns.
alter table public.gallery_items enable row level security;
drop policy if exists media_published_only on public.gallery_items;
create policy media_published_only on public.gallery_items as restrictive for select
  to anon,authenticated using (is_active is true);
revoke all on public.gallery_items from public,anon,authenticated;
grant select (id,title,category,image_url,thumbnail_url,sort_order,is_featured,is_active,created_at)
  on public.gallery_items to anon,authenticated;
revoke all on public.gallery_items from service_role;
grant select on public.gallery_items to service_role;

create or replace function public.guard_gallery_media() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op <> 'UPDATE' then raise exception 'Archive media instead'; end if;
  if new.id <> old.id then raise exception 'Immutable media identity'; end if;
  new.media_revision := old.media_revision+1;
  return new;
end $$;
create or replace trigger guard_gallery_media_update before update or delete
  on public.gallery_items for each row execute function public.guard_gallery_media();
revoke all on function public.guard_gallery_media() from public,anon,authenticated;

-- Old deployments write directly with their service role. Only the new Admin
-- actions call this entry point after verifying consent and both objects.
create or replace function public.write_gallery_media(p_id uuid,p_revision integer,p_changes jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v public.gallery_items; saved uuid;
begin
  if p_changes is null then
    update public.gallery_items set media_state='archived',is_active=false
      where id=p_id and media_revision=p_revision returning id into saved;
  else
    if jsonb_typeof(p_changes)<>'object' or not (p_changes ?& array[
      'title','category','image_url','thumbnail_url','sort_order','is_featured','is_active','media_state'])
      then raise exception 'Incomplete media payload'; end if;
    -- Only the named columns below can be persisted; never accept identity or version from JSON.
    v := jsonb_populate_record(null::public.gallery_items,p_changes);
    if v.media_state not in ('legacy','ready') or v.media_state is null
       or (v.media_state='ready' and (nullif(v.image_url,'') is null or nullif(v.thumbnail_url,'') is null))
      then raise exception 'Invalid media state'; end if;
    if p_id is null and p_revision is null and v.media_state='ready' then
      insert into public.gallery_items(title,category,image_url,thumbnail_url,sort_order,is_featured,is_active,media_state)
        values(v.title,v.category,v.image_url,v.thumbnail_url,v.sort_order,v.is_featured,v.is_active,v.media_state)
        returning id into saved;
    else
      update public.gallery_items g set title=v.title, category=v.category,image_url=v.image_url,
        thumbnail_url=v.thumbnail_url,sort_order=v.sort_order,is_featured=v.is_featured,
        is_active=v.is_active,media_state=v.media_state
        where g.id=p_id and g.media_revision=p_revision and (v.media_state='ready' or
          (g.media_state='legacy' and g.image_url is not distinct from v.image_url
            and g.thumbnail_url is not distinct from v.thumbnail_url)) returning g.id into saved;
    end if;
  end if;
  if saved is null then raise exception 'Unavailable or stale media'; end if;
  return saved;
end $$;
revoke all on function public.write_gallery_media(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.write_gallery_media(uuid,integer,jsonb) to service_role;

-- Check both the selected asset version and the slot version in one transaction.
create or replace function public.select_draft_media(p_slot text,p_slot_revision integer,
  p_asset uuid,p_asset_revision integer) returns void language plpgsql security definer
set search_path='' as $$
begin
  if p_asset is not null then
    perform 1 from public.gallery_items where id=p_asset and media_state='ready'
      and media_revision=p_asset_revision for share;
    if not found then raise exception 'Unavailable or stale media'; end if;
  end if;
  update public.media_draft_slots set asset_id=p_asset,revision=revision+1
    where slot=p_slot and revision=p_slot_revision and asset_id is distinct from p_asset;
  if not found and not exists (select from public.media_draft_slots where slot=p_slot
    and revision=p_slot_revision and asset_id is not distinct from p_asset) then
    raise exception 'Unavailable or stale slot';
  end if;
end $$;
revoke all on function public.select_draft_media(text,integer,uuid,integer) from public,anon,authenticated;
grant execute on function public.select_draft_media(text,integer,uuid,integer) to service_role;
-- A table-level REVOKE does not cancel inherited or pre-existing column grants.
-- Fail the entire migration rather than silently accepting an unexpected ACL.
do $$
declare r text;
begin
  if has_any_column_privilege('service_role','public.gallery_items','INSERT,UPDATE')
     or has_table_privilege('service_role','public.gallery_items','DELETE,TRUNCATE')
     or has_any_column_privilege('service_role','public.media_draft_slots','INSERT,UPDATE')
     then raise exception 'Legacy media writers are not fenced'; end if;
  foreach r in array array['anon','authenticated'] loop
    if has_any_column_privilege(r,'public.gallery_items','INSERT')
       or has_any_column_privilege(r,'public.gallery_items','UPDATE')
       or has_table_privilege(r,'public.gallery_items','DELETE,TRUNCATE')
       or has_column_privilege(r,'public.gallery_items','media_state','SELECT')
       or has_column_privilege(r,'public.gallery_items','media_revision','SELECT')
       or has_any_column_privilege(r,'public.media_draft_slots','SELECT,INSERT,UPDATE')
       or has_table_privilege(r,'public.media_draft_slots','DELETE,TRUNCATE')
       or has_function_privilege(r,'public.select_draft_media(text,integer,uuid,integer)','EXECUTE')
       or has_function_privilege(r,'public.write_gallery_media(uuid,integer,jsonb)','EXECUTE') then
      raise exception 'Unexpected public media privileges; review ACLs before release';
    end if;
  end loop;
end $$;
commit;
