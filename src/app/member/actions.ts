"use server";
import { redirect } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { currentMemberAccess, endMemberSession, issueMemberSession, memberAccessEnabled } from "@/lib/member-access";

export async function memberSignIn(form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const send = form.get("operation") === "send";
  let signedIn = false;
  try {
    if (memberAccessEnabled() && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      const budget = await getSupabaseAdmin()?.rpc("club_access_attempt", {p_email: email, p_operation: send ? "send" : "verify"});
      if (budget?.data === true && !budget.error) {
        const auth = getSupabase()?.auth;
        if (send) await auth?.signInWithOtp({email, options:{shouldCreateUser:false}});
        else {
          const token = String(form.get("code") ?? "").trim();
          if (/^\d{6,10}$/.test(token)) {
            const result = await auth?.verifyOtp({email, token, type:"email"});
            const session = result?.data.session, user = result?.data.user;
            if (!result?.error && session?.expires_at && user?.email_confirmed_at && user.email?.toLowerCase() === email) {
              signedIn = await issueMemberSession(user.id,email,session.access_token,session.expires_at);
            }
          }
        }
      }
    }
  } catch { /* Identical response for unknown, disabled, throttled or invalid credentials. */ }
  if (signedIn) redirect((await currentMemberAccess())?.finance ? "/club-finance" : "/member");
  redirect(send ? "/member?step=code" : "/member?step=retry");
}

export async function memberLogout() {
  const ok = await endMemberSession().catch(() => false);
  redirect(ok ? "/member" : "/member?step=logout-error");
}
