"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { isMemberId, type ClubMember } from "@/lib/club-members";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { resolveLineup, validPreference } from "@/lib/lineup-preferences";
import { listMembers } from "./actions";

export type RegisterMember = ClubMember & { lineup_revision: string | null };

export async function listRegisterMembers() {
  // listMembers checks the Admin session before any read. Registration/CSV
  // continues to use that original reader without a dependency on Studio.
  const result = await listMembers();
  if (!result.ok || !result.members) return { ok: false } as const;
  const members = await resolveLineup(result.members);
  return members ? { ok: true, members } as const : { ok: false } as const;
}

export async function saveLineupPreference(id: string, enabled: boolean, revision: string | null) {
  await requireAdminSession();
  const failed = { ok: false } as const;
  if (!isMemberId(id) || typeof enabled !== "boolean" || (revision !== null && !isMemberId(revision))) return failed;
  try {
    const db = getSupabaseAdmin();
    if (!db) return failed;
    const { data, error } = await db.rpc("club_set_lineup_preference", {
      p_member_id: id, p_enabled: enabled, p_expected_revision: revision,
    }).maybeSingle();
    if (error || !validPreference(data) || data.member_id !== id.toLowerCase()
        || data.enabled !== enabled || data.revision === revision?.toLowerCase()) return failed;
    revalidatePath("/admin/members");
    revalidatePath("/lineup-builder");
    return { ok: true, enabled: data.enabled, revision: data.revision } as const;
  } catch {
    return failed;
  }
}
