import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-server-auth";
import { cookies } from "next/headers";
import { memberAccess, memberAccessEnabled, memberCookie, canUseTacticalStudio } from "@/lib/member-access";

export const dynamic = "force-dynamic";

export async function GET() {
  const authenticated = await getAdminSession();
  const value = (await cookies()).get(memberCookie)?.value;
  const member = await memberAccess(value);
  const tactical = authenticated || (!!member && await canUseTacticalStudio(false, value));

  return NextResponse.json(
    { authenticated, member: !!member, finance: authenticated || member?.finance === true, tactical, memberAccessEnabled:memberAccessEnabled() },
    {
      headers: {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  );
}
