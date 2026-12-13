"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, ListFilter, RotateCcw, Search } from "lucide-react";
import { categoriesByKind, emptyFilters, filterRegister, pageBounds, type RegisterRow } from "@/lib/finance-register";
import { money } from "@/lib/club-cashbook";
import "./finance-register.css";

type Copy = (key: string) => string;
const thai: Copy = text => text;
const thaiDay = new Intl.DateTimeFormat("th-TH", {day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"});

export function FinancePager({count, requested, change, tr=thai}: {
  count:number; requested:number; change:(page:number)=>void; tr?:Copy;
}) {
  const {page,pages,offset,end} = pageBounds(count,requested);
  return <div className="fin-pager">
    <span role="status">{count ? offset+1 : 0}–{end} / {count} {tr("รายการ")}</span>
    {pages>1 && <div>
      <button type="button" aria-label={tr("หน้าก่อนหน้า")} disabled={page===1} onClick={()=>change(page-1)}><ChevronLeft size={17}/></button>
      <span>{tr("หน้า")} {page} / {pages}</span>
      <button type="button" aria-label={tr("หน้าถัดไป")} disabled={page===pages} onClick={()=>change(page+1)}><ChevronRight size={17}/></button>
    </div>}
  </div>;
}

export function FinanceRegister<T extends RegisterRow>({rows, empty, tr=thai, edit, evidence}: {
  rows: readonly T[]; empty:string; tr?:Copy; edit?:(row:T)=>ReactNode; evidence?:(row:T)=>ReactNode;
}) {
  const [filter,setFilter] = useState(emptyFilters);
  const [requested,setPage] = useState(1);
  const result = useMemo(()=>filterRegister(rows,filter),[rows,filter]);
  const {offset,end} = pageBounds(result.matched.length,requested);
  const categoryLabel = (c:string) => categoriesByKind.income.includes(c) || categoriesByKind.expense.includes(c) ? tr(c) : c;
  function change(next: typeof filter) {setFilter(next);setPage(1);}
  return <section className="fin-register" aria-labelledby="statement-rows">
    <header><h2 id="statement-rows">{edit ? tr("finance.register.title") : "รายการรับ–จ่าย"}</h2><span>{rows.length} {tr("รายการ")}</span></header>
    <div className="fin-filters">
      <label><span><ListFilter size={14}/>{tr("ประเภท")}</span><select value={filter.type} onChange={e=>{
        const type=e.target.value;
        const keep=rows.some(r=>(!type||r.income===(type==="income"))&&r.category===result.category);
        change({...filter,type,category:keep?result.category:""});
      }}><option value="">{tr("ทุกประเภท")}</option><option value="income">{tr("รายรับ")}</option><option value="expense">{tr("รายจ่าย")}</option></select></label>
      <label><span>{tr("หมวดหมู่")}</span><select value={result.category} onChange={e=>change({...filter,category:e.target.value})}>
        <option value="">{tr("ทุกหมวด")}</option>{result.categories.map(c=><option key={c} value={c}>{categoryLabel(c)}</option>)}</select></label>
      <label className="fin-search"><span><Search size={14}/>{tr("ค้นหารายการ")}</span>
        <input type="search" value={filter.search} onChange={e=>change({...filter,search:e.target.value})}/></label>
      <button className="fin-reset" type="button" disabled={!result.active && !filter.search} onClick={()=>change(emptyFilters)}><RotateCcw size={15}/>{tr("ล้างตัวกรอง")}</button>
    </div>
    {result.active && <div className="fin-matches" role="status"><strong>{tr("ยอดเฉพาะรายการที่ตรงตัวกรอง")}</strong>
      <span>{tr("รายรับ")} ฿{money(result.income)}</span><span>{tr("รายจ่าย")} ฿{money(result.expense)}</span></div>}
    {result.matched.length ? <table className="fin-table"><caption className="sr-only">{tr("รายการและยอดคงเหลือ (บาท)")}</caption>
      <thead><tr><th>{tr("วันที่")}</th><th>{edit ? tr("finance.column.description") : "รายการ"}</th><th>{tr("จำนวน")}</th><th>{tr("คงเหลือ")}</th>{edit && <th>{tr("finance.column.actions")}</th>}</tr></thead>
      <tbody>{result.matched.slice(offset,end).map((row,i)=><tr key={offset+i}>
        <td className="fin-date"><time dateTime={row.date}>{edit ? row.date : thaiDay.format(new Date(row.date+"T00:00:00Z"))}</time></td>
        <td className="fin-item"><span>{row.description}</span><small>{tr(row.income?"รายรับ":"รายจ่าย")} · {categoryLabel(row.category)}</small>{evidence?.(row)}</td>
        <td className="fin-amount" data-kind={row.income?"in":"out"}>{row.income?"+":"−"}฿{row.amount}</td>
        <td className="fin-balance"><span>{tr("คงเหลือ")} </span>฿{row.balance}</td>
        {edit && <td className="fin-manage">{edit(row)}</td>}</tr>)}</tbody></table>
      : <p className="fin-empty">{result.active?tr("ไม่พบรายการที่ตรงตัวกรอง"):empty}</p>}
    <FinancePager count={result.matched.length} requested={requested} change={setPage} tr={tr}/>
  </section>;
}
