import { ArrowDownLeft, ArrowUpRight, BookOpen, Landmark, LockKeyhole, Wallet } from "lucide-react";
import { PeriodReport } from "./period-report";
import { readPreview } from "./statement";
import { getAdminSession } from "@/lib/admin-server-auth";
import styles from "@/components/public-signature.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Club Finance | KSW L.C.", robots: { index: false, follow: false } };

const thaiDate = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {timeZone:"Asia/Bangkok", ...options});
const day = thaiDate({day:"numeric", month:"short", year:"numeric"});
const month = thaiDate({month:"long", year:"numeric"});
const year = thaiDate({year:"numeric"});
function periodName(period: string) {
  if (period === "all") return "ทุกช่วงเวลา";
  return period.length === 4 ? year.format(new Date(period+"-01-01T00:00:00Z"))
    : month.format(new Date(period+"-01T00:00:00Z"));
}
const metrics = [
  {key:"opening", label:"ยอดยกมา", icon:Landmark, tone:"text-slate-700", sign:""},
  {key:"income", label:"รายรับ", icon:ArrowDownLeft, tone:"text-[#047857]", sign:"+"},
  {key:"expense", label:"รายจ่าย", icon:ArrowUpRight, tone:"text-[#be123c]", sign:"−"},
  {key:"closing", label:"ยอดคงเหลือ", icon:Wallet, tone:"text-[#102c46]", sign:""},
] as const;

export default async function ClubFinance({searchParams}: {
  searchParams: Promise<{period?: string | string[]}>;
}) {
  const view = await readPreview((await searchParams).period);
  return <main lang="th" className={`${styles.surface} min-w-0 flex-1 bg-[#faf9f5] text-[#102c46]`}>
    {await getAdminSession() && <aside className="border-b border-amber-200 bg-[#fff8e5] text-xs font-medium text-amber-950">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 sm:px-8"><LockKeyhole size={14} aria-hidden/>ตัวอย่างมุมมองสมาชิก · เฉพาะผู้ดูแล</div>
    </aside>}
    <div className="mx-auto grid w-full max-w-7xl gap-5 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <header className="grid items-center gap-4 md:grid-cols-[minmax(0,4fr)_minmax(0,5fr)] md:gap-8">
        <div><p className="flex items-center gap-2 text-xs font-semibold text-[#725826]" lang="en"><span aria-hidden className="h-0.5 w-6 bg-[#b38a35]"/>KSW L.C. / CLUB FINANCE</p>
          <h1 className="mt-2 text-2xl font-semibold leading-tight sm:text-3xl">สมุดรับ–จ่ายเงินชมรม</h1></div>
        {view && <section aria-labelledby="current-fund" className="min-w-0 rounded-md border-l-4 border-[#d8ad45] bg-[#102c46] p-4 text-white sm:p-5">
          <h2 id="current-fund" className="flex items-center gap-2 text-sm font-semibold"><Wallet size={18} aria-hidden className="shrink-0 text-[#d8ad45]"/>เงินกองกลางคงเหลือปัจจุบัน</h2>
          {view.current.balance === null ? <p className="mt-2 text-xl font-semibold">ยังไม่มียอดตั้งต้นที่มีผล</p>
            : <p className={"mt-2 font-bold leading-tight tabular-nums [overflow-wrap:anywhere] sm:text-4xl "+(view.current.balance.length>14?"text-2xl":"text-3xl")}>฿{view.current.balance}</p>}
          <p className="mt-2 text-xs text-slate-200">ยอดตามทะเบียน ณ <time dateTime={view.current.date}>{day.format(new Date(view.current.date+"T00:00:00Z"))}</time></p>
        </section>}
      </header>
      {!view ? <p role="alert" className="border-l-2 border-rose-700 bg-white p-4 text-rose-900">โหลดข้อมูลการเงินไม่ได้ กรุณาลองใหม่</p> :
        <PeriodReport period={view.period} label={periodName(view.period)} options={<>
          <option value="all">ทุกช่วงเวลา</option>
          <optgroup label="ปี">{view.years.map(y=><option key={y} value={y}>{periodName(y)}</option>)}</optgroup>
          <optgroup label="เดือน">{view.months.map(m=><option key={m} value={m}>{periodName(m)}</option>)}</optgroup>
        </>} metrics={
          <dl className={"mt-4 grid gap-2 sm:gap-4 lg:grid-cols-4 "+(metrics.some(m=>view[m.key].length>11)?"grid-cols-1 sm:grid-cols-2":"grid-cols-2")}>
            {metrics.map(({key,label,icon:Icon,tone,sign})=><div key={key} className="flex min-w-0 flex-col rounded-md border border-[#d7d5ca] bg-white p-3 sm:p-4">
              <dt className={"mb-2 flex items-start gap-2 text-sm font-semibold "+tone}><Icon size={16} aria-hidden className="mt-0.5 shrink-0"/>{label}</dt>
              <dd className={"mt-auto text-lg font-bold tabular-nums [overflow-wrap:anywhere] sm:text-xl "+tone}>{view.initialized ? (view[key]==="0.00"?"":sign)+"฿"+view[key] : "—"}</dd>
            </div>)}
          </dl>
        }>
        <section aria-labelledby="statement-rows" className="min-w-0 rounded-md border border-[#d7d5ca] bg-white px-4 sm:px-6">
          <h2 id="statement-rows" className="border-b border-slate-200 py-4 text-lg font-bold">รายการรับ–จ่าย</h2>
          {!view.initialized || !view.rows.length ? <p className="flex items-center gap-3 py-6 text-sm text-slate-600">
            <BookOpen size={20} aria-hidden className="shrink-0"/>{!view.initialized ? (view.hasOpening ? "ช่วงเวลานี้อยู่ก่อนวันเปิดสมุด" : "ยังไม่ได้ตั้งยอดเริ่มต้น") : "ไม่มีรายการในช่วงเวลานี้"}</p> :
            <ol className="divide-y divide-slate-200">{view.rows.map((row,i)=><li key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,46%)] items-center gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,40%)]">
              <div className="min-w-0"><time dateTime={row.date} className="text-xs text-slate-600">{day.format(new Date(row.date+"T00:00:00Z"))}</time>
                <p className="mt-1 [overflow-wrap:anywhere] font-semibold">{row.description}</p></div>
              <div className={"min-w-0 text-right "+(row.income?"text-[#047857]":"text-[#be123c]")}>
                <span className="inline-flex items-center gap-1 text-xs font-semibold">{row.income?<ArrowDownLeft size={14} aria-hidden/>:<ArrowUpRight size={14} aria-hidden/>}{row.income?"รายรับ":"รายจ่าย"}</span>
                <p className="font-bold tabular-nums [overflow-wrap:anywhere]">{row.income?"+":"−"}฿{row.amount}</p>
                <p className="text-xs leading-5 tabular-nums text-slate-600 [overflow-wrap:anywhere]">คงเหลือ ฿{row.balance}</p></div>
            </li>)}</ol>}
        </section>
        </PeriodReport>}
    </div>
  </main>;
}
