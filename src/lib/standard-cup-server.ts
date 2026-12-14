import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { CupState } from "@/lib/standard-cup-operations";

export async function readStandardCup(id: string): Promise<CupState | null> {
  const db = getSupabaseAdmin();
  if (!db) return null;
  const { data, error } = await db.rpc("standard_cup_state", { p_id: id });
  if (error) console.error("standard cup read", error.code);
  return error ? null : data;
}
