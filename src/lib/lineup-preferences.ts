import "server-only";
import { isMemberId } from "./club-members";
import { getSupabaseAdmin } from "./supabase-admin";

type Row = { id: string; lineup_enabled: boolean };
type Preference = { member_id: string; enabled: boolean; revision: string };

export function validPreference(row: unknown): row is Preference {
  if (!row || typeof row !== "object") return false;
  const value = row as Partial<Preference>;
  return isMemberId(value.member_id) && isMemberId(value.revision) && typeof value.enabled === "boolean";
}

// Only a complete service-role lookup proves absence. Never infer it from an
// error, a truncated response, or an optional rating join.
export async function resolveLineup<T extends Row>(members: T[]) {
  try {
    const db = getSupabaseAdmin();
    if (!db || members.some(m => !isMemberId(m.id) || typeof m.lineup_enabled !== "boolean")) return null;
    const ids = new Set(members.map(m => m.id));
    if (ids.size !== members.length) return null;
    const choices = new Map<string, Preference>();
    for (let start = 0; start < members.length; start += 100) {
      const batch = members.slice(start, start + 100).map(m => m.id);
      const { data, error, count } = await db.from("club_lineup_preferences")
        .select("member_id,enabled,revision", { count: "exact" }).in("member_id", batch);
      if (error || !Array.isArray(data) || count !== data.length) return null;
      for (const row of data) {
        if (!validPreference(row) || !batch.includes(row.member_id) || choices.has(row.member_id)) return null;
        choices.set(row.member_id, row);
      }
    }
    return members.map(m => {
      const choice = choices.get(m.id);
      return { ...m, lineup_enabled: choice?.enabled ?? m.lineup_enabled, lineup_revision: choice?.revision ?? null };
    });
  } catch {
    return null;
  }
}
