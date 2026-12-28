"use client";

import { CalendarDays, ChartNoAxesCombined, ChevronDown, Eye, Globe2, MonitorSmartphone, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AdminPageHeading } from "@/components/admin-page-heading";
import { useCopy } from "@/i18n/admin-client";
import { analyticsRangeBounds, type AnalyticsDashboardData } from "@/lib/analytics/analytics-dashboard-math";
import styles from "./admin-analytics.module.css";

type Props = { data: AnalyticsDashboardData };
type Trend = AnalyticsDashboardData["trend"];
type Tab = "pages" | "competitions" | "sponsors";
const number = new Intl.NumberFormat("en-US");
const metrics = [
  ["uniqueVisitors", "ผู้เข้าชมไม่ซ้ำ", "analytics.ids"],
  ["pageViews", "analytics.views", "analytics.viewUnit"],
  ["sessions", "analytics.sessions", "analytics.sessionUnit"],
  ["competitionViews", "analytics.competitions", "analytics.viewUnit"],
  ["sponsorClicks", "คลิกสปอนเซอร์", "analytics.clicks"],
] as const;
const series = [
  { key: "pageViews", title: "analytics.views", color: "#174575", dash: undefined },
  { key: "uniqueVisitors", title: "ผู้เข้าชมไม่ซ้ำ", color: "#ac6807", dash: "7 4" },
  { key: "competitionViews", title: "analytics.competitions", color: "#087d73", dash: "2 4" },
] as const;

function Period({ data }: Props) {
  const tr = useCopy();
  const { currentStart, currentEnd, previousStart } = analyticsRangeBounds(new Date(data.generatedAt), data.rangeDays);
  const date = new Intl.DateTimeFormat(tr.locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const range = (from: Date, to: Date) => data.rangeDays === 1 ? date.format(from) : date.format(from) + " – " + date.format(to);
  return <>
    <AdminPageHeading title={tr("mc.analytics")}>
      <nav className={styles.ranges} aria-label={tr("analytics.period")}>
        {([1, 7, 30] as const).map(days =>
          <Link key={days} href={`/admin/analytics?range=${days}`} aria-current={days === data.rangeDays ? "page" : undefined}>
            {tr(days === 1 ? "วันนี้" : days === 7 ? "7 วัน" : "30 วัน")}
          </Link>)}
      </nav>
    </AdminPageHeading>
    <div className={styles.period}>
      <p><CalendarDays aria-hidden size={17}/>{range(currentStart, currentEnd)} UTC</p>
      <span>{tr("เทียบช่วงก่อนหน้า")} {range(previousStart, new Date(currentStart.getTime() - 1))}</span>
    </div>
    <p className={styles.hint}>{tr("analytics.utc")}</p>
  </>;
}

function Metrics({ data }: Props) {
  const tr = useCopy();
  return <div className={styles.metrics}>
    {metrics.map(([key, label, unit]) => {
      const { value, changePercent: change } = data.metrics[key];
      const direction = change === null || change === 0 ? "flat" : change > 0 ? "up" : "down";
      return <article key={key}>
        <h2>{key === "uniqueVisitors" && <Users size={18} aria-hidden/>}
          {key === "pageViews" && <Eye size={18} aria-hidden/>}{tr(label)}</h2>
        <div><strong>{number.format(value)}</strong> <span>{tr(unit)}</span></div>
        <p className={styles[direction]}>
          {change === null ? tr("analytics.noPrior") : <>
            <span className="sr-only">{tr("เทียบช่วงก่อนหน้า")} </span>
            <span aria-hidden>{change > 0 ? "↑ " : change < 0 ? "↓ " : ""}</span>
            {change > 0 ? "+" : ""}{number.format(change)}%
          </>}
        </p>
      </article>;
    })}
  </div>;
}

// A small set of integer ticks, including zero. Never round the plotted values.
function axis(peak: number) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, peak / 4)));
  const step = ([1, 2, 3, 5, 10].find(n => n * magnitude >= peak / 4) ?? 10) * magnitude;
  const count = Math.max(1, Math.ceil(peak / step));
  return Array.from({length: count + 1}, (_, i) => i * step);
}

function TrendChart({ data }: { data: Trend }) {
  const tr = useCopy();
  const date = new Intl.DateTimeFormat(tr.locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const ticks = axis(Math.max(0, ...data.flatMap(day => series.map(({ key }) => day[key]))));
  const x = (i: number) => data.length === 1 ? 50 : i * 100 / (data.length - 1);
  const y = (value: number) => 100 - 100 * value / ticks[ticks.length - 1];
  const label = (i: number) => date.format(new Date(data[i].day + "T00:00:00Z"));
  const dates = data.length <= 7 ? data.map((_, i) => i) : Array.from({length: 7}, (_, i) => Math.round(i * (data.length - 1) / 6));

  return <section className={styles.panel}>
    <h2><ChartNoAxesCombined aria-hidden size={19}/>{tr("แนวโน้มรายวัน")} <small>UTC</small></h2>
    {!data.length ? <p className={styles.hint}>{tr("ยังไม่มีข้อมูลเพียงพอ")}</p> : <>
      <ul className={styles.legend}>
        {series.map(({ key, color, title, dash }) => <li key={key}>
          <svg width="24" height="14" aria-hidden><path d="M0 7H24" strokeWidth="2.5" strokeDasharray={dash} stroke={color}/></svg>
          <i className={styles[key]} style={{color}} aria-hidden/>{tr(title)}
        </li>)}
      </ul>
      <div className={styles.chart} role="img" aria-label={tr("analytics.chart", {
        from:label(0), to:label(data.length - 1), series:series.map(s => tr(s.title)).join(", "),
      })}>
        <div className={styles.plot} style={{marginInlineStart:`calc(${number.format(ticks[ticks.length - 1]).length}ch + 1.5rem)`}}>
          {ticks.map(value => <div className={styles.tick} key={value} style={{top:y(value) + "%"}}><span>{number.format(value)}</span></div>)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {data.length > 1 && series.map(({ key, color, dash }) =>
              <polyline key={key} fill="none" stroke={color} strokeDasharray={dash} strokeWidth="2.5"
                strokeLinejoin="round" vectorEffect="non-scaling-stroke"
                points={data.map((day, i) => x(i) + "," + y(day[key])).join(" ")}/>)}
          </svg>
          {series.map(({ key, color }) => dates.map(i => <i key={key + data[i].day}
            className={styles[key]} style={{left:x(i) + "%",top:y(data[i][key]) + "%",color}}/>))}
          {dates.map((i, index) => <span key={i} className={styles.date} style={{left:x(i) + "%"}}
            data-optional={index !== 0 && index !== dates.length - 1 && index !== Math.floor(dates.length / 2)}>
            {label(i)}
          </span>)}
        </div>
      </div>
      <details className={styles.daily}>
        <summary>{tr("analytics.daily")}<ChevronDown aria-hidden size={17}/></summary>
        <table>
          <caption className="sr-only">{tr("analytics.daily")} (UTC)</caption>
          <thead><tr><th scope="col">{tr("analytics.date")}</th>
            {series.map(({ key, title }) => <th scope="col" key={key}>{tr(title)}</th>)}
          </tr></thead>
          <tbody>{data.map((day, i) => <tr key={day.day}>
            <th scope="row"><time dateTime={day.day}>{label(i)}</time></th>
            {series.map(({ key }) => <td key={key}>{number.format(day[key])}</td>)}
          </tr>)}</tbody>
        </table>
      </details>
    </>}
  </section>;
}

function Rankings({ data }: Props) {
  const tr = useCopy();
  const [tab, setTab] = useState<Tab>("pages");
  const tabs = {
    pages: { items:data.topPages, title:"analytics.pagesTab", empty:"ยังไม่มีการดูหน้าในช่วงนี้" },
    competitions: { items:data.topCompetitions, title:"analytics.cupsTab", empty:"ยังไม่มีการดูรายการแข่งขันในช่วงนี้" },
    sponsors: { items:data.topSponsors, title:"analytics.sponsorsTab", empty:"ยังไม่มีการคลิกสปอนเซอร์ในช่วงนี้" },
  };
  const { items, empty } = tabs[tab];
  const max = Math.max(1, ...items.map(item => item.count));
  return <section className={styles.panel}>
    <h2><Trophy size={18} aria-hidden/>{tr("analytics.ranking")}</h2>
    <div className={styles.tabs}>
      {(["pages","competitions","sponsors"] as const).map(key =>
        <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{tr(tabs[key].title)}</button>)}
    </div>
    {items.length ? <ol className={styles.ranks}>
      {items.map(({label, count}, i) => <li key={i}>
        <span aria-hidden>{i + 1}</span>
        <div><bdi>{label}</bdi><div aria-hidden style={{width:count / max * 100 + "%"}}/></div>
        <span><strong>{number.format(count)}</strong> {tr(tab === "sponsors" ? "analytics.clicks" : "analytics.viewUnit")}</span>
      </li>)}
    </ol> : <p className={styles.empty}>{tr(empty)}</p>}
  </section>;
}

function Distribution({ items, devices = false }: { items: AnalyticsDashboardData["devices"]; devices?: boolean }) {
  const tr = useCopy();
  return <section className={styles.panel}>
    <h2>{devices ? <MonitorSmartphone size={19} aria-hidden/> : <Globe2 size={19} aria-hidden/>}
      {tr(devices ? "อุปกรณ์" : "แหล่งที่มา")}</h2>
    <p className={styles.hint}>{tr("analytics.events")}</p>
    {items.length ? <ul className={styles.distribution}>
      {items.map(({count, label, percentage}) => <li key={label}>
        <span>{["Direct","Other","Mobile","Desktop","Tablet"].includes(label) ? tr("analytics." + label) : label}</span>
        <strong>{number.format(count)}</strong><span>{percentage}%</span>
        <div aria-hidden><div style={{width:percentage + "%"}}/></div>
      </li>)}
    </ul> : <p className={styles.empty}>{tr(devices ? "ยังไม่มีข้อมูลอุปกรณ์" : "ยังไม่มีข้อมูลแหล่งที่มา")}</p>}
  </section>;
}

export function AdminAnalyticsDashboard({ data }: Props) {
  const tr = useCopy();
  const noData = metrics.every(([key]) => data.metrics[key].value === 0) && data.trafficSources.length === 0;
  return <main className={"mc-page " + styles.dashboard}>
    <Period data={data}/>
    {data.error && <p role="alert" className={styles.error}>{tr(data.error)}</p>}
    {noData && !data.error ? <section className={styles.empty}>
      <h2>{tr("ยังไม่มีข้อมูลเพียงพอ")}</h2>
      <p>{tr("analytics.empty")}</p>
    </section> : <>
      <Metrics data={data}/>
      <div className={styles.overview}><TrendChart data={data.error && noData ? [] : data.trend}/><Rankings data={data}/></div>
      <div className={styles.breakdown}><Distribution items={data.trafficSources}/><Distribution items={data.devices} devices/></div>
    </>}
    <p className={styles.updated}>{tr("อัปเดตล่าสุด")} <time dateTime={data.generatedAt}>
      {new Intl.DateTimeFormat(tr.locale, {dateStyle:"medium", timeStyle:"short", timeZone:"Asia/Bangkok"}).format(new Date(data.generatedAt))}
    </time> · {tr("analytics.bangkok")}</p>
  </main>;
}
