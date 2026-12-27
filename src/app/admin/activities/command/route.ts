import { getAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { adminActivities, privateText } from "@/lib/activity-server";
import { activityOrigin, exactKeys, fields, reply } from "@/lib/activity-http";
import { parseMemberTarget } from "@/lib/member-target";
import { lineSummary, parseBangkok } from "@/lib/activities";

function draft(data: Record<string,string>) {
  const {title,venue,note,kind,year} = data;
  const start = parseBangkok(data.start), cutoff = parseBangkok(data.cutoff);
  if (!start || !cutoff || cutoff>start || !title.trim() || !venue.trim() ||
    title.length>100 || venue.length>120 || note.length>360 || /[\r\n]/.test(title+venue) ||
    privateText.test(title) || !["ordinary","formal"].includes(kind) ||
    (kind==="formal" ? !/^2[56]\d\d$/.test(year) : year!=="")) return null;
  return { p_title:title.trim(), p_venue:venue.trim(), p_note:note.trim(), p_kind:kind,
    p_reference_be:year ? Number(year) : null, p_starts_at:start, p_cutoff:cutoff };
}

export async function POST(request: Request) {
  if (!activityOrigin(request) || !await getAdminSession()) return reply(403);
  const data = await fields(request).catch(()=>null);
  if (!data || !parseMemberTarget({kind:"activity",id:data.id})) return reply(400);
  const {op,id,version} = data;
  try {
    if (op==="summary" && exactKeys(data,["op","id"])) {
      const event = (await adminActivities())?.find(a=>a.id===id);
      if (!event || event.status==="draft") return reply(409);
      return reply(200,{summary:lineSummary(event)});
    }
    const editing = op==="create" || op==="edit";
    const keys = ["op","id","version"];
    if (editing) keys.push("title","venue","kind","year","start","cutoff","note");
    if (!exactKeys(data,keys) || !/^(0|[1-9]\d{0,8})$/.test(version)
      || (!editing && op!=="publish" && op!=="close")) return reply(400);
    const details = editing ? draft(data) : {};
    if (!details) return reply(400);
    const result = await getSupabaseAdmin()?.rpc("club_activity_manage",{
      p_id:id,p_version:Number(version),p_operation:op,...details,
    });
    if (!result || result.error) return reply(503);
    if (result.data!==Number(version)+1) return reply(409);
    const events = await adminActivities();
    if (!events?.some(a=>a.id===id && a.version===result.data)) return reply(409);
    return reply(200,{events});
  } catch { return reply(503); }
}
