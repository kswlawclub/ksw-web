import "server-only";
import type { User } from "@supabase/supabase-js";
import type { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { AccessRow, Grant, Member, SignIn } from "./sign-in";

type Db = NonNullable<ReturnType<typeof getSupabaseAdmin>>;
export type GrantMetadata = { id: string; revision: string; user_id: string | null; history_complete: boolean };

// GoTrue timestamps have an explicit zone. Reject invalid calendar days that Date.parse rolls forward.
function validInstant(raw: unknown) {
  return typeof raw === "string" && /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(raw)
    && Number.isFinite(Date.parse(raw)) && new Date(raw.slice(0, 10)).toISOString().startsWith(raw.slice(0, 10));
}

type Receipt = { grant_id: string; revision: string; confirmed: boolean };

export async function readReceipts(db: Db | null) {
  if (!db) return [];
  try {
    const { data, error } = await db.rpc("club_first_access_report")
      .abortSignal(AbortSignal.timeout(5000)).returns<Receipt[]>();
    return !error && Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function signInFor(user: User, grant: Grant, evidence?: Receipt | null): SignIn {
  const receipt = user.app_metadata?.ksw_enrollment_id;
  if ((receipt != null && receipt !== grant.id) || user.email_change_sent_at ||
    (user.role && user.role !== "authenticated") || !validInstant(user.email_confirmed_at)) {
    return { kind: "unknown" };
  }
  if (evidence?.revision !== grant.revision || typeof evidence.confirmed !== "boolean") return { kind: "unknown" };
  return { kind: evidence.confirmed ? "confirmed" : "waiting" };
}

export async function registryRows(db: Db, rows: Grant[], members: Member[], metadata: GrantMetadata[], receipts: Receipt[]): Promise<AccessRow[]> {
  const active = new Set(members.filter(m => m.is_active === true).map(m => m.id));
  const byId = new Map(metadata.map(g => [g.id, g]));
  // Absence, stale revisions or conflicting rows are not evidence of a pending visit.
  const evidence = new Map<string, Receipt | null>();
  for (const item of receipts) {
    if (item?.grant_id) evidence.set(item.grant_id, evidence.has(item.grant_id) ? null : item);
  }
  const reads = new Map<string, Promise<User | null>>();

  async function read(userId: string) {
    try {
      const { data, error } = await db.auth.admin.getUserById(userId);
      return error ? null : data?.user ?? null;
    } catch {
      return null;
    }
  }

  async function project(row: Grant): Promise<AccessRow> {
    const reportable = row.status === "eligible" && row.login_enabled === true && !!row.member_id && active.has(row.member_id);
    const result: AccessRow = { ...row, cancelCandidate: false, signIn: { kind: reportable ? "unknown" : "excluded" } };
    const g = byId.get(row.id);
    if (!g || !row.revision || g.revision !== row.revision || typeof g.history_complete !== "boolean") return result;

    // Only the former history_complete=true subset can be a cancellation candidate.
    // The retirement RPC still rechecks history under lock.
    const complete = g.history_complete === true;
    if (row.status === "unbound" && g.user_id === null && !row.login_enabled && !row.finance_read) {
      result.cancelCandidate = complete;
      return result;
    }
    if (row.status !== "eligible" || !g.user_id || (!complete && !reportable)) return result;

    if (!reads.has(g.user_id)) reads.set(g.user_id, read(g.user_id));
    const u = await reads.get(g.user_id);
    if (u?.id === g.user_id && typeof u.email === "string" && u.email.trim().toLowerCase() === row.email &&
      u.email_confirmed_at && !u.deleted_at && !u.new_email && !u.is_anonymous && !u.is_sso_user &&
      (!u.banned_until || Date.parse(u.banned_until) <= Date.now())) {
      result.cancelCandidate = complete && !u.last_sign_in_at && u.app_metadata?.ksw_enrollment_id === row.id;
      if (reportable && row.email) result.signIn = signInFor(u, row, evidence.get(row.id));
    }
    return result;
  }

  const projected: AccessRow[] = [];
  for (let offset = 0; offset < rows.length; offset += 4) {
    projected.push(...await Promise.all(rows.slice(offset, offset + 4).map(project)));
  }
  return projected;
}
