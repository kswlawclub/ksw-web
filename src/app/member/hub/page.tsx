import { firstAccessProof } from "@/lib/member-first-access";
import { FirstAccess } from "../first-access";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, ChevronRight, Landmark, LayoutDashboard, UserRound, ChevronDown } from "lucide-react";
import { getAdminSession } from "@/lib/admin-server-auth";
import { currentMemberAccess, canUseTacticalStudio, memberCookie } from "@/lib/member-access";
import { activitiesEnabled, upcomingActivities } from "@/lib/activity-server";
import { activityIndex } from "@/lib/activity-index";
import { activityCard, ActivityCardContent } from "@/components/activity-card";
import { currentHubName } from "@/lib/member-hub";
import { hubUnavailable } from "@/lib/member-target";
import { cookies, headers } from "next/headers";
import { HubRefresh } from "./hub-refresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "ศูนย์สมาชิก | KSW L.C.", robots: { index: false, follow: false } };

export default async function HubPage() {
  // Next strips Flight headers in Proxy. Suppress speculative profile reads here.
  if ((await headers()).has("next-router-prefetch")) return null;
  const name = await currentHubName();
  if (!name) redirect(hubUnavailable);
  const admin = await getAdminSession();
  const value = (await cookies()).get(memberCookie)?.value;
  const [access, tactical] = await Promise.all([currentMemberAccess(), canUseTacticalStudio(admin, value)]);
  if (!access) redirect(hubUnavailable);

  const activities = activitiesEnabled() ? await upcomingActivities() : undefined;
  const cards = activities && activityIndex(activities).upcoming.map(event =>
    <Link key={event.id} prefetch={false} href={"/member/activities/" + event.id} className={activityCard}>
      <ActivityCardContent event={event}/>
    </Link>);
  const tools = [
    { href: "/member", label: "บัญชีของฉัน", Icon: UserRound },
    ...(tactical ? [{ href: "/lineup-builder", label: "วางแผนการเล่น", Icon: LayoutDashboard }] : []),
    ...(admin || access.finance ? [{ href: "/club-finance", label: "การเงินชมรม", Icon: Landmark }] : []),
  ];

  return <main lang="th" className="ksw-navigation-type w-full flex-1 bg-[#f5f7f9] text-[#102c46]">
    <HubRefresh />
    <FirstAccess proof={await firstAccessProof("hub")} />
    <header className="border-b-2 border-[#c8a150] bg-[#102c46] text-white">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-7 sm:px-8 sm:py-10">
        <div className="min-w-0">
          <h1 className="mb-2 flex items-center gap-2 text-sm text-[#f4d58a]">
            <span aria-hidden className="h-0.5 w-6 bg-current" />ศูนย์สมาชิก
          </h1>
          <p className="text-2xl font-bold leading-snug [overflow-wrap:anywhere] sm:text-3xl">สวัสดี <bdi>{name}</bdi></p>
        </div>
        <Image unoptimized src="/team-logos/ksw-lc.webp" width={80} height={80} alt="" className="size-16 shrink-0 object-contain sm:size-20" />
      </div>
    </header>
    <div className="mx-auto max-w-4xl px-5 py-6 sm:px-8 sm:py-9">
      <section aria-labelledby="activities">
        <h2 id="activities" className="mb-3 flex items-center gap-2 text-lg font-bold">
          <CalendarDays size={20} aria-hidden/>กิจกรรมชมรม
        </h2>
        {!cards?.length ? <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
          {activities === undefined ? "ยังไม่เปิดรับสมัครกิจกรรม" : activities ? "ยังไม่มีกิจกรรมที่กำลังจะมาถึง" : "ยังโหลดกิจกรรมไม่ได้"}
        </p> : <>
          <div className="grid gap-3">{cards.slice(0, 3)}</div>
          {cards.length > 3 && <details className="group mt-2">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1.5 text-sm font-semibold text-[#245677] hover:underline [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">ดูกิจกรรมทั้งหมด ({cards.length})</span>
              <span className="hidden group-open:inline">แสดงน้อยลง</span>
              <ChevronDown size={17} aria-hidden className="group-open:rotate-180"/>
            </summary>
            <div className="mt-1 grid gap-3">{cards.slice(3)}</div>
          </details>}
        </>}
      </section>
      <nav aria-labelledby="tools" className="mt-7 sm:mt-10">
        <h2 id="tools" className="mb-2 text-lg font-bold">ทางลัดของฉัน</h2>
        <ul className="divide-y divide-[#d5dfe8] border-y border-[#d5dfe8]">
          {tools.map(({ href, label, Icon }) => <li key={href}>
            <Link href={href} prefetch={false} className="flex min-h-14 items-center gap-3 px-1 py-3 hover:bg-white focus-visible:outline-2 focus-visible:outline-[#926a21]">
              <Icon size={20} aria-hidden className="text-[#345c7b]" />{label}
              <ChevronRight size={18} aria-hidden className="ml-auto text-[#49657a]" />
            </Link>
          </li>)}
        </ul>
      </nav>
    </div>
  </main>;
}
