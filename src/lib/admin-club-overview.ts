import "server-only";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { bangkokDate, cashStatement, money, type CashRow } from "@/lib/club-cashbook";
import { analyticsRangeBounds, activityCounter } from "@/lib/analytics/analytics-dashboard-math";

type Db = NonNullable<ReturnType<typeof getSupabaseAdmin>>;

async function members(db: Db) {
  // Each active PK counts once, including coaches. Only break down a complete small roster.
  const { data, count, error } = await db.from("club_members").select("membership_type", { count: "exact" })
    .eq("is_active", true).limit(100);
  if (error || count === null || !data) return null;
  const breakdown = count === data.length ? {
    ordinary: data.filter(row => row.membership_type === "ordinary").length,
    extraordinary: data.filter(row => row.membership_type === "extraordinary").length,
  } : null;
  return { count, breakdown };
}

async function cash(db: Db, period: string) {
  const { data, error } = await db.rpc("club_cashbook_history");
  if (error || !Array.isArray(data)) return null;
  const statement = cashStatement(data as CashRow[], period);
  return statement.initialized ? { balance: money(statement.closing) } : { balance: null };
}

async function sponsors(db: Db) {
  const { count, error } = await db.from("sponsors").select("id", { count: "exact", head: true }).eq("is_active", true);
  return error ? null : count;
}

async function activity(db: Db, now: Date) {
  const { currentStart, currentEnd } = analyticsRangeBounds(now, 30);
  const totals = activityCounter();
  let offset = 0;
  let expected: number | null = null;
  do {
    const { data, count, error } = await db.from("analytics_events")
      .select("event_type,visitor_id", offset === 0 ? { count: "exact" } : {})
      .gte("occurred_at", currentStart.toISOString()).lt("occurred_at", currentEnd.toISOString())
      .order("occurred_at").order("id").range(offset, offset + 999);
    if (error || !data) return null;
    if (offset === 0) expected = count;
    if (expected === null || (!data.length && offset < expected)) return null;
    totals.add(data);
    offset += data.length;
  } while (offset < expected);
  return offset === expected ? totals.totals() : null;
}

async function competitions(db: Db) {
  const { data, error } = await db.from("leagues").select("id,name,season_status,start_date,end_date")
    .in("season_status", ["active", "upcoming"])
    .order("start_date", { ascending: true, nullsFirst: false }).order("id").limit(5);
  return error ? null : data as { id: string; name: string; season_status: string; start_date: string | null; end_date: string | null }[] | null;
}

export async function loadAdminClubOverview() {
  await requireAdminSession();
  const now = new Date(), today = bangkokDate(now);
  const client = Promise.resolve().then(getSupabaseAdmin);
  async function read<T>(load: (db: Db) => Promise<T>) {
    try { const db = await client; return db ? await load(db) : null; }
    catch { return null; }
  }
  // Start independent reads here. Only the projected results reach the server-rendered view.
  return {
    today, members: read(members), cash: read(db => cash(db, today.slice(0, 7))),
    sponsors: read(sponsors), activity: read(db => activity(db, now)), competitions: read(competitions),
  };
}

export type ClubOverview = Awaited<ReturnType<typeof loadAdminClubOverview>>;
