"use client";

import { useLanguage } from "@/i18n/document";
import { useCopy } from "@/i18n/admin-client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, BookOpen, CheckCircle2, ChevronDown, FileImage, History, Info, ListFilter, Pencil, X } from "lucide-react";
import { FinanceEmpty, FinanceMetric } from "@/components/finance-presentation";
import { cashStatement, money, type CashKind, type CashRow } from "@/lib/club-cashbook";
import { postCashRevision } from "./actions";

const labels = {opening:"ยอดตั้งต้น",income:"รายรับ",expense:"รายจ่าย"};
const categoriesByKind: Record<CashKind, readonly string[]> = {
  opening: [labels.opening],
  income: ["เงินสนับสนุนทั่วไป", "เงินสนับสนุนจากผู้สนับสนุน (Sponsor)", "เงินสมทบกิจกรรมชมรม", "เงินรางวัลการแข่งขัน", "รายรับอื่น ๆ"],
  expense: ["ค่าเช่าสนามกีฬา", "ค่าลงทะเบียนการแข่งขัน", "ค่าอุปกรณ์กีฬาและเครื่องแต่งกาย", "ค่าอาหารและเครื่องดื่ม", "ค่าเดินทาง", "ค่าใช้จ่ายในการจัดกิจกรรมชมรม", "รายจ่ายอื่น ๆ"],
};
const operations = {post:"บันทึก",correct:"แก้ไข",cancel:"ยกเลิก"};
const input = "block mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-base";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded border border-slate-300 bg-white px-3 text-sm font-semibold";
type Edit = {request: string; kind: CashKind; row?: CashRow};

function Evidence({row}: {row: CashRow}) {
  const tr = useCopy();
  return row.evidence_revision && <a className="inline-flex items-center gap-1 underline" href={`/admin/finance/evidence/${row.entry_id}/${row.evidence_revision}`}
    target="_blank" rel="noopener noreferrer"><FileImage aria-hidden size={16}/>{tr("หลักฐาน")}</a>;
}

function Editor({edit,today,close:onClose}: {edit: Edit; today:string; close:(saved:boolean)=>void}) {
  const tr = useCopy();
  const ref = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const row = edit.row;
  const initialCategory = row?.category ?? (edit.kind === "opening" ? labels.opening : "");
  const [kind,setKind] = useState(edit.kind);
  const [category,setCategory] = useState(initialCategory);
  const presets = categoriesByKind[kind];
  const legacyCategory = row?.kind === kind && row.category && !presets.includes(row.category) ? row.category : null;
  const [op,setOp] = useState<CashRow["operation"]>(row ? "correct":"post");
  useEffect(() => { const d=ref.current; d?.showModal(); return ()=>d?.close(); },[]);
  function close(saved:boolean) {
    // Let the native dialog restore keyboard focus before React removes it.
    ref.current?.close();
    onClose(saved);
  }
  return <dialog ref={ref} aria-labelledby="finance-editor-title" onCancel={e=>{e.preventDefault();if(!lock.current)close(false);}}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[min(34rem,94vw)] overflow-y-auto rounded-lg border border-slate-300 bg-white p-5 shadow-lg backdrop:bg-black/50">
    <div className="flex items-center justify-between gap-2"><h2 id="finance-editor-title" className="text-xl font-bold">{row ? tr("จัดการรายการ") : tr(labels[edit.kind])}</h2>
      <button className={button} disabled={busy} aria-label={tr("ปิด")} onClick={()=>close(false)}><X size={18}/></button></div>
    <form className="mt-4 grid gap-3" onSubmit={async e=>{
      e.preventDefault();if(lock.current)return;
      const form=new FormData(e.currentTarget);
      lock.current=true;setBusy(true);setError("");
      try {
        const result=await postCashRevision(form);
        if(result.ok) close(true); else setError(result.message);
      } catch { setError("ยืนยันผลบันทึกไม่ได้ ลองส่งรายการเดิมอีกครั้ง"); }
      finally {lock.current=false;setBusy(false);}
    }}>
      <input type="hidden" name="request" value={edit.request}/><input type="hidden" name="entry" value={row?.entry_id ?? ""}/>
      <input type="hidden" name="revision" value={(row?.revision ?? 0)+1}/>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        {row && row.kind!=="opening" ? <label>{tr("การดำเนินการ")}<select className={input} name="operation" value={op} onChange={e=>{setOp(e.target.value as CashRow["operation"]);setKind(edit.kind);setCategory(initialCategory);}}>
          <option value="correct">{tr("แก้ไขรายการ")}</option><option value="cancel">{tr("ยกเลิกรายการ")}</option></select></label>
          : <input type="hidden" name="operation" value={op}/>}
        {op!=="cancel" && <>
          {edit.kind==="opening" ? <input type="hidden" name="kind" value="opening"/> : <label>{tr("ประเภท")}<select className={input} name="kind" value={kind} onChange={e=>{
            const next=e.target.value as "income"|"expense";
            setKind(next);
            if(!categoriesByKind[next].includes(category))setCategory("");
          }}>
            <option value="income">{tr("รายรับ")}</option><option value="expense">{tr("รายจ่าย")}</option></select></label>}
          <div className="grid gap-3 sm:grid-cols-2"><label>{edit.kind==="opening" ? tr("วันที่บันทึกยอดตั้งต้น") : tr("วันที่รายการ")}<input className={input} type="date" name="date" required defaultValue={row?.business_date ?? today}/></label>
          <label>{tr("จำนวนเงิน (บาท)")}<input className={input} name="amount" required inputMode="decimal" pattern={"[0-9]{1,10}([.][0-9]{1,2})?"} defaultValue={row ? money(row.amount_satang).replaceAll(",","") : ""}/></label></div>
          <label>{tr("หมวดหมู่")}<select className={input+" min-w-0 max-w-full"} name="category" required value={category} onChange={e=>setCategory(e.target.value)}>
            {kind!=="opening" && <option value="" disabled>{tr("เลือกหมวดหมู่")}</option>}
            {legacyCategory && <option>{legacyCategory}</option>}
            {presets.map(option=><option key={option} value={option}>{tr(option)}</option>)}
          </select></label>
          <div><label>{tr("รายการรับ–จ่าย")}<input className={input} name="description" required maxLength={240} aria-describedby="finance-description-help" defaultValue={row?.description ?? ""}/></label>
            <p id="finance-description-help" className="mt-1 text-xs text-slate-600">{tr("ข้อมูลนี้จะแสดงให้สมาชิกเห็นเมื่อเปิดสิทธิ์")}</p></div>
          <div><label>{tr("หมายเหตุภายใน (ถ้ามี)")}<textarea className={input} name="note" maxLength={1000} aria-describedby="finance-note-help" defaultValue={row?.private_note}/></label>
            <p id="finance-note-help" className="mt-1 text-xs text-slate-600">{tr("เฉพาะผู้ดูแลเท่านั้น")}</p></div>
          <label>{tr("แนบหลักฐานเฉพาะผู้ดูแล (JPEG, PNG, WebP สูงสุด 4 MB)")}<input className={input} type="file" name="evidence" accept="image/jpeg,image/png,image/webp"/></label>
          {row && <Evidence row={row}/>}
        </>}
        {row && <label>{tr("เหตุผลที่{action}", {action:tr(operations[op])})}<input className={input} required name="reason" maxLength={240}/></label>}
        <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" name="confirmed" value="yes" required/>{tr("ยืนยันการ{action}รายการลงสมุดรับ–จ่ายเงินชมรม", {action:tr(operations[op])})}</label>
      </fieldset>
      {error && <p role="alert" className="text-red-800">{tr(error)}</p>}
      <button className="min-h-11 rounded bg-[#061426] px-4 font-bold text-amber-200" disabled={busy}>{busy ? tr("กำลังบันทึก…") : tr("ยืนยัน")}</button>
    </form>
  </dialog>;
}

export function Cashbook({history,today}: {history:CashRow[]; today:string}) {
  const tr = useCopy();
  const { locale } = useLanguage();
  const router=useRouter();
  const [edit,setEdit]=useState<Edit|null>(null);
  const [period,setPeriod]=useState(today.slice(0,7));
  const [type,setType]=useState("");
  const [category,setCategory]=useState("");
  const [notice,setNotice]=useState("");
  const statement=cashStatement(history,period);
  const years=[...new Set([today,...history.map(r=>r.business_date)].map(s=>s.slice(0,4)))].sort().reverse();
  const months=[...new Set([today,...history.map(r=>r.business_date)].map(s=>s.slice(0,7)))].sort().reverse();
  const visible=statement.rows.filter(({entry:e})=>(!type||e.kind===type)&&(!category||e.category===category));
  const categories=[...new Set(statement.rows.map(({entry})=>entry.category))].sort();
  function open(kind:CashKind,row?:CashRow){setEdit({request:crypto.randomUUID(),kind,row});setNotice("");}
  return <section className="mx-auto grid max-w-6xl gap-4 px-4 py-5 sm:gap-5 sm:px-8">
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-300 pb-4">
      <label className="text-sm font-semibold">{tr("ช่วงเวลา")}<select className={input} value={period} onChange={e=>{setPeriod(e.target.value);setCategory("");}}>
        <option value="">{tr("ทุกช่วงเวลา")}</option><optgroup label={tr("ปี")}>{years.map(y=><option key={y}>{y}</option>)}</optgroup>
        <optgroup label={tr("เดือน")}>{months.map(m=><option key={m}>{m}</option>)}</optgroup></select></label>
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto"><button className={"col-span-2 justify-center "+(statement.seed ? button : "inline-flex min-h-11 items-center gap-2 rounded border border-[#c09a42] bg-[#f4d58a] px-3 text-sm font-bold text-[#102c46] hover:bg-[#efc66b]")} onClick={()=>open("opening",statement.seed)}><BookOpen aria-hidden size={16}/>{statement.seed ? tr("ตรวจสอบยอดตั้งต้น") : tr("ตั้งยอดเริ่มต้น")}</button>
        {(["income","expense"] as const).map(kind=><button key={kind} className={button+" enabled:hover:border-slate-500 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-500"} disabled={!statement.seed} aria-describedby={!statement.seed?"opening-help":undefined} onClick={()=>open(kind)}>{kind==="income"?<ArrowDownLeft aria-hidden size={16}/>:<ArrowUpRight aria-hidden size={16}/>}{tr(labels[kind])}</button>)}</div>
    </div>
    {!statement.initialized && <p id="opening-help" className="flex items-start gap-3 border-l-2 border-[#bc8e27] bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950"><Info aria-hidden size={17} className="mt-0.5 shrink-0"/>{statement.seed ? tr("ยังไม่เปิดสมุดรับ–จ่ายเงินชมรมในช่วงเวลานี้") : tr("ตั้งยอดเริ่มต้นก่อนบันทึกรายการ (ระบุ 0 บาทได้) เมื่อบันทึกแล้ว ปุ่มรายรับและรายจ่ายจะเปิดใช้งาน")}</p>}
    <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3">{(["opening","income","expense","closing"] as const).map(kind=>
      <FinanceMetric translate={tr} key={kind} kind={kind} value={money(statement[kind])}/>)}</dl>
    {notice && <p role="status" className="flex items-center gap-2 text-emerald-800"><CheckCircle2 aria-hidden size={17}/>{tr(notice)}</p>}
    <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:gap-3"><div className="col-span-2 mr-auto flex items-center gap-2 text-sm font-bold sm:min-h-11"><ListFilter size={17} aria-hidden/>{tr("ตัวกรองรายการ")}</div><label className="min-w-0 text-sm font-semibold">{tr("ประเภท")}<select className={input} value={type} onChange={e=>setType(e.target.value)}>
      <option value="">{tr("ทุกประเภท")}</option><option value="income">{tr("รายรับ")}</option><option value="expense">{tr("รายจ่าย")}</option></select></label>
      <label className="text-sm font-semibold">{tr("หมวดหมู่")}<select className={input} value={category} onChange={e=>setCategory(e.target.value)}><option value="">{tr("ทุกหมวด")}</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label></div>
    <div className="min-w-0 border-t-2 border-[#102c46] bg-white"><table className="w-full text-left text-sm max-sm:block"><caption className="px-3 py-3 text-left text-base font-bold max-sm:block">{tr("รายการและยอดคงเหลือ (บาท)")}</caption>
      <thead className="bg-[#ecf0f3] text-slate-700 max-sm:sr-only"><tr>{["finance.column.date","finance.column.description","จำนวน","คงเหลือ","finance.column.actions"].map((t,i)=><th scope="col" key={t} className={"px-3 py-2 "+(i===2||i===3?"text-right":"")}>{tr(t)}</th>)}</tr></thead>
      <tbody className="max-sm:block">{visible.map(({entry:e,balance})=><tr className="border-t border-slate-200 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] max-sm:gap-2 max-sm:p-3" key={e.entry_id}><td className="col-span-2 text-xs tabular-nums text-slate-600 sm:p-3">{e.business_date}</td><td className="col-span-2 row-start-2 min-w-0 break-words sm:max-w-72 sm:p-3">
        <strong>{e.description}</strong><div className="text-xs text-slate-600">{tr(labels[e.kind])} · {e.category}</div><Evidence row={e}/></td><td className={"row-start-3 break-all font-semibold tabular-nums sm:px-3 sm:py-2 sm:text-right "+(e.kind==="expense"?"text-rose-800":"text-emerald-800")}><span aria-hidden className="block text-xs font-normal text-slate-600 sm:hidden">{tr("จำนวน")}</span>{e.kind==="expense"?"−":"+"}{money(e.amount_satang)}</td>
        <td className="row-start-3 break-all font-semibold tabular-nums sm:px-3 sm:py-2 sm:text-right"><span aria-hidden className="block text-xs font-normal text-slate-600 sm:hidden">{tr("คงเหลือ")}</span>{money(balance)}</td><td className="col-start-3 row-span-2 row-start-1"><button className={button} aria-label={tr("จัดการ {name}", {name:e.description})} onClick={()=>open(e.kind,e)}><Pencil size={16}/></button></td></tr>)}</tbody></table>
      {!visible.length && <FinanceEmpty>{tr("ยังไม่มีรายการในช่วงเวลาและตัวกรองนี้")}</FinanceEmpty>}</div>
    <details className="group border-y border-slate-300"><summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 py-2 font-bold hover:text-[#365875]"><History size={18} aria-hidden/>{tr("ประวัติการบันทึก (")}{history.length})<ChevronDown className="ml-auto group-open:rotate-180" size={16} aria-hidden/></summary>
      <ol className="divide-y divide-slate-200">{[...history].reverse().map(r=><li key={r.request_id} className="break-words py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3"><strong>{tr(operations[r.operation])} · {r.description}</strong><span className="font-semibold tabular-nums">{tr(labels[r.kind])} · ฿{money(r.amount_satang)}</span></div>
        <p className="mt-1 text-sm text-slate-600">{r.business_date} · {r.category} {tr("· รุ่น")} {r.revision} {tr("· ผู้ดูแล (บัญชีร่วม)")}</p>
        <time className="text-xs tabular-nums text-slate-600" dateTime={r.recorded_at}>{new Intl.DateTimeFormat(locale,{dateStyle:"short",timeStyle:"medium",timeZone:"Asia/Bangkok"}).format(new Date(r.recorded_at))}</time>
        {r.reason && <p>{tr("เหตุผล:")} {r.reason}</p>}{r.private_note && <p>{r.private_note}</p>}<Evidence row={r}/>
      </li>)}</ol></details>
    {edit && <Editor edit={edit} today={today} close={saved=>{setEdit(null);if(saved){setNotice("บันทึกรายการแล้ว");router.refresh();}}}/>}
  </section>;
}
