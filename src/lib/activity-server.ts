import "server-only";
import { cookies } from "next/headers";
import { createHmac } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getMemberDisplayName, isMembershipType } from "@/lib/club-members";
import { memberCookie, memberSessionDigest } from "@/lib/member-access";
import { hubEnabled } from "@/lib/member-hub";
import type { Activity } from "@/lib/activities";

export const activitiesEnabled = () => hubEnabled() && process.env.KSW_ACTIVITY_CENTER_ENABLED === "true";

export async function activityDigest() {
  return activitiesEnabled() ? memberSessionDigest((await cookies()).get(memberCookie)?.value) : null;
}

// Bind a rendered choice to this session and version without exposing the digest or actor.
export function answerStamp(digest: string, id: string, version: number) {
  return createHmac("sha256",digest).update("activity:" + id + ":" + version).digest("hex");
}

export const privateText = /@|https?:\/\/|(?:[0-9๐-๙][ ().+-]*){9}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i;

type Snapshot = Omit<Activity,"groups"> & {
  participants: { band: number | null; nickname: string | null; membership_type: string | null }[];
};

function project(row: Snapshot, detail: boolean): Activity {
  const { participants, ...event } = row;
  if (detail && participants.length !== event.joined) throw Error("Incomplete snapshot");
  const groups = new Map<number | null, string[]>();
  for (const p of participants) {
    const name = p.nickname?.trim() && p.membership_type && isMembershipType(p.membership_type) &&
      !privateText.test(p.nickname) && !/[\r\n]/.test(p.nickname)
      ? getMemberDisplayName({ nickname:p.nickname, membership_type:p.membership_type }) : "ไม่แสดงชื่อ";
    const names = groups.get(p.band) ?? [];
    names.push(name);
    groups.set(p.band, names);
  }
  return { ...event, groups: Array.from(groups, ([band,names]) => ({band,names}))
    .sort((a,b) => (a.band ?? 100) - (b.band ?? 100)) };
}

export async function memberActivity(id: string, digest: string) {
  if (!activitiesEnabled()) return null;
  try {
    const result = await getSupabaseAdmin()?.rpc("club_activity_member", { p_digest:digest, p_id:id });
    if (!result?.data || result.error || result.data.id !== id || !["open","closed"].includes(result.data.status)) return null;
    return project(result.data,true);
  } catch { return null; }
}

export async function upcomingActivities() {
  const digest = await activityDigest();
  if (!digest) return null;
  try {
    const result = await getSupabaseAdmin()?.rpc("club_activity_member", { p_digest:digest, p_id:null });
    if (result?.error || !Array.isArray(result?.data)) return null;
    return result.data.map((a: Snapshot) => project(a,false));
  } catch { return null; }
}

export async function adminActivities() {
  if (!activitiesEnabled()) return null;
  try {
    const result = await getSupabaseAdmin()?.rpc("club_activity_admin_list");
    if (result?.error || !Array.isArray(result?.data)) return null;
    return result.data.map((a: Snapshot) => project(a,true));
  } catch { return null; }
}
