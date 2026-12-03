"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileImage, Pencil, Plus, X } from "lucide-react";
import { cashStatement, money, type CashKind, type CashRow } from "@/lib/club-cashbook";
import { postCashRevision } from "./actions";

const labels = {opening:"ยอดตั้งต้น",income:"รายรับ",expense:"รายจ่าย"};
const operations = {post:"บันทึก",correct:"แก้ไข",cancel:"ยกเลิก"};
const input = "block mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-base";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded border border-slate-300 bg-white px-3 text-sm font-semibold";
type Edit = {request: string; kind: CashKind; row?: CashRow};

function Evidence({row}: {row: CashRow}) {
  return row.evidence_revision && <a className="inline-flex items-center gap-1 underline" href={`/admin/finance/evidence/${row.entry_id}/${row.evidence_revision}`}
    target="_blank" rel="noopener noreferrer"><FileImage aria-hidden size={16}/>หลักฐาน</a>;
}

function Editor({edit,today,close:onClose}: {edit: Edit; today:string; close:(saved:boolean)=>void}) {
  const ref = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const row = edit.row;
  const [op,setOp] = useState<CashRow["operation"]>(row ? "correct":"post");
  useEffect(() => { const d=ref.current; d?.showModal(); return ()=>d?.close(); },[]);
  function close(saved:boolean) {
    // Let the native dialog restore keyboard focus before React removes it.
    ref.current?.close();
    onClose(saved);
  }
  return <dialog ref={ref} aria-labelledby="finance-editor-title" onCancel={e=>{e.preventDefault();if(!lock.current)close(false);}}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[min(34rem,94vw)] overflow-y-auto rounded-lg border border-slate-300 bg-white p-5 shadow-lg backdrop:bg-black/50">
    <div className="flex items-center justify-between gap-2"><h2 id="finance-editor-title" className="text-xl font-bold">{row ? "จัดการรายการ" : labels[edit.kind]}</h2>
      <button className={button} disabled={busy} aria-label="ปิด" onClick={()=>close(false)}><X size={18}/></button></div>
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
        {row && row.kind!=="opening" ? <label>การดำเนินการ<select className={input} name="operation" value={op} onChange={e=>setOp(e.target.value as CashRow["operation"])}>
          <option value="correct">แก้ไขรายการ</option><option value="cancel">ยกเลิกรายการ</option></select></label>
          : <input type="hidden" name="operation" value={op}/>}
        {op!=="cancel" && <>
          {edit.kind==="opening" ? <input type="hidden" name="kind" value="opening"/> : <label>ประเภท<select className={input} name="kind" defaultValue={edit.kind}>
            <option value="income">รายรับ</option><option value="expense">รายจ่าย</option></select></label>}
          <div className="grid gap-3 sm:grid-cols-2"><label>{edit.kind==="opening" ? "วันที่บันทึกยอดตั้งต้น" : "วันที่รายการ"}<input className={input} type="date" name="date" required defaultValue={row?.business_date ?? today}/></label>
          <label>จำนวนเงิน (บาท)<input className={input} name="amount" required inputMode="decimal" pattern={"[0-9]{1,10}([.][0-9]{1,2})?"} defaultValue={row ? money(row.amount_satang).replaceAll(",","") : ""}/></label></div>
          <label>หมวดหมู่<input className={input} name="category" required maxLength={80} defaultValue={row?.category ?? (edit.kind==="opening" ? labels.opening:"")}/></label>
          <label>คำอธิบายสำหรับสมาชิก<input className={input} name="description" required maxLength={240} defaultValue={row?.description ?? ""}/></label>
          <label>รายละเอียดเฉพาะผู้ดูแล<textarea className={input} name="note" maxLength={1000} defaultValue={row?.private_note}/></label>
          <label>แนบหลักฐานเฉพาะผู้ดูแล (JPEG, PNG, WebP สูงสุด 4 MB)<input className={input} type="file" name="evidence" accept="image/jpeg,image/png,image/webp"/></label>
          {row && <Evidence row={row}/>}
        </>}
        {row && <label>เหตุผลที่{operations[op]}<input className={input} required name="reason" maxLength={240}/></label>}
        <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" name="confirmed" value="yes" required/>ยืนยันการ{operations[op]}รายการลงสมุดรับ–จ่ายเงินชมรม</label>
      </fieldset>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <button className="min-h-11 rounded bg-[#061426] px-4 font-bold text-amber-200" disabled={busy}>{busy ? "กำลังบันทึก…" : "ยืนยัน"}</button>
    </form>
  </dialog>;
}

export function Cashbook({history,today}: {history:CashRow[]; today:string}) {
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
  return <section className="mx-auto grid max-w-6xl gap-5 px-4 py-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <label>ช่วงเวลา<select className={input} value={period} onChange={e=>{setPeriod(e.target.value);setCategory("");}}>
        <option value="">ทุกช่วงเวลา</option><optgroup label="ปี">{years.map(y=><option key={y}>{y}</option>)}</optgroup>
        <optgroup label="เดือน">{months.map(m=><option key={m}>{m}</option>)}</optgroup></select></label>
      <div className="flex flex-wrap gap-2"><button className={statement.seed ? button : "min-h-11 rounded bg-[#061426] px-4 font-bold text-amber-200"} onClick={()=>open("opening",statement.seed)}>{statement.seed?"ตรวจสอบยอดตั้งต้น":"ตั้งยอดเริ่มต้น"}</button>
        {(["income","expense"] as const).map(kind=><button key={kind} className={button+" disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"} disabled={!statement.seed} aria-describedby={!statement.seed?"opening-help":undefined} onClick={()=>open(kind)}><Plus aria-hidden size={16}/>{labels[kind]}</button>)}</div>
    </div>
    {!statement.initialized && <p id="opening-help" className="border-l-2 border-amber-500 px-3 py-1">{statement.seed ? "ยังไม่เปิดสมุดรับ–จ่ายเงินชมรมในช่วงเวลานี้" : "ตั้งยอดเริ่มต้นก่อนบันทึกรายการ (ระบุ 0 บาทได้) เมื่อบันทึกแล้ว ปุ่มรายรับและรายจ่ายจะเปิดใช้งาน"}</p>}
    <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">{[
      ["ยอดยกมา",statement.opening],["รายรับ",statement.income],["รายจ่าย",statement.expense],["ยอดคงเหลือ",statement.closing],
    ].map(([label,value])=><div key={String(label)} className="min-w-0 rounded border border-slate-200 bg-white p-3">
      <dt className="text-sm text-slate-600">{String(label)}</dt><dd className="break-all font-bold tabular-nums">฿{money(value as bigint)}</dd></div>)}</dl>
    {notice && <p role="status">{notice}</p>}
    <div className="flex flex-wrap gap-3"><label>ประเภท<select className={input} value={type} onChange={e=>setType(e.target.value)}>
      <option value="">ทุกประเภท</option><option value="income">รายรับ</option><option value="expense">รายจ่าย</option></select></label>
      <label>หมวดหมู่<select className={input} value={category} onChange={e=>setCategory(e.target.value)}><option value="">ทุกหมวด</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label></div>
    <div className="min-w-0 overflow-x-auto rounded border border-slate-200 bg-white"><table className="w-full text-left text-sm"><caption className="p-3 text-left font-bold">รายการและยอดคงเหลือ (บาท)</caption>
      <thead className="bg-slate-100"><tr>{["วันที่","รายการ","จำนวน","คงเหลือ","จัดการ"].map(t=><th key={t} className="p-2">{t}</th>)}</tr></thead>
      <tbody>{visible.map(({entry:e,balance})=><tr className="border-t border-slate-200" key={e.entry_id}><td className="p-2">{e.business_date}</td><td className="max-w-72 break-words p-2">
        <strong>{e.description}</strong><div>{labels[e.kind]} · {e.category}</div><Evidence row={e}/></td><td className="p-2 tabular-nums">{e.kind==="expense"?"−":"+"}{money(e.amount_satang)}</td>
        <td className="p-2 tabular-nums">{money(balance)}</td><td><button className={button} aria-label={"จัดการ "+e.description} onClick={()=>open(e.kind,e)}><Pencil size={16}/></button></td></tr>)}</tbody></table>
      {!visible.length && <p className="p-4 text-slate-600">ยังไม่มีรายการในช่วงเวลาและตัวกรองนี้</p>}</div>
    <details><summary className="cursor-pointer py-2 font-bold">ประวัติการบันทึก ({history.length})</summary>
      <ol className="divide-y divide-slate-200">{[...history].reverse().map(r=><li key={r.request_id} className="break-words py-3">
        <strong>{operations[r.operation]} · {r.description}</strong> · {labels[r.kind]} · ฿{money(r.amount_satang)}
        <p>{r.business_date} · {r.category} · รุ่น {r.revision} · ผู้ดูแล (บัญชีร่วม)</p>
        <time dateTime={r.recorded_at}>{new Intl.DateTimeFormat("th-TH",{dateStyle:"short",timeStyle:"medium",timeZone:"Asia/Bangkok"}).format(new Date(r.recorded_at))}</time>
        {r.reason && <p>เหตุผล: {r.reason}</p>}{r.private_note && <p>{r.private_note}</p>}<Evidence row={r}/>
      </li>)}</ol></details>
    {edit && <Editor edit={edit} today={today} close={saved=>{setEdit(null);if(saved){setNotice("บันทึกรายการแล้ว");router.refresh();}}}/>}
  </section>;
}
