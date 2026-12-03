import { getAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isMemberId as isUuid } from "@/lib/club-members";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: {params: Promise<{id: string; revision: string}>}) {
  const headers = {"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
  if (!(await getAdminSession())) return new Response(null,{status:403,headers});
  const {id,revision} = await context.params;
  if (!isUuid(id) || !/^[1-9]\d{0,8}$/.test(revision)) return new Response(null,{status:404,headers});
  const result = await getSupabaseAdmin()?.from("club_cashbook").select("evidence_webp")
    .eq("entry_id",id).eq("revision",Number(revision)).maybeSingle();
  if (!result || result.error) return new Response(null,{status:503,headers});
  if (!result.data?.evidence_webp) return new Response(null,{status:404,headers});
  return new Response(new Uint8Array(Buffer.from(result.data.evidence_webp.slice(2),"hex")),
    {headers:{...headers,"Content-Type":"image/webp","Content-Disposition":"inline; filename=evidence.webp"}});
}
