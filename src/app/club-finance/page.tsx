import { ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarDays, LockKeyhole } from "lucide-react";
import { FinanceEmpty, FinanceMetric } from "@/components/finance-presentation";
import { readPreview } from "./statement";

export const dynamic = "force-dynamic";
export const metadata = { title: "Club Finance | KSW L.C.", robots: { index: false, follow: false } };

export default async function ClubFinance({searchParams}: {
  searchParams: Promise<{period?: string | string[]}>;
}) {
  const view = await readPreview((await searchParams).period);
  return <main lang="th" className="min-w-0 flex-1 text-[#061426]">
    <aside className="border-b border-amber-200 bg-[#fff8e5] text-xs font-medium text-amber-950">
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-5 py-2 sm:px-8"><LockKeyhole size={14} aria-hidden/>ตัวอย่างมุมมองสมาชิก · เฉพาะผู้ดูแล</div>
    </aside>
    <header className="border-b-4 border-[#caa24c] bg-[#102c46] text-white">
      <div className="mx-auto grid max-w-5xl gap-6 px-5 py-7 sm:grid-cols-[1fr_auto] sm:items-end sm:px-8 sm:py-10">
        <div><div className="flex items-center gap-3 text-xs font-bold text-[#f4d58a]"><span aria-hidden className="h-px w-7 bg-[#d8ad45]"/>KSW L.C. / CLUB FINANCE</div>
          <h1 className="mt-3 text-2xl font-bold sm:text-3xl">สมุดรับ–จ่ายเงินชมรม</h1></div>
        {view && <div className="min-w-0 border-l-2 border-[#caa24c] pl-4 sm:max-w-md sm:text-right sm:border-l-0">
          <p className="text-sm text-slate-200">ยอดคงเหลือ ณ สิ้นงวด · {view.period==="all"?"ทุกช่วงเวลา":view.period}</p>
          <p className="mt-1 break-all text-4xl font-bold tabular-nums sm:text-5xl">฿{view.closing}</p></div>}
      </div>
    </header>
    {!view ? <p role="alert" className="mx-auto max-w-4xl px-4 py-8">โหลดข้อมูลการเงินไม่ได้ กรุณาลองใหม่</p> :
      <div className="mx-auto grid max-w-5xl gap-5 px-5 py-6 sm:gap-6 sm:px-8">
        <form action="/club-finance" method="get" className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm font-semibold">ช่วงเวลา
            <span className="flex min-h-11 items-center gap-2 rounded border border-slate-300 bg-white px-3"><CalendarDays size={16} aria-hidden className="text-slate-500"/>
            <select name="period" defaultValue={view.period} className="min-h-11 bg-transparent pr-1 focus-visible:outline-2">
              <option value="all">ทุกช่วงเวลา</option>
              <optgroup label="ปี">{view.years.map(y=><option key={y}>{y}</option>)}</optgroup>
              <optgroup label="เดือน">{view.months.map(m=><option key={m}>{m}</option>)}</optgroup>
            </select></span></label>
          <button className="inline-flex min-h-11 items-center gap-2 rounded bg-[#102c46] px-4 font-bold text-white hover:bg-[#214867]">แสดงงวด<ArrowRight size={15} aria-hidden/></button>
        </form>
        <dl className="grid gap-2 sm:grid-cols-3 sm:gap-3 max-sm:[&>div]:flex max-sm:[&>div]:items-center max-sm:[&>div]:justify-between max-sm:[&_dd]:mt-0">
          {(["opening","income","expense"] as const).map(kind=><FinanceMetric key={kind} kind={kind} value={view[kind]}/>)}
        </dl>
        <section><h2 className="mb-1 border-b-2 border-[#102c46] pb-3 text-xl font-bold">รายการรับ–จ่าย</h2>
          {!view.initialized ? <FinanceEmpty opening>{view.hasOpening ? "ช่วงเวลานี้อยู่ก่อนวันเปิดสมุด" : "ยังไม่ได้ตั้งยอดเริ่มต้น"}</FinanceEmpty> :
            !view.rows.length ? <FinanceEmpty>ไม่มีรายการในช่วงเวลานี้</FinanceEmpty> :
            <ol className="divide-y divide-slate-200">{view.rows.map((row,i)=><li key={i} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-4">
              <span className={"grid size-8 place-items-center rounded-full "+(row.income?"bg-emerald-50 text-emerald-800":"bg-rose-50 text-rose-800")}>{row.income?<ArrowDownLeft size={18} aria-hidden/>:<ArrowUpRight size={18} aria-hidden/>}</span>
              <div className="min-w-0"><time dateTime={row.date} className="text-xs tabular-nums text-slate-600">{row.date}</time>
                <p className="break-words font-semibold">{row.description}</p></div>
              <span className={"text-right font-semibold tabular-nums "+(row.income?"text-emerald-800":"text-rose-800")}><span className="block text-xs font-normal">{row.income?"รายรับ":"รายจ่าย"}</span>{row.income?"+":"−"}฿{row.amount}</span>
            </li>)}</ol>}
        </section>
      </div>}
  </main>;
}
