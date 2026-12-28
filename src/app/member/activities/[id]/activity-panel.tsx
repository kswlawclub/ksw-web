"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Check, LoaderCircle, RefreshCw, X } from "lucide-react";
import { useRef, useState } from "react";
import { ActivityDetails, Participants } from "@/components/activity-details";
import { type Activity, type Answer, bangkok } from "@/lib/activities";

const options = { join:"เข้าร่วม", decline:"ไม่เข้าร่วม" };

export function ActivityPanel({initial, stamp}:{initial:Activity;stamp:string}) {
  const [saved,setSaved] = useState({event:initial,stamp});
  const [sending,setSending] = useState<Answer | null>(null);
  const [notice,setNotice] = useState<"saved"|"error"|null>(null);
  const lock = useRef(false);
  const {event} = saved;
  const choice = event.mine?.choice;
  const closed = event.status==="closed";
  async function answer(next: Answer) {
    if (lock.current || closed || notice==="error" || next===choice) return;
    lock.current=true;
    setSending(next);
    setNotice(null);
    try {
      const res=await fetch("/api/member/activities/"+event.id,{
        method:"POST", headers:{"x-ksw-activity":"1"}, redirect:"error",
        body:new URLSearchParams({choice:next,revision:String(event.version),version:String(event.mine?.version??0),stamp:saved.stamp}),
      });
      const data=res.ok && await res.json();
      if (!data?.stamp || data.event?.id!==event.id || data.event?.mine?.choice!==next) throw Error();
      setSaved(data);
      setNotice("saved");
    } catch { setNotice("error"); }
    finally { lock.current=false; setSending(null); }
  }
  return <main lang="th" className="ksw-navigation-type w-full min-w-0 flex-1 bg-white text-[#102c46]">
    <header className="border-b-[3px] border-[#c8a150] bg-[#102c46] text-white">
      <div className="mx-auto max-w-3xl px-4 pb-5 pt-2 sm:px-8 sm:py-7">
        <div className="mb-3 flex items-center justify-between">
          <Link prefetch={false} href="/member/hub" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#f4d58a]">
            <ArrowLeft size={17} aria-hidden/>ศูนย์สมาชิก</Link>
          <Image unoptimized src="/team-logos/ksw-lc.webp" width={46} height={46} alt="KSW L.C." className="size-11 object-contain" />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-[#f4d58a]">
          <span>{event.kind==="formal" ? "แข่งขันตามรุ่นอายุ · พ.ศ. "+event.reference_be : "กิจกรรมทั่วไป"}</span>
          <span className={event.canceled_at?"rounded bg-red-100 px-2 py-1 text-red-900":"border-l border-white/40 pl-3 text-white"}>
            {event.canceled_at?"ยกเลิกกิจกรรมแล้ว":closed?"ปิดรับแล้ว":"เปิดรับ"}</span>
        </div>
        <h1 className="mb-4 mt-2 text-2xl font-bold leading-snug [overflow-wrap:anywhere] sm:text-3xl">{event.title}</h1>
        <ActivityDetails event={event}/>
      </div>
    </header>
    <div className="mx-auto max-w-3xl px-4 py-5 sm:px-8 sm:py-7">
      <section aria-label="การตอบรับ" className="mb-6">
        <p role="status" className="mb-3 font-semibold">
          {notice==="error" ? "ยังยืนยันผลไม่ได้ กรุณาโหลดข้อมูลล่าสุด" :
           sending ? "กำลังบันทึก…" : (notice==="saved"?"บันทึกแล้ว":event.canceled_at?"คำตอบก่อนยกเลิก":"คำตอบของคุณ")+" · "+(choice?options[choice]:"ยังไม่ตอบ")}
        </p>
        {!closed && notice!=="error" && <div className="grid grid-cols-2 gap-2 sm:gap-3">
          {(["join","decline"] as const).map(key=>{
            const Icon=sending===key ? LoaderCircle : key==="join"?Check:X;
            return <button key={key} type="button" aria-pressed={choice===key} disabled={!!sending}
              onClick={()=>answer(key)} className={"flex min-h-13 items-center justify-center gap-2 rounded-md border font-bold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-70 "+
                (choice===key?"border-emerald-800 bg-emerald-800 text-white":!choice&&key==="join"?"border-[#102c46] bg-[#102c46] text-white":"border-slate-300 bg-white text-[#102c46]")}>
              <Icon size={20} aria-hidden className={sending===key?"animate-spin":""}/>{options[key]}</button>;
          })}
        </div>}
        {!event.canceled_at && <p className="mt-2 text-xs text-slate-600">ปิดรับ {bangkok(event.cutoff)} น. (ไทย)</p>}
        {event.note && <p className="mt-4 whitespace-pre-line border-l-2 border-[#c8a150] bg-[#fcf8ed] px-3 py-2.5 text-sm [overflow-wrap:anywhere]">{event.note}</p>}
      </section>
      <Participants event={event}/>
      <div className="mt-3 flex flex-wrap items-center justify-between text-xs text-slate-600">
        <time dateTime={event.as_of}>ข้อมูล ณ {bangkok(event.as_of)} น.</time>
        <button type="button" disabled={!!sending} onClick={()=>location.reload()} className="inline-flex min-h-11 items-center gap-1 font-semibold text-[#245677]">
          <RefreshCw size={14} aria-hidden/>โหลดข้อมูลล่าสุด</button>
      </div>
    </div>
  </main>;
}
