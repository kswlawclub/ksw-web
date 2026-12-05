"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { memberAccessEnabled } from "@/lib/member-access";

const path = "/admin/members/access";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
function finish(ok: boolean) {
  revalidatePath(path);
  redirect(path + (ok ? "?status=saved" : "?status=failed"));
}

type Reservation = { id: string; revision: string; email: string };

async function bind(db: NonNullable<ReturnType<typeof getSupabaseAdmin>>, row: Reservation, login: boolean, finance: boolean) {
  const identity = await db.rpc("club_access_identity",{p_email:row.email});
  if (identity.error) return false;
  let userId = identity.data;
  if (!userId) {
    // The unique email/member reservation already exists. No invitation is sent.
    const created = await db.auth.admin.createUser({email:row.email, email_confirm:true});
    userId = !created.error && created.data.user?.id;
  }
  if (typeof userId !== "string" || !uuid.test(userId)) return false;
  const result = await db.from("club_access_grants").update({user_id:userId,login_enabled:login,finance_read:finance})
    .eq("id",row.id).eq("revision",row.revision).is("user_id",null).select("id").single();
  return !result.error && result.data?.id === row.id;
}

export async function provisionAccess(form: FormData) {
  await requireAdminSession();
  if (!memberAccessEnabled()) return finish(false);
  const db = getSupabaseAdmin();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const target = String(form.get("target") ?? "");
  if (!db || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !(target === "viewer" || uuid.test(target))) return finish(false);
  let saved = false;
  try {
    const reserved = await db.from("club_access_grants").insert({member_id:target==="viewer"?null:target,email})
      .select("id,revision,email").single();
    if (!reserved.error && reserved.data) saved = await bind(db,reserved.data,true,form.get("finance")==="on");
  } catch { /* A partially provisioned Auth identity has no access without the binding. */ }
  finish(saved);
}

export async function recoverAccess(form: FormData) {
  await requireAdminSession();
  const id=String(form.get("id")??""), revision=String(form.get("revision")??"");
  if (!memberAccessEnabled() || !uuid.test(id) || !uuid.test(revision) || form.get("verified")!=="on") return finish(false);
  const db=getSupabaseAdmin();
  let ok=false;
  try {
    const reserved=await db?.rpc("club_access_admin_list").eq("id",id).eq("revision",revision).eq("status","unbound").maybeSingle();
    const row=reserved?.data as Reservation | null;
    if (db && !reserved?.error && row?.email===String(form.get("email")??"").trim().toLowerCase()) {
      ok=await bind(db,row,false,false);
    }
  } catch { /* Leave the existing reservation disabled for reconciliation. */ }
  finish(ok);
}

export async function changeAccess(form: FormData) {
  await requireAdminSession();
  if (!memberAccessEnabled()) return finish(false);
  const id = String(form.get("id") ?? ""), revision = String(form.get("revision") ?? ""), mode = form.get("mode");
  if (!uuid.test(id) || !uuid.test(revision) || !["revoke","login","finance"].includes(String(mode))) return finish(false);
  let ok = false;
  try {
    const result = await getSupabaseAdmin()?.from("club_access_grants")
      .update({login_enabled:mode!=="revoke",finance_read:mode==="finance"}).eq("id",id).eq("revision",revision)
      .not("user_id","is",null).select("id").single();
    ok = !result?.error && result?.data?.id === id;
  } catch { /* Return a safe Admin error; never log private addresses. */ }
  finish(ok);
}
