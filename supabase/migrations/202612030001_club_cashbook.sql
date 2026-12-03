-- Apply only this reviewed migration. Existing project history is not a replay plan.
begin;

create table public.club_cashbook (
  entry_id uuid not null,
  revision integer not null check (revision > 0),
  request_id uuid not null unique,
  operation text not null check (operation in ('post','correct','cancel')),
  kind text not null check (kind in ('opening','income','expense')),
  business_date date not null,
  amount_satang bigint not null check (amount_satang between 0 and 999999999999),
  category text not null check (length(trim(category)) between 1 and 80),
  description text not null check (length(trim(description)) between 1 and 240),
  private_note text not null default '' check (length(private_note) <= 1000),
  reason text not null default '' check (length(reason) <= 240),
  recorded_at timestamptz not null default now(),
  actor text not null default 'shared_admin' check (actor = 'shared_admin'),
  -- The original encoded image stays on its immutable revision. Later revisions
  -- may point to that revision of the same entry without copying the bytes.
  evidence_revision integer,
  evidence_webp bytea,
  primary key (entry_id,revision),
  foreign key (entry_id,evidence_revision) references public.club_cashbook(entry_id,revision),
  check ((revision = 1 and operation = 'post' and reason = '')
      or (revision > 1 and operation in ('correct','cancel') and length(trim(reason)) > 0)),
  check (kind = 'opening' or amount_satang > 0),
  check (kind <> 'opening' or operation <> 'cancel'),
  check (evidence_revision is null or evidence_revision between 1 and revision),
  check ((evidence_webp is not null) = (evidence_revision is not distinct from revision)),
  check (octet_length(evidence_webp) between 1 and 2000000)
);
create unique index club_cashbook_single_opening on public.club_cashbook(kind)
  where kind = 'opening' and revision = 1;

create function public.club_cashbook_check_revision() returns trigger
language plpgsql set search_path = '' as $$
declare
  previous public.club_cashbook;
  opened_on date;
begin
  -- One club book. Serialize writers until commit; each query after waiting
  -- must see the winning transaction rather than a fixed transaction snapshot.
  if current_setting('transaction_isolation') not in ('read committed','read uncommitted') then
    raise exception 'Cashbook writes require read committed isolation' using errcode = '25000';
  end if;
  perform pg_advisory_xact_lock('public.club_cashbook'::regclass::oid::bigint);
  -- Let the unique constraint and the action's content comparison handle retries.
  if exists (select from public.club_cashbook where request_id = new.request_id) then
    return new;
  end if;
  if new.revision > 1 then
    select * into previous from public.club_cashbook
      where entry_id = new.entry_id and revision = new.revision - 1;
    if not found or previous.operation = 'cancel'
        or ((previous.kind = 'opening') <> (new.kind = 'opening')) then
      raise exception 'Invalid cashbook revision' using errcode = '23514';
    end if;
  end if;
  if new.kind = 'opening' then
    if exists (select from (
      select distinct on (entry_id) operation, business_date from public.club_cashbook
      where kind <> 'opening' order by entry_id, revision desc
    ) effective where operation <> 'cancel' and business_date < new.business_date) then
      raise exception 'Opening follows an effective entry' using errcode = 'KC003';
    end if;
  else
    select business_date into opened_on from public.club_cashbook
      where kind = 'opening' order by revision desc limit 1;
    if not found then
      raise exception 'Opening required' using errcode = 'KC001';
    elsif new.operation <> 'cancel' and new.business_date < opened_on then
      raise exception 'Entry precedes opening' using errcode = 'KC002';
    end if;
  end if;
  return new;
end;
$$;
create trigger club_cashbook_check_revision before insert on public.club_cashbook
  for each row execute function public.club_cashbook_check_revision();
alter table public.club_cashbook enable row level security;
revoke all on public.club_cashbook from public, anon, authenticated, service_role;
revoke all on function public.club_cashbook_check_revision() from public, anon, authenticated;
grant select, insert (entry_id,revision,request_id,operation,kind,business_date,amount_satang,
  category,description,private_note,reason,evidence_revision,evidence_webp)
  on public.club_cashbook to service_role;
-- One statement snapshot for the statement and audit trail; exclude image bytes.
create function public.club_cashbook_history() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.recorded_at, r.entry_id, r.revision), '[]'::jsonb)
  from (select entry_id, revision, request_id, operation, kind, business_date, amount_satang,
    category, description, private_note, reason, recorded_at, actor, evidence_revision
    from public.club_cashbook) r;
$$;
revoke all on function public.club_cashbook_history() from public, anon, authenticated;
grant execute on function public.club_cashbook_history() to service_role;
-- Abort the whole migration if inherited privileges defeat these direct grants.
do $check$
declare viewer text;
begin
  foreach viewer in array array['anon','authenticated'] loop
    if has_any_column_privilege(viewer,'public.club_cashbook','SELECT,INSERT,UPDATE,REFERENCES')
      or has_table_privilege(viewer,'public.club_cashbook','DELETE,TRUNCATE,TRIGGER')
      or has_function_privilege(viewer,'public.club_cashbook_history()','EXECUTE') then
      raise exception 'Unexpected effective cashbook privilege for %', viewer;
    end if;
  end loop;
  if has_any_column_privilege('service_role','public.club_cashbook','UPDATE')
    or has_table_privilege('service_role','public.club_cashbook','DELETE,TRUNCATE') then
    raise exception 'Cashbook history must be append-only for application roles';
  end if;
end;
$check$;
commit;
