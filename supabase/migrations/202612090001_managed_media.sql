-- Independent namespace. Fail on name collision; never adopt a pre-existing principal.
begin;
create role ksw_media_writer login nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls;
create schema managed_media;
revoke all on schema managed_media from public, anon, authenticated, service_role, authenticator;
grant usage on schema managed_media to ksw_media_writer;

create table managed_media.versions (
  id uuid primary key,
  asset_id uuid not null,
  store text not null check (store ~ '^[a-z0-9]{1,64}$'),
  full_hash text not null check (full_hash ~ '^[a-f0-9]{64}$'),
  thumb_hash text not null check (thumb_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  unique(asset_id,id)
);
create table managed_media.assets (
  id uuid primary key,
  title text not null check (length(btrim(title)) between 1 and 240),
  category text not null check (category in ('team-photo','matchday','team-spirit','sideline','community','training','other')),
  version_id uuid not null,
  archived boolean not null default false,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  foreign key(id,version_id) references managed_media.versions(asset_id,id)
);
create table managed_media.slots (
  slot text primary key check (slot in ('home.hero','life.feature','life.sideline','life.community')),
  asset_id uuid references managed_media.assets,
  revision integer not null default 1 check (revision > 0)
);
insert into managed_media.slots(slot) values ('home.hero'),('life.feature'),('life.sideline'),('life.community');

create function managed_media.save_asset(a uuid, expected integer, label text, cat text,
  v uuid, store_name text, full_digest text, thumb_digest text) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if expected <> 0 then
    perform 1 from managed_media.assets where id=a and revision=expected for update;
    if not found then raise exception 'stale asset'; end if;
  end if;
  if v is not null then
    insert into managed_media.versions(id,asset_id,store,full_hash,thumb_hash)
      values(v,a,store_name,full_digest,thumb_digest);
  end if;
  if expected=0 then
    insert into managed_media.assets(id,title,category,version_id) values(a,label,cat,v);
  else
    update managed_media.assets set title=label,category=cat,version_id=coalesce(v,version_id),
      archived=false,revision=revision+1 where id=a and revision=expected;
    if not found then raise exception 'stale asset'; end if;
  end if;
  return a;
end $$;

create function managed_media.archive_asset(a uuid, expected integer) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform 1 from managed_media.assets where id=a and revision=expected and not archived for update;
  if not found then raise exception 'stale asset'; end if;
  if exists(select 1 from managed_media.slots where asset_id=a) then
    raise exception 'asset in use' using errcode='23503';
  end if;
  update managed_media.assets set archived=true, revision=revision+1 where id=a;
end $$;

create function managed_media.select_slot(s text, expected integer, a uuid, asset_revision integer) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if a is not null then
    perform 1 from managed_media.assets where id=a and revision=asset_revision and not archived for share;
    if not found then raise exception 'stale asset'; end if;
  end if;
  update managed_media.slots set asset_id=a, revision=revision+(asset_id is distinct from a)::integer
    where slot=s and revision=expected;
  if not found then raise exception 'stale slot'; end if;
end $$;

revoke all on all tables in schema managed_media from public, anon, authenticated, service_role, authenticator, ksw_media_writer;
revoke all on all functions in schema managed_media from public, anon, authenticated, service_role, authenticator, ksw_media_writer;
grant select on all tables in schema managed_media to ksw_media_writer;
grant execute on all functions in schema managed_media to ksw_media_writer;
commit;
