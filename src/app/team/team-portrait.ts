import "server-only";
import { createHash } from "node:crypto";
import { getSupabase } from "@/lib/supabase";

// Pin the selected record without publishing its database ID or storage URL.
const portraitFingerprint = "6bb4ea5840381d6def89878462b0c7e565fcfff407541b0ee521ff7b65a2fd14";

export async function getTeamPortrait(): Promise<string | null> {
  const client = getSupabase();
  if (!client) return null;
  try {
    const { data, error } = await client.from("gallery_items")
      .select("id, image_url").eq("is_active", true).eq("title", "ภาพทีม KSW L.C.");
    if (error) return null;
    const selected = data?.find(({ id }) =>
      typeof id === "string" && createHash("sha256").update(id).digest("hex") === portraitFingerprint
    );
    return selected?.image_url || null;
  } catch {
    // The optional photograph must not interrupt the roster.
    return null;
  }
}
