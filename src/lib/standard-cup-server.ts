import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { CupState } from "@/lib/standard-cup-operations";

export async function readStandardCup(id: string, competition?: Record<string, unknown>): Promise<CupState | null> {
  const db = getSupabaseAdmin();
  if (!db) return null;
  const { data, error } = await db.rpc("standard_cup_state", { p_id: id });
  if (error) console.error("standard cup read", error.code);
  if (error || !data || data.id !== id) return null;
  // The workspace already has the league record. Mutations re-read it by ID,
  // never taking a slug, policy or seed list from the submitted command.
  const league = competition ?? (await db.from("leagues").select("id, slug").eq("id", id).maybeSingle()).data;
  if (!league || league.id !== id || !("slug" in league)) return null;
  return { ...data, competitionSlug: typeof league.slug === "string" ? league.slug : undefined };
}
