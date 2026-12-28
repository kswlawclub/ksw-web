"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Ban, Check, ChevronDown, ContactRound, Copy, Link2, LoaderCircle, LockKeyhole, Pencil, Plus, RefreshCw, Send } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { RegistrationStatus } from "@/components/activity-card";
import { registration } from "@/lib/activity-index";
import { ActivityList, rememberList } from "./activity-list";
import { useCopy } from "@/i18n/admin-client";
import { type Activity, type RosterEntry, activityUrl, bangkok, partitionRoster } from "@/lib/activities";
import { ActivityDetails, Participants } from "@/components/activity-details";
import { ActivityForm, type Editor } from "./activity-form";

const button = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-60";
const primary = button+" border-[#102c46] bg-[#102c46] text-white hover:bg-[#1f435e]";
const input = "mt-1.5 block w-full min-w-0 max-w-full appearance-none rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base font-normal";

type CopyAction = "invite" | "summary" | "link";

function sendCommand(values:Record<string,string>, signal?:AbortSignal) {
  return fetch("/admin/activities/command",{
    method:"POST",redirect:"error",signal,
    headers:{"x-ksw-activity":"1"},body:new URLSearchParams(values),
  });
}

function ActivityCopy({event,en,busy}:{event:Activity;en:boolean;busy:boolean}) {
  const [pending,setPending]=useState<CopyAction|null>(null);
  const [copied,setCopied]=useState<CopyAction|null>(null);
  const [fallback,setFallback]=useState<{text:string}|null>(null);
  const manual=useRef<HTMLTextAreaElement>(null);
  const [failed,setFailed]=useState(false);
  const current=useRef<AbortController|null>(null);
  const timer=useRef<number|undefined>(undefined);
  useEffect(()=>()=>{
    current.current?.abort();
    window.clearTimeout(timer.current);
  },[]);

  // A missing clipboard can fail synchronously, reusing the previous textarea.
  useEffect(()=>{
    if (fallback) {
      manual.current?.focus();
      manual.current?.select();
    }
  },[fallback]);

  async function copy(action:CopyAction) {
    if (busy || current.current) return;
    const task=new AbortController();
    current.current=task;
    window.clearTimeout(timer.current);
    setCopied(null);
    setFailed(false);
    setFallback(null);
    setPending(action);
    let text="";
    try {
      if (action==="link") text=activityUrl(event.id);
      else {
        const response=await sendCommand({op:action,id:event.id},task.signal);
        if (!response.ok) throw Error();
        const data=await response.json();
        if (!data?.summary || typeof data.summary!=="string") throw Error();
        text=data.summary;
      }
      if (task.signal.aborted) return;
      await navigator.clipboard.writeText(text);
      if (task.signal.aborted) return;
      setCopied(action);
      timer.current=window.setTimeout(()=>setCopied(null),2500);
    } catch {
      if (!task.signal.aborted) {
        if (text) setFallback({text});
        else setFailed(true);
      }
    } finally {
      current.current=null;
      if (!task.signal.aborted) setPending(null);
    }
  }

  const actions = [
    {key:"invite",Icon:Send,label:event.canceled_at ? (en?"Copy cancellation":"คัดลอกประกาศยกเลิก") :
      registration(event)!=="open" ? (en?"Copy details":"คัดลอกรายละเอียด") : (en?"Copy invitation":"คัดลอกคำเชิญ")},
    {key:"summary",Icon:Copy,label:en?"Copy LINE summary":"คัดลอกสรุป LINE"},
    {key:"link",Icon:Link2,label:en?"Copy link":"คัดลอกลิงก์"},
  ] as const;
  const done=en?"Copied":"คัดลอกแล้ว";
  const working=en?"Copying…":"กำลังคัดลอก…";
  return <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
    {actions.map(({key,Icon,label})=>{
      const waiting=pending===key, success=copied===key;
      const tone=success?"border-emerald-800 bg-emerald-800 text-white":
        key==="invite"?"border-[#102c46] bg-[#102c46] text-white":"border-slate-300 bg-white";
      return <button type="button" key={key} onClick={()=>copy(key)} disabled={busy}
        aria-label={label} aria-disabled={!!pending} aria-busy={waiting}
        className={"grid min-h-11 min-w-0 place-items-center rounded-md border px-1.5 py-2 text-sm font-semibold active:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-2 "+
          (key==="invite"?"col-span-2 sm:col-span-1 ":"")+tone}>
        {/* Size to the longest state so even a wrapped English label stays put. */}
        {([[Icon,label,!waiting&&!success],[LoaderCircle,working,waiting],[Check,done,success]] as const).map(([Glyph,text,visible])=>
          <span key={text} aria-hidden="true" className={"col-start-1 row-start-1 flex items-center justify-center gap-1 "+(visible?"":"invisible")}>
            <Glyph size={16} className={"shrink-0 "+(Glyph===LoaderCircle?"animate-spin":"")}/>{text}
          </span>)}
      </button>;
    })}
    <span className="sr-only" role="status">{pending?working:copied?done:""}</span>
    {failed && <p className="col-span-full text-sm text-red-800" role="alert">
      {en?"Could not load the latest text. Try again.":"โหลดข้อความล่าสุดไม่ได้ กรุณาลองอีกครั้ง"}</p>}
    {fallback && <label className="col-span-full text-sm" role="alert">
      {en?"Clipboard unavailable. Copy manually.":"คัดลอกอัตโนมัติไม่ได้ เลือกข้อความเพื่อคัดลอก"}
      <textarea readOnly ref={manual} onFocus={e=>e.target.select()} className={input} rows={5} value={fallback.text}/>
    </label>}
  </div>;
}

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
  const params = useSearchParams();
  const ids = params.getAll("id");
  // Resolve only an exact single key in the guarded snapshot. Never use query
  // input for a command, redirect, or fallback selection.
  const event = ids.length === 1 ? events?.find(row => row.id === ids[0]) : undefined;
  const detail = ids.length > 0;
  const heading = useRef<HTMLHeadingElement>(null);
  const savedEdit = useRef(false);
  const dirty = useRef(false);
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const reset=()=>{ setNotice("");setError(""); };
  const discard = en ? "Discard unsaved changes?" : "ออกโดยไม่บันทึกการแก้ไข?";

  useLayoutEffect(() => {
    if (!detail && !editor) return;
    window.scrollTo({top:0,behavior:"instant"});
    heading.current?.focus({preventScroll:true});
  }, [detail, event?.id, editor]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current || lock.current) { e.preventDefault(); e.returnValue = true; }
    };
    const pop = () => {
      if (savedEdit.current) { savedEdit.current=false; return; }
      if (lock.current && event && !editor) {
        history.pushState({fromActivityList:true}, "", "?id=" + event.id);
        return;
      }
      if (editor) {
        if (lock.current || (dirty.current && !confirm(discard))) {
          history.pushState({activityEditor:true}, "");
          return;
        }
        dirty.current=false;
        setEditor(null);
      }
      setRoster(null);
      reset();
    };
    window.addEventListener("popstate",pop);
    window.addEventListener("beforeunload",warn);
    return () => {
      window.removeEventListener("popstate",pop);
      window.removeEventListener("beforeunload",warn);
    };
  },[editor,discard,event]);

  function open(id: string) {
    reset();
    setRoster(null);
    rememberList(id);
    history.pushState({fromActivityList:true}, "", "?id=" + id);
  }

  function back() {
    if (history.state?.fromActivityList) history.back();
    else {
      reset();
      setRoster(null);
      history.replaceState(null, "", "/admin/activities");
    }
  }

  function edit(row?: Activity) {
    reset();
    setRoster(null);
    if (!row) rememberList("new");
    // Back exits the editor before it can change the selected activity.
    history.pushState({activityEditor:true}, "");
    dirty.current=false;
    setEditor({id:row?.id??crypto.randomUUID(),row});
  }

  async function command(values:Record<string,string>) {
    if (lock.current) return;
    lock.current=true;
    setBusy(true);
    setRoster(null);
    reset();
    try {
      const response=await sendCommand(values);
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
      if (!Array.isArray(data.events)) throw Error();
      setEvents(data.events);
      if (editor) {
        dirty.current=false;
        setEditor(null);
        if (editor.row) {
          savedEdit.current=true;
          history.back();
        } else {
          history.replaceState({fromActivityList:true}, "", "?id=" + values.id);
        }
      }
      setNotice(values.op==="amend" || values.op==="cancel" ?
        (en?"Saved. Please share the update in LINE.":"บันทึกแล้ว โปรดแจ้งการเปลี่ยนแปลงใน LINE") : (en?"Saved":"บันทึกแล้ว"));
    } catch {
      setError(en?"Not confirmed. Check cutoff and refresh before retrying.":"ยังยืนยันผลไม่ได้ ตรวจเวลาปิดรับและโหลดข้อมูลล่าสุดก่อนลองใหม่");
    } finally {setBusy(false);lock.current=false;}
  }
  const feedback = <>
    {notice && <p role="status" className="mb-3 text-sm font-semibold text-emerald-800">{notice}</p>}
    {(error || !events) && <p role="alert" className="mb-3 border-l-2 border-red-700 bg-red-50 p-3 text-sm text-red-900">
      {error || (en?"Could not load activities":"โหลดกิจกรรมไม่ได้")} <button type="button" className="min-h-11 font-bold underline" onClick={()=>location.reload()}>{en?"Refresh":"โหลดข้อมูลล่าสุด"}</button>
    </p>}

  </>;
  const id = event?.id;
  const draft = event?.status==="draft";
  const manage = (op:string) => event && command({op,id:event.id,version:String(event.version)});
  return <main className="mx-auto w-full min-w-0 max-w-4xl p-4 sm:p-7">
    <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
      {detail && !editor ? <button type="button" className="flex min-h-11 items-center gap-2 text-sm font-semibold text-[#245677]"
          onClick={back} disabled={busy}><ArrowLeft size={17}/>{en?"All activities":"กลับไปรายการ"}</button> :
        <h1 tabIndex={-1} ref={heading} className="text-lg font-bold outline-none">{en?"Activities":"กิจกรรมชมรม"}</h1>}
      {!editor && <div className="flex gap-2">
        <button className={button} disabled={busy} title={en?"Refresh":"โหลดข้อมูลล่าสุด"} aria-label={en?"Refresh":"โหลดข้อมูลล่าสุด"} onClick={()=>location.reload()}>
          <RefreshCw size={17}/></button>
        {events && !detail && <button id="activity-new" className={primary} disabled={busy} onClick={()=>edit()}><Plus size={17}/>{en?"New activity":"เพิ่มกิจกรรม"}</button>}
      </div>}
    </header>
    {editor ? <div onChangeCapture={()=>{dirty.current=true;}} onClickCapture={e=>{
      if ((e.target as Element).closest("button[aria-pressed]")) dirty.current=true;
    }}>
      <ActivityForm feedback={feedback} editor={editor} busy={busy} cancel={()=>history.back()} submit={command}/>
    </div> : !events ? feedback : !detail ? <ActivityList events={events} en={en} open={open}/> :
      !event ? <p role="alert">{en?"Activity not found":"ไม่พบกิจกรรมนี้"}</p> :
      <article key={id} className="grid min-w-0 gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
        <div className="grid gap-1">
          <span className="text-sm"><RegistrationStatus event={event} en={en}/></span>
          <h1 ref={heading} tabIndex={-1} className="text-xl font-bold outline-none [overflow-wrap:anywhere]">{event.title}</h1>
        </div>
        <div className="grid gap-2">
          <p className="text-sm font-semibold text-[#805b19]">{event.kind==="ordinary"?(en?"Ordinary activity":"กิจกรรมทั่วไป"):
            (en?"Age groups · BE ":"แข่งขันตามรุ่นอายุ · พ.ศ. ")+event.reference_be}</p>
          <ActivityDetails event={event} en={en}/>
          <p className="text-xs text-slate-600">{en?"Cutoff":"ปิดรับ"} {bangkok(event.cutoff,en)}</p>
          {event.note && <p className="whitespace-pre-line text-sm text-slate-600 [overflow-wrap:anywhere]">{event.note}</p>}
        </div>
        {draft ? <div className="flex flex-wrap gap-2">
          <button disabled={busy} className={button} onClick={()=>edit(event)}><Pencil size={16}/>{en?"Edit":"แก้ไข"}</button>
          <button disabled={busy} className={primary} onClick={()=>manage("publish")}><Check size={16}/>{en?"Publish and open":"เผยแพร่และเปิดรับ"}</button>
        </div> : <ActivityCopy key={event.id+":"+event.version} event={event} en={en} busy={busy}/>}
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
            {registration(event)==="open" && <button disabled={busy} className={button}
              onClick={()=>{if(confirm(en?"Close now? This cannot be reopened.":"ปิดรับทันที? เมื่อปิดแล้วจะเปิดซ้ำไม่ได้"))void manage("close");}}>
              <LockKeyhole size={16}/>{en?"Close registration":"ปิดรับ"}</button>}
            <button disabled={busy} className={button+" text-red-800 sm:ml-auto"}
              onClick={()=>{if(confirm(en?"Cancel this event permanently? Existing replies will be retained.":"ยกเลิกกิจกรรมนี้ถาวร? จะเก็บคำตอบเดิมไว้และไม่สามารถเปิดอีกครั้งได้"))void manage("cancel");}}>
              <Ban size={16}/>{en?"Cancel event":"ยกเลิกกิจกรรม"}</button>
          </div>}
        </>}
      </article>}
  </main>;
}
