"use server";

import {requireAdminSession} from "@/lib/admin-server-auth";
import {getSupabaseAdmin} from "@/lib/supabase-admin";
import {memberAccessEnabled} from "@/lib/member-access";
import {isMemberId} from "@/lib/club-members";

export type PrivateMemberDetail = {
  fields: {contact_email:string|null;jersey_name:string|null}|null;
  login: {status:"linked";email:string}|{status:"unavailable"|"notLinked"};
};

export async function readMemberDetail(id:string):Promise<PrivateMemberDetail> {
  await requireAdminSession();
  const unavailable = {fields:null,login:{status:"unavailable"}} as const;
  if (!isMemberId(id)) return unavailable;
  const db = getSupabaseAdmin();
  if (!db) return unavailable;
  const [profile,registry] = await Promise.allSettled([
    db.from("club_members").select("contact_email,jersey_name").eq("id",id).maybeSingle(),
    // This Admin RPC excludes retired enrollments. Never infer ownership from an address or name.
    memberAccessEnabled() ? db.rpc("club_access_admin_list").select("member_id,email,status").eq("member_id",id).limit(2) : Promise.resolve({data:null,error:null}),
  ]);
  if (profile.status !== "fulfilled" || profile.value.error || !profile.value.data) return unavailable;
  const {contact_email,jersey_name} = profile.value.data;
  const rows = registry.status==="fulfilled" && !registry.value.error ? registry.value.data : null;
  const row = Array.isArray(rows) && rows.length===1 && rows[0]?.member_id===id ? rows[0] : null;
  return {
    fields:{contact_email,jersey_name},
    login:(Array.isArray(rows) && rows.length===0) || row?.status==="unbound" ? {status:"notLinked"}
      : row?.status==="eligible" && typeof row.email==="string" && row.email
        ? {status:"linked",email:row.email} : {status:"unavailable"},
  };
}
