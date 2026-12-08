"use client";
import {useState} from "react";
import Image from "next/image";
import {ImageIcon, Search} from "lucide-react";
import {categories,filterMedia,placements,type Asset,type Draft} from "@/lib/gallery-media";

export function MediaPicker({items,slots,choosing,selected,onPick,disabled=false}:{
  items:Asset[];slots:Draft[];choosing:boolean;selected:string|null;onPick:(item:Asset)=>void;disabled?:boolean;
}){
  const [query,setQuery]=useState(""),[category,setCategory]=useState("");
  const eligible=choosing?items.filter(item=>item.media_state==="ready"&&item.thumbnail_url):items;
  const filtered=filterMedia(eligible,query,category);
  return <section aria-label="ค้นหาและเลือกภาพ" className="min-w-0">
    <div className="mb-4 grid gap-2 sm:grid-cols-[2fr_1fr]">
      <label className="flex min-h-11 min-w-0 items-center gap-2 rounded border bg-white px-3">
        <Search size={17} aria-hidden/><input aria-label="ค้นหาชื่อภาพ" type="search" value={query} onChange={e=>setQuery(e.target.value)}
          className="min-w-0 flex-1" placeholder="ค้นหาชื่อภาพ"/></label>
      <select aria-label="กรองหมวดหมู่" value={category} onChange={e=>setCategory(e.target.value)} className="min-h-11 rounded border bg-white px-3">
        <option value="">ทุกหมวดหมู่</option>{Object.entries(categories).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select>
    </div>
    {!filtered.length?<p className="border-y py-5">{eligible.length?"ไม่พบภาพที่ตรงกับตัวกรอง":choosing?"ยังไม่มีภาพที่พร้อมเลือกใช้":"ยังไม่มีภาพในคลัง"}</p>:
      <ul className="grid gap-2 sm:grid-cols-2">{filtered.map(item=>{
        const usage=slots.filter(slot=>slot.asset_id===item.id);
        return <li key={item.id} className="min-w-0"><button type="button" disabled={disabled} onClick={()=>onPick(item)}
          aria-pressed={choosing?selected===item.id:undefined}
          className={"flex w-full min-w-0 gap-3 rounded-md border bg-white p-2 text-left hover:border-slate-500 focus-visible:outline-2 "+
            (selected===item.id?"border-[#86671d] ring-1 ring-[#86671d]":"border-slate-200")}>
          {item.thumbnail_url?<Image unoptimized width={80} height={80} src={item.thumbnail_url} alt="" className="h-20 w-20 shrink-0 rounded object-cover"/>:
            <span className="grid size-20 shrink-0 place-items-center bg-slate-100"><ImageIcon aria-label="ไม่มีภาพย่อที่ตรวจสอบได้"/></span>}
          <span className="min-w-0 self-center [overflow-wrap:anywhere]">
            <strong className="block">{item.title}</strong>
            <span className="block text-xs text-slate-600">{categories[item.category as keyof typeof categories]??item.category} · {item.is_active?"แสดงใน Gallery":"ไม่แสดงใน Gallery"}</span>
            <span className="block text-xs">{item.media_state==="archived"?"เก็บเข้าคลังแล้ว":item.media_state==="legacy"?"รอยืนยันสิทธิ์ใช้ซ้ำ":"พร้อมใช้ซ้ำ"}{usage.length?" · "+usage.map(s=>placements[s.slot]).join(", "):""}</span>
          </span>
        </button></li>;
      })}</ul>}
  </section>;
}
