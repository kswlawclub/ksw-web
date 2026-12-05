"use server";
import { redirect } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { currentMemberAccess, endMemberSession, issueMemberSession, memberAccessEnabled } from "@/lib/member-access";
import { clearMemberOtpFlow, readMemberOtpFlow, startMemberOtpFlow } from "@/lib/member-otp-flow";

async function attemptAllowed(email: string, operation: "send" | "verify") {
  if (!memberAccessEnabled()) return false;
  const result = await getSupabaseAdmin()?.rpc("club_access_attempt", { p_email: email, p_operation: operation });
  return result?.data === true && !result.error;
}

async function sendCode(email: string) {
  try {
    if (await attemptAllowed(email, "send")) {
      await getSupabase()?.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    }
  } catch { /* Keep send feedback independent of eligibility and provider errors. */ }
}

async function verifyCode(email: string, code: FormDataEntryValue | null) {
  try {
    if (!await attemptAllowed(email, "verify")) return false;
    const token = typeof code === "string" ? code.trim() : "";
    if (!/^\d{6}$/.test(token)) return false;
    const result = await getSupabase()?.auth.verifyOtp({ email, token, type: "email" });
    const session = result?.data.session, user = result?.data.user;
    if (result?.error || !session?.expires_at || !user?.email_confirmed_at || user.email?.toLowerCase() !== email) return false;
    return await issueMemberSession(user.id, email, session.access_token, session.expires_at);
  } catch { return false; }
}

export async function memberSignIn(form: FormData) {
  const operation = form.get("operation");
  if (operation === "send") {
    // An old first-step tab must not replace another tab's live address.
    if (await readMemberOtpFlow()) redirect("/member?step=code");
    const flow = await startMemberOtpFlow(form.get("email"));
    if (!flow) redirect("/member?step=expired");
    await sendCode(flow.email);
    redirect("/member?step=code");
  }

  if (operation !== "verify") redirect("/member?step=expired");
  const flow = await readMemberOtpFlow();
  if (!flow || flow.id !== form.get("flow")) redirect("/member?step=expired");

  const intent = form.get("intent");
  if (intent === "change") {
    await clearMemberOtpFlow();
    redirect("/member");
  }
  if (intent === "resend") {
    const renewed = await startMemberOtpFlow(flow.email);
    if (!renewed) redirect("/member?step=expired");
    await sendCode(renewed.email);
    redirect("/member?step=code");
  }
  if (intent !== null && intent !== "verify") redirect("/member?step=expired");
  if (!await verifyCode(flow.email, form.get("code"))) redirect("/member?step=retry");
  await clearMemberOtpFlow();
  redirect((await currentMemberAccess())?.finance ? "/club-finance" : "/member");
}

export async function memberLogout() {
  const ok = await endMemberSession().catch(() => false);
  await clearMemberOtpFlow();
  redirect(ok ? "/member" : "/member?step=logout-error");
}
