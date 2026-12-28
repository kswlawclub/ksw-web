import { getAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { adminActivities, adminRoster } from "@/lib/activity-server";
import { activityOrigin, exactKeys, fields, reply } from "@/lib/activity-http";
import { parseMemberTarget } from "@/lib/member-target";
import { latestCutoff, lineInvitation, lineSummary, mapPin, privateText } from "@/lib/activities";
import { parseBangkok } from "@/lib/bangkok-date-time";

function details(data: Record<string,string>) {
  const {title,venue,note,kind,year} = data;
  const start = parseBangkok(data.start), end = data.end ? parseBangkok(data.end) : null;
  const map = data.map.trim();
  if (!start || (data.end && (!end || end<start)) || (map && !mapPin(map)) ||
    !title.trim() || title.length>100 || venue.length>120 || note.length>360 ||
    /[\p{Cc}\p{Cf}]/u.test(title+venue) || privateText.test(title) || privateText.test(venue)) return null;
  const values = {p_title:title.trim(),p_venue:venue.trim() || "ไม่ระบุสถานที่",p_note:note.trim(),
    p_starts_at:start,p_ends_at:end,p_map_url:map || null};
  if (data.op==="amend") return values;
  const cutoff = parseBangkok(data.cutoff);
  if (!cutoff || cutoff>latestCutoff(kind,start,end) || !["ordinary","formal"].includes(kind) ||
    (kind==="formal" ? !/^2[56]\d\d$/.test(year) : year!=="")) return null;
  return {...values,p_kind:kind,p_reference_be:year ? Number(year) : null,p_cutoff:cutoff};
}

export async function POST(request: Request) {
  if (!activityOrigin(request) || !await getAdminSession()) return reply(403);
  const data = await fields(request).catch(()=>null);
  if (!data || !parseMemberTarget({kind:"activity",id:data.id})) return reply(400);
  const {op,id,version} = data;
  try {
    if ((op==="summary" || op==="invite") && exactKeys(data,["op","id"])) {
      const event = (await adminActivities())?.find(a=>a.id===id);
      if (!event || event.status==="draft") return reply(409);
      return reply(200,{summary:op==="invite" ? lineInvitation(event) : lineSummary(event)});
    }
    const editing = op==="create" || op==="edit" || op==="amend";
    const keys = ["op","id","version"];
    if (editing) keys.push("title","venue","map","start","end","note");
    if (op==="create" || op==="edit") keys.push("kind","year","cutoff");
    if (!exactKeys(data,keys) || !/^(0|[1-9]\d{0,8})$/.test(version)
      || (!editing && op!=="publish" && op!=="close" && op!=="cancel" && op!=="roster")) return reply(400);
    if (op==="roster") {
      const snapshot = await adminRoster(id,Number(version));
      return snapshot ? reply(200,snapshot) : reply(409);
    }
    const values = editing ? details(data) : {};
    if (!values) return reply(400);
    if (op==="amend") {
      const current = (await adminActivities())?.find(a=>a.id===id);
      if (!current || current.version!==Number(version) || current.canceled_at || current.status==="draft") return reply(409);
      const limit = latestCutoff(current.kind,data.start,data.end || null);
      if (Date.parse(current.cutoff)>Date.parse(parseBangkok(limit)!)) return reply(409);
    }
    const rpc = editing || op==="cancel" ? "club_activity_manage_v11" : "club_activity_manage";
    const result = await getSupabaseAdmin()?.rpc(rpc,{
      p_id:id,p_version:Number(version),p_operation:op,...values,
    });
    if (result?.error?.code==="23514") return reply(op==="amend" ? 409 : 400);
    if (!result || result.error) return reply(503);
    if (result.data!==Number(version)+1) return reply(409);
    const events = await adminActivities();
    if (!events?.some(a=>a.id===id && a.version===result.data)) return reply(409);
    return reply(200,{events});
  } catch { return reply(503); }
}
