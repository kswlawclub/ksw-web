import { activityOrigin, exactKeys, fields, reply } from "@/lib/activity-http";
import { activityDigest, answerStamp, memberActivity } from "@/lib/activity-server";
import { parseMemberTarget } from "@/lib/member-target";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function POST(request: Request, {params}: {params: Promise<{id:string}>}) {
  const {id} = await params;
  if (!activityOrigin(request) || !parseMemberTarget({kind:"activity",id})) return reply(403);
  const digest = await activityDigest();
  if (!digest) return reply(403);
  const data = await fields(request).catch(()=>null);
  if (!data || !exactKeys(data,["choice","version","stamp"]) || !["join","decline"].includes(data.choice)
    || !/^(0|[1-9]\d{0,8})$/.test(data.version)) return reply(400);
  const version = Number(data.version);
  if (answerStamp(digest,id,version)!==data.stamp) return reply(409);
  try {
    const result = await getSupabaseAdmin()?.rpc("club_activity_answer",{
      p_digest:digest, p_id:id, p_choice:data.choice, p_version:version,
    });
    if (!result || result.error) return reply(503);
    if (result.data?.choice!==data.choice) return reply(409);
    const event = await memberActivity(id,digest);
    if (!event?.mine || event.mine.choice!==data.choice || event.mine.version!==result.data.version) return reply(409);
    return reply(200,{event,stamp:answerStamp(digest,id,event.mine.version)});
  } catch { return reply(503); }
}
