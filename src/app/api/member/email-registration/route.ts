import { parseIntake } from "@/lib/email-intake";
import { intakeEnabled, intakeHost } from "@/lib/email-intake-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const limit = 1024;

async function boundedBody(request: Request) {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > limit)) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  let body = "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return body + decoder.decode();
    if ((size += value.byteLength) > limit) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
}

const reply = (status: number) => new Response(null, { status, headers: {
  "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow",
} });

export async function POST(request: Request) {
  if (!intakeEnabled()) return reply(410);
  const origin = intakeHost(request.headers.get("host"));
  const site = request.headers.get("sec-fetch-site");
  if (!origin || request.headers.get("origin") !== origin || (site && site !== "same-origin")
    || request.headers.get("x-ksw-intake") !== "1") return reply(403);
  if (new URL(request.url).search || request.headers.has("content-encoding") ||
      !/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(request.headers.get("content-type") ?? ""))
    return reply(400);
  const body = await boundedBody(request).catch(() => null);
  if (body === null) return reply(413);
  const args = parseIntake(body);
  if (!args) return reply(400);
  try {
    // The database checks the open revision again under the same lock as the insert.
    const result = await getSupabaseAdmin()?.rpc("club_intake_submit", args);
    if (!result || result.error) return reply(503);
    if (result.data === "closed") return reply(410);
    return reply(result.data === "received" ? 202 : 400);
  } catch { return reply(503); }
}
