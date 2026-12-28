import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { memberAccessEnabled, memberCookie, memberSessionDigest } from "@/lib/member-access";
import { hubEnabled } from "@/lib/member-hub";
import { activitiesEnabled } from "@/lib/activity-server";
import { parseMemberTarget } from "@/lib/member-target";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

type Page = "account" | "hub" | { activity: string };
const maxAge = 300_000;

function permitted(context: string) {
  if (context === "account") return memberAccessEnabled();
  if (context === "hub") return hubEnabled();
  return activitiesEnabled() && !!parseMemberTarget({ kind: "activity", id: context });
}

function speculative(h: Headers) {
  return h.has("next-router-prefetch") || h.has("next-router-segment-prefetch") ||
    ["purpose","sec-purpose","x-purpose","x-moz"].some(k => /prefetch|prerender|preview/i.test(h.get(k) ?? "")) ||
    /bot\b|crawler|spider|preview|facebookexternalhit|line-poker|whatsapp|slurp|unfurl/i.test(h.get("user-agent") ?? "");
}

// The browser has no signing material and chooses neither the binding nor the page.
function signature(digest: string, payload: string) {
  const secret = process.env.KSW_ADMIN_SESSION_SECRET;
  return secret && createHmac("sha256", secret)
    .update("ksw/first-access/v1:" + digest + ":" + payload).digest("hex");
}

async function currentDigest() {
  return memberSessionDigest((await cookies()).get(memberCookie)?.value);
}

// Called only by the three authorized success branches. No write on render.
export async function firstAccessProof(page: Page) {
  try {
    const context = typeof page === "string" ? page : page.activity;
    if (!permitted(context) || speculative(await headers())) return null;
    const digest = await currentDigest();
    if (!digest) return null;
    // This optional lookup must not hold the member page open through a stalled RPC.
    const result = await getSupabaseAdmin()?.rpc("club_first_access_pending", { p_digest: digest })
      .abortSignal(AbortSignal.timeout(2000));
    if (!result || result.error || result.data !== true) return null;
    const payload = context + "." + Date.now();
    const mac = signature(digest, payload);
    return mac ? payload + "." + mac : null;
  } catch {
    return null;
  }
}

function sameOrigin(h: Headers) {
  const host = h.get("host");
  const local = /^127\.0\.0\.1:\d+$/.test(host ?? "") &&
    /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  return (local || host === "kswlawyersclub.com" || host === "ksw-web-rho.vercel.app") &&
    h.get("origin") === (local ? "http://" : "https://") + host &&
    (!h.has("sec-fetch-site") || h.get("sec-fetch-site") === "same-origin") &&
    (!h.has("sec-fetch-dest") || h.get("sec-fetch-dest") === "empty");
}

export async function acknowledgeFirstAccess(request: Request) {
  const h = request.headers;
  if (request.method !== "POST" || new URL(request.url).search ||
      !sameOrigin(h) || speculative(h)) return 403;
  const proof = h.get("x-ksw-first-access") ?? "";
  const parts = /^(account|hub|[a-f0-9-]{36})\.(\d{13})\.([a-f0-9]{64})$/.exec(proof);
  if (!parts) return 403;
  const [,context,issued,mac] = parts;
  const age = Date.now() - Number(issued);
  if (!permitted(context) || age < 0 || age > maxAge) return 403;

  try {
    if (request.body && !(await request.body.getReader().read()).done) return 403;
    const digest = await currentDigest();
    const expected = digest && signature(digest, context + "." + issued);
    if (!expected || !timingSafeEqual(Buffer.from(expected), Buffer.from(mac))) return 403;
    const db = getSupabaseAdmin();
    const signal = AbortSignal.timeout(5000);
    const pending = await db?.rpc("club_first_access_pending", { p_digest: digest }).abortSignal(signal);
    if (!db || !pending || pending.error) return 503;
    if (pending.data !== true) return 403;
    const result = await db.rpc("club_first_access_ack", {
      p_digest: digest, p_activity: context === "hub" || context === "account" ? null : context,
    }).abortSignal(signal);
    return result.error ? 503 : result.data === true ? 204 : 409;
  } catch {
    return 503;
  }
}
