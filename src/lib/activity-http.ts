import "server-only";
import { activitiesEnabled } from "@/lib/activity-server";

export function reply(status: number, data: unknown = null) {
  return Response.json(data,{status, headers:{
    "Cache-Control":"private, no-store", "X-Robots-Tag":"noindex, nofollow",
  }});
}

export function activityOrigin(request: Request) {
  const host = request.headers.get("host");
  const site = request.headers.get("sec-fetch-site");
  const local = host && /^127\.0\.0\.1:\d+$/.test(host) &&
    /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  const origin = local ? "http://" + host : "https://" + host;
  return activitiesEnabled() && (local || host === "kswlawyersclub.com" || host === "ksw-web-rho.vercel.app")
    && request.headers.get("origin") === origin && (!site || site === "same-origin")
    && request.headers.get("x-ksw-activity") === "1" && !new URL(request.url).search;
}

export async function fields(request: Request) {
  if (!request.body || !/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(request.headers.get("content-type") ?? "")
    || request.headers.has("content-encoding")) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8",{fatal:true});
  let size=0, body="";
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    if ((size+=chunk.value.byteLength)>8192) { await reader.cancel(); return null; }
    body+=decoder.decode(chunk.value,{stream:true});
  }
  const params = new URLSearchParams(body+decoder.decode());
  if (new Set(params.keys()).size !== params.size) return null;
  return Object.fromEntries(params);
}

export function exactKeys(data: Record<string,string>, keys: string[]) {
  return Object.keys(data).length===keys.length && keys.every(k=>Object.hasOwn(data,k));
}
