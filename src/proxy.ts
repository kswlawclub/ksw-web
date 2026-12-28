import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_SESSION_COOKIE, isValidAdminSessionValue } from "@/lib/admin-auth";
import { canUseTacticalStudio, memberAccess, memberAccessEnabled, memberCookie, tacticalLoginPath } from "@/lib/member-access";
import { intakeApi, intakePath, intakeSharePath } from "@/lib/email-intake";
import { hubEnabled, hubSubject } from "@/lib/member-hub";
import { activitiesEnabled } from "@/lib/activity-server";
import { parseMemberTarget, hubUnavailable } from "@/lib/member-target";

function privateResponse(response: NextResponse) {
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

async function hubResponse(request: NextRequest, path: string) {
  const activity = /^\/(api\/)?member\/activities\/([^/]+)$/.exec(path);
  const id = activity?.[2];
  if (activity && activitiesEnabled() && parseMemberTarget({kind:"activity",id})) {
    if (activity[1]) return request.method === "POST" ? NextResponse.next()
      : new NextResponse(null, {status:405, headers:{Allow:"POST"}});
  } else if (path !== "/member/hub") return new NextResponse(null, { status: 404 });
  if (!["GET", "HEAD"].includes(request.method)) return new NextResponse(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  const redirect = (href: string) => NextResponse.redirect(new URL(href, request.url));
  if (!hubEnabled()) return redirect(hubUnavailable);
  const value = request.cookies.get(memberCookie)?.value;
  if (!await hubSubject(value)) {
    return redirect(await memberAccess(value) ? hubUnavailable : id ? "/member?step=activity&id=" + id : "/member?step=hub");
  }
  if (request.headers.get("purpose") === "prefetch" || request.headers.get("sec-purpose")?.includes("prefetch")) {
    return new NextResponse(null, { status: 204 });
  }
  return NextResponse.next();
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const path = pathname.replace(/\/$/, "");
  if (pathname === "/api/member/first-access") {
    return privateResponse(request.method === "POST" ? NextResponse.next()
      : new NextResponse(null, { status: 405, headers: { Allow: "POST" } }));
  }
  if (path === intakePath || path === intakeSharePath || path === intakeApi) {
    const allowed = path === intakeApi ? ["POST"] : ["GET", "HEAD"];
    return privateResponse(allowed.includes(request.method) ? NextResponse.next()
      : new NextResponse(null, { status: 405, headers: { Allow: allowed.join(", ") } }));
  }
  if (path.startsWith("/member/") || path === "/api/member" || path.startsWith("/api/member/")) {
    return privateResponse(await hubResponse(request, path));
  }
  if (path === "/member" && request.nextUrl.searchParams.getAll("step").includes("hub") &&
      request.nextUrl.search !== "?step=hub") {
    return privateResponse(NextResponse.redirect(new URL(hubUnavailable, request.url), 303));
  }
  if (path === "/member" && request.nextUrl.searchParams.getAll("step").includes("activity")) {
    const id = request.nextUrl.searchParams.get("id");
    if (!activitiesEnabled() || !parseMemberTarget({kind:"activity",id}) ||
        request.nextUrl.search !== "?step=activity&id=" + id) {
      return privateResponse(NextResponse.redirect(new URL(hubUnavailable, request.url), 303));
    }
  }
  const session = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const authenticated = await isValidAdminSessionValue(session);

  if (path === "/admin/activities" || path === "/admin/activities/command") {
    if (!activitiesEnabled()) return privateResponse(new NextResponse(null,{status:404}));
    return privateResponse(authenticated ? NextResponse.next() :
      request.method === "GET" ? NextResponse.redirect(new URL("/admin/login",request.url)) : new NextResponse(null,{status:403}));
  }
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
    return privateResponse(response);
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
  matcher: ["/admin", "/admin/:path*", "/club-finance", "/email", "/member/:path*", "/api/member/:path*", "/lineup-builder"],
};
