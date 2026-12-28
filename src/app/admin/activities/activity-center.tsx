"use client";

import { useRef, useState } from "react";
import { Ban, CalendarDays, Check, ChevronDown, ContactRound, Copy, Link2, LoaderCircle, LockKeyhole, Pencil, Plus, RefreshCw, Send } from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { type Activity, type RosterEntry, activityUrl, bangkok, eventTime, partitionRoster } from "@/lib/activities";
import { ActivityDetails, Participants } from "@/components/activity-details";
import { ActivityForm, type Editor } from "./activity-form";

const button = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-60";
const primary = button+" border-[#102c46] bg-[#102c46] text-white hover:bg-[#1f435e]";
const input = "mt-1.5 block w-full min-w-0 max-w-full appearance-none rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base font-normal";
function FollowUp({rows,en}:{rows:RosterEntry[];en:boolean}) {
  const groups=partitionRoster(rows);
  const labels=en ? {join:"Joined",decline:"Declined",waiting:"Eligible · no reply",unavailable:"Not eligible now · no reply",history:"Inactive · past replies"} :
    {join:"เข้าร่วม",decline:"ไม่เข้าร่วม",waiting:"มีสิทธิ์ · ยังไม่ตอบ",unavailable:"ยังไม่มีสิทธิ์ · ยังไม่ตอบ",history:"ไม่ใช้งาน · คำตอบเดิม"};
  return <section className="min-w-0 text-sm">
    <h3 className="font-bold">{en?"Current members":"สมาชิกปัจจุบัน"} {rows.length-groups.history.length}</h3>
    <p className="my-2 text-xs leading-relaxed text-slate-600">{en?
      "Eligibility is current access, not registration history. Join totals include inactive replies.":
      "สิทธิ์ปัจจุบันไม่ใช่ประวัติการลงทะเบียน ยอดผู้เข้าร่วมรวมคำตอบเดิมของรายชื่อที่ไม่ใช้งาน"}</p>
    {(Object.keys(labels) as (keyof typeof labels)[]).map(key=>{
      const list=groups[key];
      if (key==="history" && !list.length) return null;
      return <details key={key} className="group border-t border-slate-200">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold">
          <ChevronDown size={16} className="shrink-0 group-open:rotate-180"/>{labels[key]}
          <span className="ml-auto tabular-nums">{list.length}</span>
        </summary>
        {!list.length && <p className="pb-2 text-slate-600">{en?"No entries":"ไม่มีรายชื่อ"}</p>}
        <ul className="grid gap-2 pb-3 sm:grid-cols-3">{list.map((r,i)=><li key={i} className="min-w-0 [overflow-wrap:anywhere]">
          <bdi>{r.name}</bdi>
          {!r.active ? " · "+(r.choice==="join"?labels.join:labels.decline) :
            r.choice && !r.eligible && <span className="text-amber-900">{en?" · no current access":" · ไม่มีสิทธิ์ปัจจุบัน"}</span>}
        </li>)}</ul>
      </details>;
    })}
  </section>;
}

export function ActivityCenter({initial}:{initial:Activity[]|null}) {
  const en=useCopy().locale==="en";
  const [events,setEvents]=useState(initial);
  const [roster,setRoster]=useState<RosterEntry[]|null>(null);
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
    setRoster(null);
    reset();
    try {
      const response=await fetch("/admin/activities/command",{method:"POST",redirect:"error",
        headers:{"x-ksw-activity":"1"},body:new URLSearchParams(values)});
      if (response.status===400) {
        setError(en?"Check dates, map and title. Omit contact information.":"ตรวจวันที่ แผนที่ และชื่อกิจกรรม ไม่ใส่ข้อมูลติดต่อ");
        return;
      }
      if (!response.ok) throw Error();
      const data=await response.json();
      if (values.op==="roster" && Array.isArray(data.roster) && data.event?.id===values.id) {
        setEvents(current=>current?.map(row=>row.id===values.id ? data.event : row) ?? null);
        setRoster(data.roster);
        return;
      }
      if ((values.op==="summary" || values.op==="invite") && typeof data.summary==="string") return await copy(data.summary);
      if (!Array.isArray(data.events)) throw Error();
      setEvents(data.events);
      select(values.id);
      setEditor(null);
      setNotice(values.op==="amend" || values.op==="cancel" ?
        (en?"Saved. Please share the update in LINE.":"บันทึกแล้ว โปรดแจ้งการเปลี่ยนแปลงใน LINE") : (en?"Saved":"บันทึกแล้ว"));
    } catch {
      setError(en?"Not confirmed. Check cutoff and refresh before retrying.":"ยังยืนยันผลไม่ได้ ตรวจเวลาปิดรับและโหลดข้อมูลล่าสุดก่อนลองใหม่");
    } finally {setBusy(false);lock.current=false;}
  }
  const edit=(row?:Activity)=>{reset();setRoster(null);setEditor({id:row?.id??crypto.randomUUID(),row});window.scrollTo({top:0,behavior:"instant"});};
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
    {!editor && !events?.some(event=>event.id===selected) && feedback}
    {editor ? <ActivityForm feedback={feedback} editor={editor} busy={busy} cancel={()=>{reset();setEditor(null);}} submit={command}/> :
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
              onClick={()=>{reset();setRoster(null);select(open?undefined:id);}}>
              <span className="grid min-w-0 gap-1">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className={event.canceled_at?"font-bold text-red-800":event.status==="open"?"font-semibold text-emerald-800":draft?"font-semibold text-amber-800":"text-slate-500"}>{event.canceled_at?(en?"Canceled":"ยกเลิกกิจกรรมแล้ว"):status[event.status]}</span>
                  {!open && <span className="text-slate-600">{eventTime(event,en)}</span>}
                </span>
                <strong className="text-lg [overflow-wrap:anywhere]">{event.title}</strong>
                {!open && !draft && <span className="text-sm">{en?"Joining":"เข้าร่วม"} {event.joined}</span>}
              </span>
              <ChevronDown size={19} aria-hidden className={"shrink-0 "+(open?"rotate-180":"")}/>
            </button>
            {open && <div className="grid gap-4 border-t border-slate-200 p-4 sm:p-6">
              <div className="grid gap-2">
                <p className="text-sm font-semibold text-[#805b19]">{event.kind==="ordinary"?(en?"Ordinary activity":"กิจกรรมทั่วไป"):
                  (en?"Age groups · BE ":"แข่งขันตามรุ่นอายุ · พ.ศ. ")+event.reference_be}</p>
                <ActivityDetails event={event} en={en}/>
                <p className="text-xs text-slate-600">{en?"Cutoff":"ปิดรับ"} {bangkok(event.cutoff,en)}</p>
                {event.note && <p className="whitespace-pre-line text-sm text-slate-600 [overflow-wrap:anywhere]">{event.note}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {draft ? <>
                  <button disabled={busy} className={button} onClick={()=>edit(event)}><Pencil size={16}/>{en?"Edit":"แก้ไข"}</button>
                  <button disabled={busy} className={primary} onClick={()=>manage("publish")}><Check size={16}/>{en?"Publish and open":"เผยแพร่และเปิดรับ"}</button>
                </> : <>
                  <button disabled={busy} className={primary} onClick={()=>command({op:"invite",id})}><Send size={16}/>
                    {event.canceled_at?(en?"Copy cancellation":"คัดลอกประกาศยกเลิก"):event.status==="closed"?(en?"Copy details":"คัดลอกรายละเอียด"):(en?"Copy invitation":"คัดลอกคำเชิญ")}</button>
                  <button disabled={busy} className={button} onClick={()=>command({op:"summary",id})}><Copy size={16}/>{en?"Copy LINE summary":"คัดลอกสรุป LINE"}</button>
                  <button disabled={busy} className={button} onClick={()=>copy(activityUrl(id))}><Link2 size={16}/>{en?"Copy link":"คัดลอกลิงก์"}</button>
                </>}
              </div>
              {busy && <LoaderCircle size={18} className="animate-spin"/>}
              {feedback}
              {!draft && <>
                <button className={button} disabled={busy} aria-expanded={!!roster}
                  onClick={()=>roster?setRoster(null):manage("roster")}>
                  <ContactRound size={17}/>{en?"Follow-up by status":"ติดตามรายชื่อตามสถานะ"}
                  <ChevronDown size={16} className={roster?"rotate-180":""}/>
                </button>
                {roster && <FollowUp rows={roster} en={en}/>}
                <Participants event={event} en={en}/>
                {!event.canceled_at && <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                  <button disabled={busy} className={button} onClick={()=>edit(event)}><Pencil size={16}/>{en?"Edit details":"แก้ไขรายละเอียด"}</button>
                  {event.status==="open" && <button disabled={busy} className={button}
                    onClick={()=>{if(confirm(en?"Close now? This cannot be reopened.":"ปิดรับทันที? เมื่อปิดแล้วจะเปิดซ้ำไม่ได้"))void manage("close");}}>
                    <LockKeyhole size={16}/>{en?"Close registration":"ปิดรับ"}</button>}
                  <button disabled={busy} className={button+" text-red-800 sm:ml-auto"}
                    onClick={()=>{if(confirm(en?"Cancel this event permanently? Existing replies will be retained.":"ยกเลิกกิจกรรมนี้ถาวร? จะเก็บคำตอบเดิมไว้และไม่สามารถเปิดอีกครั้งได้"))void manage("cancel");}}>
                    <Ban size={16}/>{en?"Cancel event":"ยกเลิกกิจกรรม"}</button>
                </div>}
              </>}
            </div>}
          </article>;
        })}
      </div>}
  </main>;
}
