"use client";

import { useLanguage } from "@/i18n/document";
import { useCopy } from "@/i18n/admin-client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, BookOpen, CheckCircle2, ChevronDown, FileImage, History, Info, Pencil, X } from "lucide-react";
import { FinanceMetric } from "@/components/finance-presentation";
import { FinancePager, FinanceRegister } from "@/components/finance-register";
import { categoriesByKind, pageBounds } from "@/lib/finance-register";
import { cashStatement, money, type CashKind, type CashRow } from "@/lib/club-cashbook";
import { postCashRevision } from "./actions";

const labels = {opening:"ยอดตั้งต้น",income:"รายรับ",expense:"รายจ่าย"};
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
  useEffect(() => {
    const dialog = ref.current!, viewport = window.visualViewport;
    function resize() {
      if (!viewport) return;
      dialog.style.setProperty("--fin-height", viewport.height + "px");
      dialog.style.setProperty("--fin-top", viewport.offsetTop + "px");
    }
    resize();
    viewport?.addEventListener("resize", resize);
    viewport?.addEventListener("scroll", resize);
    dialog.showModal();
    return () => {
      viewport?.removeEventListener("resize", resize);
      viewport?.removeEventListener("scroll", resize);
      dialog.close();
    };
  }, []);
  function close(saved:boolean) {
    // Let the native dialog restore keyboard focus before React removes it.
    ref.current?.close();
    onClose(saved);
  }
  return <dialog ref={ref} aria-labelledby="finance-editor-title" onCancel={e=>{e.preventDefault();if(!lock.current)close(false);}}
    className="fin-editor">
    <div className="flex items-center justify-between gap-2"><h2 id="finance-editor-title" className="text-xl font-bold">{row ? tr("จัดการรายการ") : tr(labels[edit.kind])}</h2>
      <button className={button} disabled={busy} aria-label={tr("ปิด")} onClick={()=>close(false)}><X size={18}/></button></div>
    <form onSubmit={async e=>{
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
      <div className="fin-body"><fieldset disabled={busy} className="grid min-w-0 gap-3">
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
      </fieldset></div>
      <footer><label className="flex items-start gap-2"><input className="mt-1" type="checkbox" name="confirmed" value="yes" required disabled={busy}/>{tr("ยืนยันการ{action}รายการลงสมุดรับ–จ่ายเงินชมรม", {action:tr(operations[op])})}</label>
      {error && <p role="alert" className="text-red-800">{tr(error)}</p>}
      <button className="min-h-11 rounded bg-[#061426] px-4 font-bold text-amber-200" disabled={busy}>{busy ? tr("กำลังบันทึก…") : tr("ยืนยัน")}</button>
      </footer>
    </form>
  </dialog>;
}

export function Cashbook({history,today}: {history:CashRow[]; today:string}) {
  const tr = useCopy();
  const { locale } = useLanguage();
  const router=useRouter();
  const [edit,setEdit]=useState<Edit|null>(null);
  const [period,setPeriod]=useState(today.slice(0,7));
  const [notice,setNotice]=useState("");
  const [showHistory,setShowHistory]=useState(false);
  const [revisionPage,setRevisionPage]=useState(1);
  const statement=useMemo(()=>cashStatement(history,period),[history,period]);
  const {years,months}=useMemo(()=>{
    const dates=[today,...history.map(r=>r.business_date)];
    const choices=(n:number)=>[...new Set(dates.map(s=>s.slice(0,n)))].sort().reverse();
    return {years:choices(4),months:choices(7)};
  },[history,today]);
  const rows=useMemo(()=>statement.rows.map(({entry,balance})=>({
    entry, date:entry.business_date, description:entry.description, income:entry.kind==="income",
    category:entry.category, amount:money(entry.amount_satang),balance:money(balance)
  })),[statement]);
  const rev=pageBounds(history.length,revisionPage);
  function open(kind:CashKind,row?:CashRow){setEdit({request:crypto.randomUUID(),kind,row});setNotice("");}
  return <section className="fin-work">
    <div className="fin-tools">
      <label>{tr("ช่วงเวลา")}<select className={input} value={period} onChange={e=>setPeriod(e.target.value)}>
        <option value="">{tr("ทุกช่วงเวลา")}</option><optgroup label={tr("ปี")}>{years.map(y=><option key={y}>{y}</option>)}</optgroup>
        <optgroup label={tr("เดือน")}>{months.map(m=><option key={m}>{m}</option>)}</optgroup></select></label>
      <div className="fin-actions">
        <button className={button} data-seed={!statement.seed} onClick={()=>open("opening",statement.seed)}><BookOpen size={16}/>{tr(statement.seed?"ตรวจสอบยอดตั้งต้น":"ตั้งยอดเริ่มต้น")}</button>
        {(["income","expense"] as const).map(kind=><button key={kind} className={button} data-kind={kind} disabled={!statement.seed} aria-describedby={!statement.seed?"opening-help":undefined} onClick={()=>open(kind)}><Plus size={16}/>{tr(labels[kind])}</button>)}
      </div>
    </div>
    {!statement.initialized && <p id="opening-help" className="flex items-start gap-3 border-l-2 border-[#bc8e27] bg-amber-50 px-4 py-3 text-sm text-amber-950"><Info size={17} className="shrink-0"/>{statement.seed ? tr("ยังไม่เปิดสมุดรับ–จ่ายเงินชมรมในช่วงเวลานี้") : tr("ตั้งยอดเริ่มต้นก่อนบันทึกรายการ (ระบุ 0 บาทได้) เมื่อบันทึกแล้ว ปุ่มรายรับและรายจ่ายจะเปิดใช้งาน")}</p>}
    <dl className="fin-metrics">{(["closing","opening","income","expense"] as const).map(kind=>
      <FinanceMetric translate={tr} key={kind} kind={kind} value={statement.initialized ? money(statement[kind]) : null}/>)}</dl>
    {notice && <p role="status" className="flex items-center gap-2 text-emerald-800"><CheckCircle2 size={17}/>{tr(notice)}</p>}
    <FinanceRegister key={period} rows={rows} empty={tr("ยังไม่มีรายการในช่วงเวลาและตัวกรองนี้")} tr={tr}
      edit={({entry})=><button className={button} aria-label={tr("จัดการ {name}",{name:entry.description})} onClick={()=>open(entry.kind,entry)}><Pencil size={16}/></button>}
      evidence={({entry})=><Evidence row={entry}/>}/>
    <details className="fin-history group" onToggle={e=>setShowHistory(e.currentTarget.open)}>
      <summary><History size={17}/>{tr("ประวัติการบันทึก (")}{history.length})<ChevronDown className="ml-auto group-open:rotate-180" size={16}/></summary>
      {showHistory && <><ol className="divide-y divide-slate-200">{history.slice(history.length-rev.end, history.length-rev.offset).reverse().map(r=><li key={r.request_id} className="break-words py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3"><strong>{tr(operations[r.operation])} · {r.description}</strong><span className="font-semibold tabular-nums">{tr(labels[r.kind])} · ฿{money(r.amount_satang)}</span></div>
        <p className="mt-1 text-sm text-slate-600">{r.business_date} · {r.category} {tr("· รุ่น")} {r.revision} {tr("· ผู้ดูแล (บัญชีร่วม)")}</p>
        <time className="text-xs tabular-nums text-slate-600" dateTime={r.recorded_at}>{new Intl.DateTimeFormat(locale,{dateStyle:"short",timeStyle:"medium",timeZone:"Asia/Bangkok"}).format(new Date(r.recorded_at))}</time>
        {r.reason && <p>{tr("เหตุผล:")} {r.reason}</p>}{r.private_note && <p>{r.private_note}</p>}<Evidence row={r}/>
      </li>)}</ol><FinancePager count={history.length} requested={revisionPage} change={setRevisionPage} tr={tr}/></>}</details>
    {edit && <Editor edit={edit} today={today} close={saved=>{setEdit(null);if(saved){setNotice("บันทึกรายการแล้ว");router.refresh();}}}/>}
  </section>;
}
