import Link from "next/link";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { adminModules } from "@/components/admin-modules";
import { AdminPageHeading } from "@/components/admin-page-heading";
import { getCopy } from "@/i18n/admin-server";
import { loadAdminClubOverview, type ClubOverview } from "@/lib/admin-club-overview";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
type Copy = Awaited<ReturnType<typeof getCopy>>;
type Value = { value: string; caption?: string } | { state: string };

function stamp(date: string, tr: Copy, monthOnly = false) {
  return new Intl.DateTimeFormat(tr.locale, {
    timeZone: "UTC", month: monthOnly ? "long" : "short", year: "numeric", ...(!monthOnly && { day: "numeric" }),
  }).format(new Date(date + "T00:00:00Z"));
}

async function MetricValue({ result }: { result: Promise<Value> }) {
  const v = await result;
  return "state" in v ? <p className="ov-state">{v.state}</p> : <>
    <strong className="ov-value">{v.value}</strong>{v.caption && <small>{v.caption}</small>}
  </>;
}

function Metric({ module, title, context, result, loading }: {
  module: string; title: string; context: string; result: Promise<Value>; loading: string;
}) {
  const { icon: Icon, color } = adminModules.find(m => m.href === "/admin/" + module)!;
  return <article data-metric={module} className="ov-metric" style={{ "--accent": color } as CSSProperties}>
    <h2><Icon size={18} aria-hidden/>{title}</h2>
    <Suspense fallback={<p className="ov-state">{loading}</p>}><MetricValue result={result}/></Suspense>
    <p className="ov-note">{context}</p>
  </article>;
}

async function Competitions({ source, tr }: { source: ClubOverview["competitions"]; tr: Copy }) {
  const rows = await source;
  if (!rows?.length) return <p className="ov-message">{tr(rows ? "ov.emptyEvents" : "ov.unavailable")}</p>;
  return <ul className="ov-events">{rows.map(c => <li key={c.id}>
    <Link prefetch={false} href={`/admin/competitions/${c.id}`}><span>{c.name}</span><ArrowUpRight size={16} aria-hidden/></Link>
    <div className="ov-event-meta"><span className="mc-state"><span data-season={c.season_status}>
      {tr(c.season_status === "active" ? "ov.active" : "ov.upcoming")}</span></span>
      <span>{c.start_date ? stamp(c.start_date,tr) + (c.end_date && c.end_date !== c.start_date ? " – " + stamp(c.end_date,tr) : "") :
        c.end_date ? tr("ov.ends", { date: stamp(c.end_date,tr) }) : tr("ov.noDate")}</span></div>
  </li>)}</ul>;
}

async function Activity({ source, tr }: { source: ClubOverview["activity"]; tr: Copy }) {
  const totals = await source;
  if (!totals) return <p className="ov-message">{tr("ov.unavailable")}</p>;
  const fmt = new Intl.NumberFormat(tr.locale);
  return <dl className="ov-activity">{[
    [tr("ov.pageViews"), totals.pageViews], [tr("ov.competitionViews"), totals.competitionViews],
    [tr("ov.sponsorClicks"), totals.sponsorClicks],
  ].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{fmt.format(Number(value))}</dd></div>)}</dl>;
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <section className="ov-section"><header><h2>{title}</h2>{note && <small>{note}</small>}</header>{children}</section>;
}

export default async function AdminDashboardPage() {
  const [s,tr] = await Promise.all([loadAdminClubOverview(), getCopy()]);
  const num = new Intl.NumberFormat(tr.locale);
  const loading = tr("ov.loading"), unavailable = { state: tr("ov.unavailable") };
  const wait = <p className="ov-message">{loading}</p>;
  return <main className="mc-page ov-page"><AdminPageHeading title={tr("ov.title")}>
    <time dateTime={s.today}><CalendarDays size={16} aria-hidden/>{stamp(s.today,tr)}</time>
  </AdminPageHeading>
    <div className="ov-metrics">
      <Metric module="members" title={tr("ov.members")} context={tr("ov.people")} loading={loading}
        result={s.members.then(m => !m ? unavailable : { value: num.format(m.count), caption: m.breakdown ? tr("ov.types",{
          ordinary:num.format(m.breakdown.ordinary), extraordinary:num.format(m.breakdown.extraordinary),
        }) : undefined })}/>
      <Metric module="finance" title={tr("ov.cash")} context={tr("ov.cashPeriod",{ month:stamp(s.today,tr,true) })} loading={loading}
        result={s.cash.then(c => !c ? unavailable : c.balance === null ? {state:tr("ov.uninitialized")} : {value:c.balance})}/>
      <Metric module="sponsors" title={tr("ov.sponsors")} context={tr("ov.activeSponsors")} loading={loading}
        result={s.sponsors.then(n => n === null ? unavailable : {value:num.format(n)})}/>
      <Metric module="analytics" title={tr("ov.visitors")} context={tr("ov.visitorPeriod")} loading={loading}
        result={s.activity.then(a => !a ? unavailable : {value:num.format(a.uniqueVisitors)})}/>
    </div>
    <div className="ov-sections">
      <Section title={tr("ov.competitions")}><Suspense fallback={wait}><Competitions source={s.competitions} tr={tr}/></Suspense></Section>
      <Section title={tr("ov.activity")} note={tr("ov.period")}><Suspense fallback={wait}><Activity source={s.activity} tr={tr}/></Suspense></Section>
    </div>
  </main>;
}
