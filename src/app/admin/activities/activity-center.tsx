"use client";

import { useRef, useState, type FormEvent } from "react";
import { CalendarDays, Check, ChevronDown, Copy, Link2, LoaderCircle, LockKeyhole, Pencil, Plus, RefreshCw, Save, X } from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { type Activity, activityUrl, bangkok, dateInput } from "@/lib/activities";
import { ActivityDetails, Participants } from "@/components/activity-details";

const button = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-60";
const primary = button+" border-[#102c46] bg-[#102c46] text-white hover:bg-[#1f435e]";
const input = "mt-1.5 block w-full min-w-0 max-w-full appearance-none rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base font-normal";
type Editor = {id:string; row?:Activity};

function DraftForm({editor,busy,cancel,submit}:{editor:Editor;busy:boolean;cancel:()=>void;submit:(fields: Record<string,string>)=>void}) {
  const en = useCopy().locale==="en";
  const {row,id}=editor;
  const [kind,setKind]=useState(row?.kind??"ordinary");
  function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const read = (key:string)=>String(fields.get(key)??"");
    submit({op:row?"edit":"create",id,version:String(row?.version??0),kind,title:read("title"),
      venue:read("venue"),start:read("start"),cutoff:read("cutoff"),year:read("year"),note:read("note")});
  }
  return <form onSubmit={save} className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
    <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm font-semibold sm:grid-cols-2">
      <div className="flex items-center justify-between sm:col-span-2">
        <h2 className="text-lg font-bold">{en?"Activity draft":"ฉบับร่างกิจกรรม"}</h2>
        <button type="button" onClick={cancel} className="grid size-11 place-items-center" aria-label={en?"Cancel":"ยกเลิก"}><X size={20}/></button>
      </div>
      <label className="min-w-0 sm:col-span-2">{en?"Title":"ชื่อกิจกรรม"}<input className={input} required maxLength={100} name="title" defaultValue={row?.title}/></label>
      <label className="min-w-0">{en?"Activity type":"ประเภทกิจกรรม"}
        <select className={input+" appearance-auto"} name="kind" value={kind} onChange={e=>setKind(e.target.value as Activity["kind"])}>
          <option value="ordinary">{en?"Training / friendly":"ซ้อม / กระชับมิตร"}</option>
          <option value="formal">{en?"Age-banded competition":"แข่งขันตามรุ่นอายุ"}</option>
        </select>
      </label>
      {kind==="formal" && <label className="min-w-0">{en?"Reference year (BE)":"ปีอ้างอิงการแข่งขัน (พ.ศ.)"}
        <input className={input} required inputMode="numeric" pattern="2[56][0-9]{2}" maxLength={4} name="year" defaultValue={row?.reference_be??""}/></label>}
      <label className="min-w-0 sm:col-span-2">{en?"Venue":"สนาม / สถานที่"}<input className={input} required name="venue" maxLength={120} defaultValue={row?.venue}/></label>
      <label className="min-w-0">{en?"Start (Bangkok)":"วันและเวลาเริ่ม (ไทย)"}<input className={input} type="datetime-local" required name="start" defaultValue={row?dateInput(row.starts_at):""}/></label>
      <label className="min-w-0">{en?"Cutoff (Bangkok)":"ปิดรับ (ไทย)"}<input className={input} type="datetime-local" required name="cutoff" defaultValue={row?dateInput(row.cutoff):""}/></label>
      <label className="min-w-0 sm:col-span-2">{en?"Note (optional)":"หมายเหตุ (ถ้ามี)"}<textarea name="note" className={input} rows={2} maxLength={360} defaultValue={row?.note}/></label>
      <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
        <button className={button} type="button" onClick={cancel}>{en?"Cancel":"ยกเลิก"}</button>
        <button className={primary}>{busy?<LoaderCircle className="animate-spin" size={17}/>:<Save size={17}/>}{en?"Save draft":"บันทึกร่าง"}</button>
      </div>
    </fieldset>
  </form>;
}

export function ActivityCenter({initial}:{initial:Activity[]|null}) {
  const en=useCopy().locale==="en";
  const [events,setEvents]=useState(initial);
  const [editor,setEditor]=useState<Editor|null>(null);
  const [selected,select]=useState(initial?.[0]?.id);
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const [notice,setNotice]=useState("");
  const [fallback,setFallback]=useState("");
  const [error,setError]=useState("");
  const status=en?{draft:"Draft",open:"Open",closed:"Closed"}:{draft:"ฉบับร่าง",open:"เปิดรับ",closed:"ปิดรับแล้ว"};
  const reset=()=>{ setNotice("");setError("");setFallback(""); };
  const success=en?"Copied":"คัดลอกแล้ว";
  async function copy(text:string) {
    reset();
    try { await navigator.clipboard.writeText(text);setNotice(success); }
    catch { setFallback(text); }
  }
  async function command(values:Record<string,string>) {
    if (lock.current) return;
    lock.current=true;
    setBusy(true);
    reset();
    try {
      const response=await fetch("/admin/activities/command",{method:"POST",redirect:"error",
        headers:{"x-ksw-activity":"1"},body:new URLSearchParams(values)});
      if (response.status===400) {
        setError(en?"Check the title, year and times. Cutoff cannot follow kickoff.":"ตรวจชื่อกิจกรรม ปี และเวลา ปิดรับต้องไม่ช้ากว่าเวลาเริ่ม");
        return;
      }
      if (!response.ok) throw Error();
      const data=await response.json();
      if (values.op==="summary" && typeof data.summary==="string") return await copy(data.summary);
      if (!Array.isArray(data.events)) throw Error();
      setEvents(data.events);
      select(values.id);
      setEditor(null);
      setNotice(en?"Saved":"บันทึกแล้ว");
    } catch {
      setError(en?"Not confirmed. Check cutoff and refresh before retrying.":"ยังยืนยันผลไม่ได้ ตรวจเวลาปิดรับและโหลดข้อมูลล่าสุดก่อนลองใหม่");
    } finally {setBusy(false);lock.current=false;}
  }
  const edit=(row?:Activity)=>{reset();setEditor({id:row?.id??crypto.randomUUID(),row});};
  const feedback = <>
    {notice && <p role="status" className="mb-3 text-sm font-semibold text-emerald-800">{notice}</p>}
    {(error || !events) && <p role="alert" className="mb-3 border-l-2 border-red-700 bg-red-50 p-3 text-sm text-red-900">
      {error || (en?"Could not load activities":"โหลดกิจกรรมไม่ได้")} <button type="button" className="min-h-11 font-bold underline" onClick={()=>location.reload()}>{en?"Refresh":"โหลดข้อมูลล่าสุด"}</button>
    </p>}
    {fallback && <label className="mb-3 block text-sm">{en?"Copy manually":"เลือกข้อความเพื่อคัดลอก"}<textarea readOnly autoFocus onFocus={e=>e.target.select()} className={input} rows={5} value={fallback}/></label>}
  </>;
  return <main className="mx-auto w-full min-w-0 max-w-4xl p-4 sm:p-7">
    <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h1 className="font-bold">{en?"Activities":"กิจกรรมชมรม"}</h1>
      {!editor && <div className="flex gap-2">
        <button className={button} disabled={busy} title={en?"Refresh":"โหลดข้อมูลล่าสุด"} aria-label={en?"Refresh":"โหลดข้อมูลล่าสุด"} onClick={()=>location.reload()}>
          <RefreshCw size={17}/></button>
        {events && <button className={primary} disabled={busy} onClick={()=>edit()}><Plus size={17}/>{en?"New activity":"เพิ่มกิจกรรม"}</button>}
      </div>}
    </header>
    {(editor || !events?.some(event=>event.id===selected)) && feedback}
    {editor ? <DraftForm editor={editor} busy={busy} cancel={()=>{reset();setEditor(null);}} submit={command}/> :
      !events?.length ? events && <div className="grid justify-items-center gap-3 border-y border-slate-200 py-12 text-slate-600">
        <CalendarDays size={32} aria-hidden/>{en?"No activities yet":"ยังไม่มีกิจกรรม"}</div> :
      <div className="grid gap-3">
        {events.map(event=>{
          const {id,version}=event;
          const draft=event.status==="draft";
          const open=selected===id;
          const manage=(op:string)=>command({op,id,version:String(version)});
          return <article key={id} className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
            <button disabled={busy} className="flex w-full items-center justify-between gap-2 p-4 text-left sm:px-6" aria-expanded={open}
              onClick={()=>{reset();select(open?undefined:id);}}>
              <span className="grid min-w-0 gap-1">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className={event.status==="open"?"font-semibold text-emerald-800":draft?"font-semibold text-amber-800":"text-slate-500"}>{status[event.status]}</span>
                  {!open && <span className="text-slate-600">{bangkok(event.starts_at,en)}</span>}
                </span>
                <strong className="text-lg [overflow-wrap:anywhere]">{event.title}</strong>
                {!open && !draft && <span className="text-sm">{en?"Joining":"เข้าร่วม"} {event.joined}</span>}
              </span>
              <ChevronDown size={19} aria-hidden className={"shrink-0 "+(open?"rotate-180":"")}/>
            </button>
            {open && <div className="grid gap-4 border-t border-slate-200 p-4 sm:p-6">
              <div className="grid gap-2">
                <p className="text-sm font-semibold text-[#805b19]">{event.kind==="ordinary"?(en?"Training / friendly":"ซ้อม / กระชับมิตร"):
                  (en?"Age groups · BE ":"แข่งขันตามรุ่นอายุ · พ.ศ. ")+event.reference_be}</p>
                <ActivityDetails event={event} en={en}/>
                {event.note && <p className="whitespace-pre-line text-sm text-slate-600 [overflow-wrap:anywhere]">{event.note}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {draft ? <>
                  <button disabled={busy} className={button} onClick={()=>edit(event)}><Pencil size={16}/>{en?"Edit":"แก้ไข"}</button>
                  <button disabled={busy} className={primary} onClick={()=>manage("publish")}><Check size={16}/>{en?"Publish and open":"เผยแพร่และเปิดรับ"}</button>
                </> : <>
                  <button disabled={busy} className={button} onClick={()=>copy(activityUrl(id))}><Link2 size={16}/>{en?"Copy link":"คัดลอกลิงก์"}</button>
                  <button disabled={busy} className={primary} onClick={()=>command({op:"summary",id})}><Copy size={16}/>{en?"Copy LINE summary":"คัดลอกสรุป LINE"}</button>
                  {event.status==="open" && <button disabled={busy} className={button+" text-red-800 sm:ml-auto"}
                    onClick={()=>{if(confirm(en?"Close now? This cannot be reopened.":"ปิดรับทันที? เมื่อปิดแล้วจะเปิดซ้ำไม่ได้"))void manage("close");}}>
                    <LockKeyhole size={16}/>{en?"Close registration":"ปิดรับ"}</button>}
                </>}
              </div>
              {feedback}
              {!draft && <Participants event={event} en={en}/>}
            </div>}
          </article>;
        })}
      </div>}
  </main>;
}
