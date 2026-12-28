import "server-only";
import { cookies } from "next/headers";
import { createHmac } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getMemberDisplayName, isMembershipType } from "@/lib/club-members";
import { memberCookie, memberSessionDigest } from "@/lib/member-access";
import { hubEnabled } from "@/lib/member-hub";
import { mapPin, privateText, type Activity, type RosterEntry } from "@/lib/activities";

export const activitiesEnabled = () => hubEnabled() && process.env.KSW_ACTIVITY_CENTER_ENABLED === "true";

export async function activityDigest() {
  return activitiesEnabled() ? memberSessionDigest((await cookies()).get(memberCookie)?.value) : null;
}

// Bind a rendered choice to this session and version without exposing the digest or actor.
export function answerStamp(digest: string, id: string, version: number, eventVersion: number) {
  return createHmac("sha256",digest).update("activity:" + id + ":" + version + ":" + eventVersion).digest("hex");
}

type Snapshot = Omit<Activity,"groups"> & {
  participants: { band: number | null; nickname: string | null; membership_type: string | null }[];
};

type Identity = Pick<Snapshot["participants"][number],"nickname"|"membership_type">;
function display(p: Identity) {
  return p.nickname?.trim() && p.membership_type && isMembershipType(p.membership_type) &&
    !privateText.test(p.nickname) && !/[\p{Cc}\p{Cf}]/u.test(p.nickname)
    ? getMemberDisplayName({nickname:p.nickname, membership_type:p.membership_type}) : "ไม่แสดงชื่อ";
}

function project(row: Snapshot, detail: boolean): Activity {
  const {participants,id,version,status,title,venue,note,starts_at,ends_at,cutoff,kind,reference_be,
    as_of,edited_at,canceled_at,mine,joined} = row;
  const event = {id,version,status,title:canceled_at ? title.replace(/^ยกเลิกกิจกรรมแล้ว: /,"") : title,
    venue,note,starts_at,ends_at,cutoff,kind,reference_be,as_of,edited_at,canceled_at,mine,joined,
    map_url:row.map_url ? mapPin(row.map_url) : null};
  if (detail && participants.length !== event.joined) throw Error("Incomplete snapshot");
  const groups = new Map<number | null, string[]>();
  for (const p of participants) {
    const names = groups.get(p.band) ?? [];
    names.push(display(p));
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
    return result.data.map((a: Snapshot) => ({
      ...project(a,true), declined:a.declined, unanswered:a.unanswered, review:a.review,
    }));
  } catch { return null; }
}

export async function adminRoster(id:string,version:number) {
  if (!activitiesEnabled()) return null;
  const result = await getSupabaseAdmin()?.rpc("club_activity_roster",{p_id:id,p_version:version});
  const data = result?.data;
  if (result?.error || data?.event?.id!==id || data.event.version!==version || !Array.isArray(data.roster)) return null;
  const roster: RosterEntry[] = data.roster.map((p: Identity & Omit<RosterEntry,"name">)=>({
    name:display(p), choice:p.choice, active:p.active, eligible:p.eligible,
  }));
  const event = project(data.event,true);
  if (roster.filter(r=>r.choice==="join").length!==event.joined) return null;
  return {roster,event:{...event,
    declined:roster.filter(r=>r.choice==="decline").length,
    unanswered:roster.filter(r=>r.active && r.eligible && !r.choice).length,
    review:roster.filter(r=>!r.active && r.choice==="join").length,
  }};
}
