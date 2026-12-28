import { Ban, CheckCircle2, ChevronRight, CircleDashed, MapPin, Trophy, UsersRound, XCircle } from "lucide-react";
import { type Activity, bangkok } from "@/lib/activities";
import { registration } from "@/lib/activity-index";

const states = {
  open: ["เปิดรับ", "Open", "text-emerald-800"],
  closed: ["ปิดรับแล้ว", "Closed", "text-slate-600"],
  elapsed: ["หมดเวลาลงชื่อ", "Cutoff passed", "text-slate-600"],
  draft: ["ฉบับร่าง", "Draft", "text-amber-800"],
  canceled: ["ยกเลิกกิจกรรมแล้ว", "Canceled", "text-red-800"],
} as const;

export function RegistrationStatus({event, en = false}: {event: Activity; en?: boolean}) {
  const key = registration(event);
  const [th, english, tone] = states[key];
  return <span className={"inline-flex items-center gap-1.5 font-semibold " + tone}>
    {key === "canceled" ? <Ban size={14} aria-hidden/> : <span className="size-1.5 rounded-full bg-current" aria-hidden/>}
    {en ? english : th}
  </span>;
}

function PersonalAnswer({event}: {event: Activity}) {
  const choice = event.mine?.choice;
  const [Icon, text, tone] = choice === "join" ? [CheckCircle2, "เข้าร่วม", "text-emerald-800"] as const :
    choice === "decline" ? [XCircle, "ไม่เข้าร่วม", "text-red-800"] as const :
    [CircleDashed, "ยังไม่ตอบ", "text-amber-800"] as const;
  return <span className={"inline-flex items-center gap-1.5 font-semibold " + tone}>
    <Icon size={16} aria-hidden/><span className="sr-only">คำตอบของฉัน: </span>{text}
  </span>;
}

const markers = ["th-TH", "en-GB"].map(locale => new Intl.DateTimeFormat(locale, {
  timeZone: "Asia/Bangkok", day: "numeric", month: "short",
}));

export const activityCard = "group flex w-full min-w-0 items-start gap-3 rounded-lg border border-[#d9e1e8] bg-white p-3 text-left text-[#102c46] shadow-sm hover:border-[#b28a3c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#926a21] sm:gap-4 sm:p-4";

export function ActivityCardContent({event, admin = false, en = false}: {
  event: Activity; admin?: boolean; en?: boolean;
}) {
  const formal = event.kind === "formal";
  const Icon = formal ? Trophy : UsersRound;
  const parts = markers[Number(en)].formatToParts(new Date(event.starts_at));
  const place = event.venue?.trim();
  return <>
    <span aria-hidden className="grid w-11 shrink-0 justify-items-center rounded-md border-t-[3px] border-[#c39b4a] bg-[#f8f4eb] py-1.5 sm:w-13">
      <span className="text-xl font-bold leading-tight tabular-nums">{parts.find(p => p.type === "day")?.value}</span>
      <span className="text-xs font-semibold text-[#805b19]">{parts.find(p => p.type === "month")?.value}</span>
    </span>
    <span className="flex min-w-0 flex-1 flex-col self-stretch [overflow-wrap:anywhere]">
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs leading-5">
        <span className="inline-flex items-center gap-1 font-semibold text-[#805b19]">
          <Icon size={15} aria-hidden/>{formal ? (en ? "Age groups" : "แข่งขันตามรุ่น") : (en ? "General" : "กิจกรรมทั่วไป")}
        </span>
        <RegistrationStatus event={event} en={en}/>
      </span>
      <strong className="my-1 text-base leading-snug sm:text-lg">{event.title}</strong>
      <span className="text-sm leading-relaxed tabular-nums text-slate-700">
        <span className="inline-block">{bangkok(event.starts_at, en)}{!event.ends_at && (en ? "\u00a0ICT" : "\u00a0น.")}</span>
        {event.ends_at && <> – <span className="inline-block">{bangkok(event.ends_at, en)}{en ? "\u00a0ICT" : "\u00a0น."}</span></>}
      </span>
      {place && place !== "ไม่ระบุสถานที่" && <span className="mt-0.5 flex items-start gap-1 text-sm text-slate-600">
        <MapPin size={14} aria-hidden className="mt-0.5 shrink-0"/>{place}
      </span>}
      <span className="grow"/>
      <span className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-100 pt-2 text-sm">
        {!admin && <PersonalAnswer event={event}/>}
        <span className="text-slate-600">{en ? "Joining" : "ผู้เข้าร่วม"} {event.joined}{!en && " คน"}</span>
        <span className="ml-auto inline-flex items-center gap-1 font-semibold text-[#245677] group-hover:underline">
          {admin && (en ? "Manage" : "จัดการ")}<ChevronRight size={17} aria-hidden/>
        </span>
      </span>
    </span>
  </>;
}
