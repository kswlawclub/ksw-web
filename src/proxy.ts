import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_SESSION_COOKIE, isValidAdminSessionValue } from "@/lib/admin-auth";
import { canUseTacticalStudio, memberAccess, memberAccessEnabled, memberCookie, tacticalLoginPath } from "@/lib/member-access";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const authenticated = await isValidAdminSessionValue(session);

  if (["/lineup-builder","/club-finance","/member","/admin/members/access"].includes(pathname.replace(/\/$/,""))) {
    let response = NextResponse.next();
    if (pathname.startsWith("/lineup-builder") &&
        !await canUseTacticalStudio(authenticated, request.cookies.get(memberCookie)?.value)) {
      response = NextResponse.redirect(new URL(tacticalLoginPath(), request.url));
    }
    if (pathname.startsWith("/club-finance") && !authenticated &&
        !(await memberAccess(request.cookies.get(memberCookie)?.value))?.finance) {
      response = NextResponse.redirect(new URL(memberAccessEnabled() ? "/member" : "/admin/login", request.url));
    }
    if (pathname.startsWith("/admin/") && !authenticated) response = NextResponse.redirect(new URL("/admin/login", request.url));
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  if (pathname === "/admin/login") {
    if (authenticated) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }

    return NextResponse.next();
  }

  if (!authenticated) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/club-finance", "/member", "/lineup-builder"],
};
