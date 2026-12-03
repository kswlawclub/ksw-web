import { LockKeyhole } from "lucide-react";
import { readPreview } from "./statement";

export const dynamic = "force-dynamic";
export const metadata = { title: "Club Finance | KSW L.C.", robots: { index: false, follow: false } };

export default async function ClubFinance({searchParams}: {
  searchParams: Promise<{period?: string | string[]}>;
}) {
  const view = await readPreview((await searchParams).period);
  return <main lang="th" className="min-w-0 flex-1 text-[#061426]">
    <aside className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm">
      <div className="mx-auto flex max-w-4xl items-center gap-2"><LockKeyhole size={16} aria-hidden/>ตัวอย่างมุมมองสมาชิก · เฉพาะผู้ดูแล</div>
    </aside>
    <header className="bg-[#091f39] px-4 py-8 text-white">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-lg font-semibold text-amber-200">สมุดรับ–จ่ายเงินชมรม</h1>
        {view && <><p className="mt-5 text-sm">ยอดคงเหลือ ณ สิ้นงวด</p>
          <p className="mt-1 break-words text-4xl font-bold tabular-nums">฿{view.closing}</p></>}
      </div>
    </header>
    {!view ? <p role="alert" className="mx-auto max-w-4xl px-4 py-8">โหลดข้อมูลการเงินไม่ได้ กรุณาลองใหม่</p> :
      <div className="mx-auto grid max-w-4xl gap-6 px-4 py-6">
        <form action="/club-finance" method="get" className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm font-semibold">ช่วงเวลา
            <select name="period" defaultValue={view.period} className="min-h-11 rounded border border-slate-300 px-3">
              <option value="all">ทุกช่วงเวลา</option>
              <optgroup label="ปี">{view.years.map(y=><option key={y}>{y}</option>)}</optgroup>
              <optgroup label="เดือน">{view.months.map(m=><option key={m}>{m}</option>)}</optgroup>
            </select></label>
          <button className="min-h-11 rounded bg-[#091f39] px-4 font-bold text-white">แสดงงวด</button>
        </form>
        <dl className="grid grid-cols-1 gap-3 border-y border-slate-200 py-4 sm:grid-cols-3">
          {([["ยอดยกมา",view.opening],["รายรับ",view.income],["รายจ่าย",view.expense]]).map(([label,value])=>
            <div key={label} className="flex min-w-0 items-baseline justify-between gap-2 sm:block"><dt className="text-sm text-slate-600">{label}</dt>
              <dd className="break-words text-xl font-semibold tabular-nums">฿{value}</dd></div>)}
        </dl>
        <section><h2 className="mb-2 text-lg font-bold">รายการรับ–จ่าย</h2>
          {!view.initialized ? <p>{view.hasOpening ? "ช่วงเวลานี้อยู่ก่อนวันเปิดสมุด" : "ยังไม่ได้ตั้งยอดเริ่มต้น"}</p> :
            !view.rows.length ? <p>ไม่มีรายการในช่วงเวลานี้</p> :
            <ol className="divide-y divide-slate-200">{view.rows.map((row,i)=><li key={i} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0"><time dateTime={row.date} className="text-sm text-slate-600">{row.date}</time>
                <p className="break-words font-semibold">{row.description}</p></div>
              <span className="shrink-0 text-right tabular-nums"><span className="block text-xs">{row.income?"รายรับ":"รายจ่าย"}</span>{row.income?"+":"−"}฿{row.amount}</span>
            </li>)}</ol>}
        </section>
      </div>}
  </main>;
}
