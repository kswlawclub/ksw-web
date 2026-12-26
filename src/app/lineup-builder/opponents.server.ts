import "server-only";

import type { getSupabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { OpponentTeam } from "./lineup-builder-client";

const batchSize = 100;

// Called after Studio authorization only. null means unavailable, not an empty register.
export async function readOpponents(publicClient: NonNullable<ReturnType<typeof getSupabase>>): Promise<OpponentTeam[] | null> {
  try {
    const teams = await publicClient.from("teams")
      .select("id, name, short_name, logo_url, is_ksw")
      .order("name", { ascending: true });
    if (teams.error || !teams.data) return null;

    const eligible = teams.data.filter(team => {
      const name = `${team.name ?? ""} ${team.short_name ?? ""}`.toLowerCase();
      return !team.is_ksw && team.short_name !== "KSW" && !name.includes("คลองสามวา");
    });
    if (!eligible.length) return [];

    // Only intersect the public projection. Never use the privileged client to read teams.
    const admin = getSupabaseAdmin();
    if (!admin) return null;
    const tags = new Map<string, "real" | "test">();
    for (let start = 0; start < eligible.length; start += batchSize) {
      const ids = eligible.slice(start, start + batchSize).map(team => team.id);
      const { data, error, count } = await admin.from("team_admin_classifications")
        .select("team_id, classification", { count: "exact" }).in("team_id", ids);
      // Missing rows are legitimate for legacy teams; a truncated response is not.
      if (error || !data || count !== data.length) return null;
      for (const { team_id, classification } of data) {
        if (!ids.includes(team_id) || tags.has(team_id) || (classification !== "real" && classification !== "test")) return null;
        tags.set(team_id, classification);
      }
    }

    // #142: the literal full-name prefix excludes legacy simulations even if tagged real.
    return eligible
      .filter(({ id, name }) => tags.get(id) !== "test" && !name.normalize("NFKC").trimStart().startsWith("ทีมทดสอบ"))
      .map(({ id, name, short_name, logo_url }) => ({ id, name, short_name, logo_url }));
  } catch {
    return null;
  }
}
