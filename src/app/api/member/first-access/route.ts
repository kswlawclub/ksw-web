import { acknowledgeFirstAccess } from "@/lib/member-first-access";

export async function POST(request: Request) {
  return new Response(null, { status: await acknowledgeFirstAccess(request),
    headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
}
