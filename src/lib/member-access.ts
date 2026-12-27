import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const memberCookie = "ksw-member-session";
export const memberAccessEnabled = () => process.env.KSW_MEMBER_ACCESS_ENABLED === "true";
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export function memberSessionDigest(value: string | undefined) {
  return memberAccessEnabled() && value && /^[0-9a-f]{64}$/.test(value) ? digest(value) : null;
}
const options = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" } as const;

export async function memberAccess(value: string | undefined) {
  const hash = memberSessionDigest(value);
  if (!hash) return null;
  try {
    const result = await getSupabaseAdmin()?.rpc("club_access_current", { p_digest: hash }).maybeSingle();
    const row = result?.data as { finance_read?: unknown } | null;
    return !result?.error && typeof row?.finance_read === "boolean" ? { finance: row.finance_read } : null;
  } catch { return null; }
}

export async function currentMemberAccess() {
  return memberAccess((await cookies()).get(memberCookie)?.value);
}

export async function canUseTacticalStudio(admin: boolean, value: string | undefined) {
  if (admin) return true;
  const hash = memberSessionDigest(value);
  if (!hash) return false;
  try {
    const result = await getSupabaseAdmin()?.rpc("club_access_tactical", { p_digest: hash });
    return !result?.error && result?.data === true;
  } catch { return false; }
}

export function tacticalLoginPath() {
  return memberAccessEnabled() ? "/member?step=tactical" : "/admin/login";
}

// Only invoked with the Auth provider response to a successful server-side verifyOtp.
// No provider token (including the refresh token) is sent to the browser.
export async function issueMemberSession(user: string, email: string, token: string, expiry: number) {
  const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
  if (claims.sub !== user || typeof claims.session_id !== "string" ||
      !Number.isSafeInteger(claims.exp) || !Number.isFinite(expiry) ||
      Math.min(claims.exp, expiry) <= Date.now() / 1000) return false;
  const value = randomBytes(32).toString("hex");
  const result = await getSupabaseAdmin()?.rpc("club_access_start_persistent", { p_user: user, p_email: email,
    p_session: claims.session_id, p_digest: digest(value) });
  if (result?.error || typeof result?.data !== "string") return false;
  // Use the database's exact absolute deadline; reading the cookie never renews it.
  const expires = new Date(result.data);
  if (!(expires.getTime() > Date.now())) return false;
  (await cookies()).set(memberCookie, value, { ...options, expires });
  return true;
}

export async function endMemberSession() {
  const jar = await cookies();
  const value = jar.get(memberCookie)?.value;
  if (value && /^[0-9a-f]{64}$/.test(value)) {
    const result = await getSupabaseAdmin()?.rpc("club_access_end", { p_digest: digest(value) });
    if (!result || result.error) return false;
  }
  jar.set(memberCookie, "", { ...options, maxAge: 0 });
  return true;
}
