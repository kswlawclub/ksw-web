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
    if (target !== "viewer") {
      const member = await db.from("club_members").select("id").eq("id",target).eq("is_active",true).maybeSingle();
      if (!member.data || member.error) return finish(false);
    }
    const identity = await db.rpc("club_access_identity",{p_email:email});
    if (!identity.error) {
      let userId = identity.data;
      if (!userId) {
        // Explicit Admin provisioning only. No invitation or email is sent here.
        const created = await db.auth.admin.createUser({email, email_confirm:true});
        userId = !created.error && created.data.user?.id;
      }
      if (typeof userId === "string" && uuid.test(userId)) {
        const result = await db.from("club_access_grants").insert({user_id:userId,
          member_id:target === "viewer" ? null : target, email, login_enabled:true, finance_read:form.get("finance")==="on"});
        saved = !result.error;
      }
    }
  } catch { /* A partially provisioned Auth identity has no access without the binding. */ }
  finish(saved);
}

export async function changeAccess(form: FormData) {
  await requireAdminSession();
  if (!memberAccessEnabled()) return finish(false);
  const userId = String(form.get("user") ?? ""), mode = form.get("mode");
  if (!uuid.test(userId) || !["revoke","login","finance"].includes(String(mode))) return finish(false);
  let ok = false;
  try {
    const result = await getSupabaseAdmin()?.from("club_access_grants")
      .update({login_enabled:mode!=="revoke",finance_read:mode==="finance"}).eq("user_id",userId).select("user_id").single();
    ok = !result?.error && result?.data?.user_id === userId;
  } catch { /* Return a safe Admin error; never log private addresses. */ }
  finish(ok);
}
