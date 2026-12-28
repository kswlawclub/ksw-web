import { CalendarDays, Navigation, MapPin, UsersRound } from "lucide-react";
import { type Activity, bandLabel, bangkok, eventTime } from "@/lib/activities";

export function ActivityDetails({event, en=false}:{event:Activity; en?:boolean}) {
  return <div className="grid min-w-0 gap-2 text-sm [overflow-wrap:anywhere]">
    <p className="flex items-start gap-2 text-base font-bold"><CalendarDays aria-hidden size={18} className="shrink-0"/>
      {eventTime(event,en)} {en ? "ICT" : "น."}</p>
    <p className="flex items-start gap-2"><MapPin aria-hidden size={18} className="shrink-0"/>{event.venue}</p>
    {event.map_url && <a href={event.map_url} target="_blank" rel="noopener noreferrer"
      className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md border border-current px-3 font-semibold">
      <Navigation aria-hidden size={16}/>{en?"Open map":"เปิดแผนที่"}</a>}
    {event.edited_at && <p className="border-l-2 border-[#c8a150] pl-2">
      {en?"Details changed":"รายละเอียดเปลี่ยนแปลง"} · {bangkok(event.edited_at,en)}
    </p>}
  </div>;
}

export function Participants({event, en=false}:{event:Activity; en?:boolean}) {
  return <section className="min-w-0 text-[#102c46]">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
      <h2 className="flex items-center gap-2 font-bold"><UsersRound aria-hidden size={20}/>
        {en ? "Joining" : "ผู้เข้าร่วม"} <span className="rounded-full bg-[#102c46] px-2.5 py-0.5 text-sm tabular-nums text-white">{event.joined}</span>
      </h2>
      {event.declined!==undefined && <p className="text-sm text-slate-600">{en ? "Not joining" : "ไม่เข้าร่วม"} {event.declined}
        {" · "}{en ? "No reply (eligible now)" : "ยังไม่ตอบ (มีสิทธิ์ปัจจุบัน)"} {event.unanswered}</p>}
    </div>
    {!!event.review && <p className="mt-2 text-sm text-amber-900">
      {en ? "Check inactive entries (names hidden)" : "ตรวจสอบรายชื่อที่ไม่ใช้งาน (ซ่อนชื่อ)"}: {event.review}
    </p>}
    {!event.joined && <p className="py-5 text-center text-sm text-slate-600">{en ? "No one has joined yet" : "ยังไม่มีผู้เข้าร่วม"}</p>}
    {event.groups.map(({band,names})=><div key={band??"other"} className="border-b border-slate-200 py-3 last:border-0">
      {event.kind==="formal" && <h3 className={"mb-2 flex items-center gap-2 text-sm font-bold "+(band?"text-[#805b19]":"text-red-800")}>
        {bandLabel(band,en)} <span className="font-medium">({names.length})</span>
      </h3>}
      <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-3">
        {names.map((name,i)=><li key={i} className="flex min-w-0 gap-2"><span className="text-slate-500 tabular-nums">{i+1}.</span>
          <bdi className="min-w-0 [overflow-wrap:anywhere]">{name}</bdi></li>)}
      </ul>
    </div>)}
  </section>;
}
