import "server-only";
import { cookies } from "next/headers";
import { getMemberDisplayName, isMemberId } from "@/lib/club-members";
import { memberAccessEnabled, memberCookie, memberSessionDigest } from "@/lib/member-access";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const hubEnabled = () => memberAccessEnabled() && process.env.KSW_MEMBER_HUB_ENABLED === "true";

// Never infer a subject from an Admin session or a capability flag.
export async function hubSubject(value: string | undefined) {
  if (!hubEnabled()) return null;
  const hash = memberSessionDigest(value);
  if (!hash) return null;
  try {
    const result = await getSupabaseAdmin()?.rpc("club_hub_subject", { p_digest: hash });
    return !result?.error && isMemberId(result?.data) ? result.data : null;
  } catch { return null; }
}

export async function currentHubSubject() {
  return hubSubject((await cookies()).get(memberCookie)?.value);
}

// The page receives a display name, never an ID, email or grant.
export async function currentHubName() {
  const id = await currentHubSubject();
  if (!id) return null;
  try {
    const result = await getSupabaseAdmin()?.from("club_members")
      .select("nickname,membership_type").eq("id", id).eq("is_active", true).maybeSingle();
    const row = result?.data;
    if (result?.error || typeof row?.nickname !== "string" || !row.nickname.trim() ||
        (row.membership_type !== "ordinary" && row.membership_type !== "extraordinary")) return null;
    return getMemberDisplayName(row);
  } catch { return null; }
}
