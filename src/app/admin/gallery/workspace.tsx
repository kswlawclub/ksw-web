"use client";
import {useEffect,useRef,useState} from "react";
import Image from "next/image";
import {Plus,RefreshCw,Save,Archive,X} from "lucide-react";
import {MediaPicker} from "@/components/admin-media-picker";
import {categories,placements,type Asset,type Library,type MediaResult,type Slot} from "@/lib/gallery-media";
import {archiveGalleryMedia,listGalleryItems,saveGalleryMedia,selectDraftMedia} from "./actions";

const button="inline-flex min-h-11 items-center justify-center gap-2 rounded border px-3 text-sm font-semibold disabled:opacity-50";
const primary=button+" border-[#10283e] bg-[#10283e] text-white";
const field="mt-1 block min-h-11 w-full min-w-0 rounded border border-slate-300 bg-white px-3";

export function MediaWorkspace({initial}:{initial:MediaResult<Library>}){
  const [library,setLibrary]=useState(initial.ok?initial.data:null);
  const [error,setError]=useState(initial.ok?"":initial.error),[message,setMessage]=useState("");
  const [mode,setMode]=useState<"library"|"draft">("library"),[slot,setSlot]=useState<Slot>("home.hero");
  const [pick,setPick]=useState<Asset|null|undefined>(undefined),[editor,setEditor]=useState<Asset|"new"|null>(null);
  const [busy,setBusy]=useState(false),lock=useRef(false);
  const current=library?.slots.find(s=>s.slot===slot);
  const editing=typeof editor==="object"?editor:null;
  const [preview,setPreview]=useState(""),previewRef=useRef("");
  const formDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(editor)formDialog.current?.showModal();return ()=>{URL.revokeObjectURL(previewRef.current)}},[editor]);
  function closeForm(){setEditor(null);setPreview("");}
  function resetAlerts(){setMessage("");setError("")}
  function openForm(item:Asset|"new"){resetAlerts();setEditor(item)}
  async function run(task?:()=>Promise<MediaResult<unknown>>,success=""){
    if(lock.current)return;
    lock.current=true;setBusy(true);resetAlerts();
    try {
      if(task){const res=await task();if(!res.ok){setError(res.error);return}closeForm();setMessage(success)}
      const fresh=await listGalleryItems();
      if(fresh.ok){setLibrary(fresh.data);setPick(undefined)}
      else {setError(fresh.error);setLibrary(null)}
    }catch{setError("ตรวจสถานะไม่สำเร็จ กรุณาโหลดคลังอีกครั้งก่อนบันทึกซ้ำ")}
    finally{lock.current=false;setBusy(false)}
  }
  const feedback=<>{error&&<p role="alert" className="rounded border border-rose-200 bg-rose-50 p-3 text-rose-900">{error}</p>}
    {message&&<p role="status" className="rounded bg-emerald-50 p-3 text-emerald-900">{message}</p>}</>;
  const actual=current?.asset_id?library?.items.find(a=>a.id===current.asset_id):null;
  const draft=pick===undefined?actual:pick;
  return <div className="mx-auto grid max-w-5xl gap-4 px-4 py-5 sm:px-8">
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap gap-1">
      {(["library","draft"] as const).map(m=><button key={m} aria-pressed={mode===m} disabled={busy} className={mode===m?primary:button}
        onClick={()=>{setMode(m);setPick(undefined);resetAlerts()}}>{m==="library"?"ภาพในคลัง":"ตำแหน่งร่าง"}</button>)}</div>
      <div className="flex gap-2"><button disabled={busy} className={button} title="โหลดคลังอีกครั้ง" aria-label="โหลดคลังอีกครั้ง" onClick={()=>void run()}><RefreshCw size={17}/></button>
        {mode==="library"&&<button disabled={!library||busy} className={primary} onClick={()=>openForm("new")}><Plus size={17}/>เพิ่มภาพ</button>}</div></div>
    {!editor&&feedback}
    {library&&<>
      {mode==="draft"&&current&&<section className="grid min-w-0 gap-3 border-y py-4 sm:grid-cols-2">
        <label className="font-semibold">ตำแหน่งร่าง<select disabled={busy} value={slot} className={field} onChange={e=>{setSlot(e.target.value as Slot);setPick(undefined);resetAlerts()}}>
          {Object.entries(placements).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
        <div className="min-w-0 self-end text-sm"><p className="[overflow-wrap:anywhere]">บันทึกไว้: <b>{actual?.title??"ยังไม่มีภาพ"}</b></p>
          <p className="text-slate-600">ตำแหน่งร่างยังไม่เปลี่ยนหน้าเว็บไซต์</p></div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:col-span-2">
          <button disabled={busy||!draft} className={button} onClick={()=>setPick(null)}>ถอนการเลือก</button>
          <button disabled={busy||pick===undefined||(draft?.id??null)===current.asset_id} className={primary}
            onClick={()=>void run(()=>selectDraftMedia(slot,current.revision,draft?.id??null,draft?.media_revision??null),"บันทึกตำแหน่งร่างแล้ว")}><Save size={16}/>{busy?"กำลังบันทึก…":"บันทึกตำแหน่งร่าง"}</button>
          {pick!==undefined&&<span className="min-w-0 text-sm [overflow-wrap:anywhere]">เลือก: {pick?.title??"ไม่มีภาพ"}</span>}</div></section>}
      <MediaPicker items={library.items} slots={library.slots} choosing={mode==="draft"} selected={mode==="draft"?draft?.id??null:null}
        disabled={busy} onPick={item=>mode==="draft"?setPick(item):openForm(item)}/>
    </>}
    {editor&&<dialog ref={formDialog} aria-labelledby="media-heading" onCancel={e=>{if(busy)e.preventDefault()}} onClose={closeForm}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[min(94%,32rem)] flex-col overflow-hidden rounded-lg border bg-white shadow-xl open:flex backdrop:bg-slate-900/60">
      <div className="flex shrink-0 items-center justify-between px-4 pt-3"><h2 id="media-heading" className="text-xl font-bold">{editing?"แก้ไขภาพ":"เพิ่มภาพ"}</h2>
        <button disabled={busy} onClick={closeForm} aria-label="ปิด" className={button}><X size={16}/></button></div>
      <form className="flex min-h-0 flex-col" onChange={()=>{if(error)setError("")}} onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget);
        const input=e.currentTarget.elements.namedItem("file") as HTMLInputElement;
        if(!input.files?.length)data.delete("file");
        if(editing){data.set("id",editing.id);data.set("revision",String(editing.media_revision))}
        void run(()=>saveGalleryMedia(data),"บันทึกภาพแล้ว")}}>
        <div className="min-h-0 overflow-y-auto overscroll-contain">
        <fieldset disabled={busy} className="grid min-w-0 gap-3 px-4 py-3">
          <label>ชื่อ / คำอธิบายภาพ<input autoFocus name="title" maxLength={240} required defaultValue={editing?.title} className={field}/></label>
          <label>หมวดหมู่<select name="category" defaultValue={editing?.category??"matchday"} className={field}>
            {Object.entries(categories).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
          <label>{editing?"เปลี่ยนไฟล์ (ไม่จำเป็น)":"ไฟล์ภาพ"}<input type="file" accept="image/jpeg,image/png,image/webp" name="file" required={!editing}
            className="block min-h-11 max-w-full text-sm" onChange={e=>{URL.revokeObjectURL(previewRef.current);const f=e.target.files?.[0];
              previewRef.current=f?URL.createObjectURL(f):"";setPreview(previewRef.current)}}/></label>
          {(preview||editing?.thumbnail_url)&&<Image unoptimized width={160} height={96} alt="ภาพตัวอย่าง" src={preview||editing?.thumbnail_url||""} className="h-24 max-w-full rounded object-contain"/>}
          {editing&&<p className="text-sm text-slate-600">เปลี่ยนไฟล์แล้วทุกตำแหน่งที่อ้างภาพนี้จะใช้ภาพใหม่</p>}
          <label>ลำดับใน Gallery<input type="number" name="sort_order" defaultValue={editing?.sort_order??""} className={field}/></label>
          <label><input type="checkbox" name="approved" defaultChecked={editing?.media_state==="ready"} required={editing?.media_state!=="legacy"}/> ยืนยันว่าเป็นภาพที่อนุญาตให้ใช้บนเว็บสาธารณะ</label>
          <label><input type="checkbox" name="is_active" defaultChecked={editing?.is_active}/> แสดงภาพใน Gallery</label>
          <label><input type="checkbox" name="is_featured" defaultChecked={editing?.is_featured}/> ภาพเด่นใน Gallery</label>
          <p className="text-sm text-slate-600">การซ่อนจาก Gallery ไม่ทำให้ลิงก์ภาพเป็นส่วนตัว ห้ามอัปโหลดเอกสารหรือภาพส่วนบุคคลที่ไม่ได้รับอนุญาต</p>
        </fieldset>
        </div>
        <div className="shrink-0 border-t bg-white px-4 py-2">
          {feedback}<div className="flex flex-wrap justify-between gap-2">
            <button disabled={busy} className={primary}><Save size={16}/>{busy?"กำลังบันทึก…":"บันทึกภาพ"}</button>
            {editing&&editing.media_state!=="archived"&&<button disabled={busy} type="button" className={button} onClick={()=>{
              if(window.confirm("เก็บภาพเข้าคลังและหยุดแสดงใน Gallery? ไฟล์เดิมจะไม่ถูกลบ"))
                void run(()=>archiveGalleryMedia(editing.id,editing.media_revision),"เก็บภาพเข้าคลังแล้ว");
            }}><Archive size={16}/>เก็บเข้าคลัง</button>}</div>
        </div>
      </form></dialog>}
  </div>;
}
