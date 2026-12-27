"use server";
import { currentHubSubject, hubEnabled } from "@/lib/member-hub";
import { activitiesEnabled, activityDigest, memberActivity } from "@/lib/activity-server";
import { memberTargetPath, hubUnavailable, parseMemberTarget, type MemberTarget } from "@/lib/member-target";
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

async function requestCode(form: FormData, target?: MemberTarget) {
  // Old first-step tabs cannot replace the current identity or return target.
  if (await readMemberOtpFlow()) redirect("/member?step=code");
  if (target && !hubEnabled()) redirect(hubUnavailable);
  const flow = await startMemberOtpFlow(form.get("email"), target);
  if (!flow) redirect("/member?step=expired");
  await sendCode(flow.email);
  redirect("/member?step=code");
}

export async function requestActivityCode(id: string, form: FormData) {
  const target = parseMemberTarget({kind:"activity",id});
  if (!activitiesEnabled() || !target || form.get("operation") !== "send") redirect(hubUnavailable);
  if (await currentMemberAccess()) redirect("/member");
  return requestCode(form,target);
}

export async function requestHubCode(form: FormData) {
  if (await currentMemberAccess()) redirect("/member");
  if (form.get("operation") !== "send") redirect("/member?step=expired");
  return requestCode(form, { kind:"hub" });
}

export async function memberSignIn(form: FormData) {
  if (await currentMemberAccess()) redirect("/member");
  const operation = form.get("operation");
  if (operation === "send") return requestCode(form);
  if (operation !== "verify") redirect("/member?step=expired");
  const flow = await readMemberOtpFlow();
  if (!flow || flow.id !== form.get("flow")) redirect("/member?step=expired");

  const intent = form.get("intent");
  if (intent === "change") {
    await clearMemberOtpFlow();
    redirect("/member");
  }
  if (intent === "resend") {
    const renewed = await startMemberOtpFlow(flow.email, flow.target);
    if (!renewed) redirect("/member?step=expired");
    await sendCode(renewed.email);
    redirect("/member?step=code");
  }
  if (intent !== null && intent !== "verify") redirect("/member?step=expired");
  if (!await verifyCode(flow.email, form.get("code"))) redirect("/member?step=retry");
  await clearMemberOtpFlow();
  if (flow.target) {
    if (flow.target.kind === "activity") {
      const digest = await activityDigest();
      const event = digest && await memberActivity(flow.target.id,digest);
      const path = memberTargetPath(flow.target, t => !!event && t.kind==="activity" && event.id===t.id);
      redirect(path ?? hubUnavailable);
    }
    const path = memberTargetPath(flow.target);
    redirect(path && await currentHubSubject() ? path : hubUnavailable);
  }
  redirect((await currentMemberAccess())?.finance ? "/club-finance" : "/member");
}

export async function memberLogout() {
  const ok = await endMemberSession().catch(() => false);
  await clearMemberOtpFlow();
  redirect(ok ? "/member" : "/member?step=logout-error");
}
