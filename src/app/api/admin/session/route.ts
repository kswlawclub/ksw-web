import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-server-auth";
import { hubSubject } from "@/lib/member-hub";
import { cookies } from "next/headers";
import { memberAccess, memberAccessEnabled, memberCookie, canUseTacticalStudio } from "@/lib/member-access";

export const dynamic = "force-dynamic";

export async function GET() {
  const authenticated = await getAdminSession();
  const value = (await cookies()).get(memberCookie)?.value;
  const member = await memberAccess(value);
  const [tactical, hub] = await Promise.all([
    authenticated || (!!member && canUseTacticalStudio(false, value)),
    !!member && hubSubject(value),
  ]);

  return NextResponse.json(
    { authenticated, member: !!member, finance: authenticated || member?.finance === true, tactical, ...(hub ? { hub: true } : {}), memberAccessEnabled:memberAccessEnabled() },
    {
      headers: {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  );
}
