import { useState, type FormEvent, type ReactNode } from "react";
import { Check, LoaderCircle, MapPinned, Save, Trophy, UsersRound, X } from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { type Activity, bangkok, dateInput, mapPin, mapSearch, privateText } from "@/lib/activities";

const input = "mt-1 block min-h-11 w-full min-w-0 max-w-full appearance-none rounded-md border border-slate-300 bg-white px-3 py-2 text-base font-normal";
export type Editor = {id:string; row?:Activity};

type FormProps = {
  editor: Editor;
  busy: boolean;
  cancel: ()=>void;
  submit: (fields:Record<string,string>)=>void;
  feedback: ReactNode;
};

export function ActivityForm({editor,busy,cancel,submit,feedback}:FormProps) {
  const en = useCopy().locale==="en";
  const {row,id}=editor;
  const published = row && row.status!=="draft";
  const [kind,setKind]=useState(row?.kind??"ordinary");
  const [start,setStart]=useState(row?dateInput(row.starts_at):"");
  const [year,setYear]=useState(row?.reference_be?.toString());
  const [venue,setVenue]=useState(row?.venue??"");
  const [map,setMap]=useState(row?.map_url??"");
  const pinError = !!map.trim() && !mapPin(map.trim());
  const search = venue.trim() && !privateText.test(venue);
  const modes = [
    {key:"ordinary",Icon:UsersRound,label:en?"Ordinary":"กิจกรรมทั่วไป",info:en?"One list":"ไม่แบ่งรุ่นอายุ"},
    {key:"formal",Icon:Trophy,label:en?"Competition":"แข่งขัน",info:en?"Age groups":"แบ่งรุ่นอายุ"},
  ] as const;

  function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pinError) return;
    const fields = new FormData(e.currentTarget);
    const read = (key:string)=>String(fields.get(key)??"");
    const details = {id,version:String(row?.version??0),title:read("title"),venue,map,start,end:read("end"),note:read("note")};
    submit(published ? {...details,op:"amend"} :
      {...details,op:row?"edit":"create",kind,cutoff:read("cutoff"),year:read("year")});
  }

  return <form onSubmit={save} className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 pb-4 pt-2 sm:px-6 sm:py-4">
    <fieldset disabled={busy} className="grid min-w-0 gap-x-4 gap-y-3 text-sm font-semibold sm:grid-cols-2">
      <div className="flex items-center justify-between sm:col-span-2">
        <h2 className="text-lg font-bold">{published?(en?"Edit details":"แก้ไขรายละเอียด"):(en?"Activity draft":"ฉบับร่างกิจกรรม")}</h2>
        <button type="button" onClick={cancel} className="grid size-11 place-items-center" aria-label={en?"Back":"ย้อนกลับ"}><X size={20}/></button>
      </div>
      {published ? <div className="space-y-1 border-l-2 border-[#b58938] bg-[#fcf8ed] px-3 py-2 sm:col-span-2">
        <p>{modes[kind==="formal"?1:0].label} {row.reference_be && (en?"BE ":"พ.ศ. ")+row.reference_be} · {en?"Cutoff":"ปิดรับ"} {bangkok(row.cutoff,en)}</p>
        <p className="font-normal">{en?"Replies stay unchanged. Share important changes in LINE.":"เก็บคำตอบเดิมไว้ โปรดแจ้งการเปลี่ยนแปลงสำคัญใน LINE"}</p>
      </div> : <div role="group" aria-label={en?"Activity type":"ประเภทกิจกรรม"} className="grid grid-cols-2 gap-2 sm:col-span-2">
        {modes.map(({key,Icon,label,info})=><button key={key} type="button" aria-pressed={kind===key} onClick={()=>setKind(key)}
          className={"grid min-w-0 gap-0.5 rounded-md border p-2.5 text-left sm:p-3 "+(kind===key?"border-[#102c46] bg-[#102c46] text-white":"border-slate-300 hover:bg-slate-50")}>
          <span className="mb-1 flex justify-between"><Icon size={20} className={kind===key?"text-[#f4d58a]":"text-[#805b19]"}/>{kind===key&&<Check size={18}/>}</span>
          {label}<span className="text-xs font-normal">{info}</span>
        </button>)}
      </div>}
      <label className="min-w-0 sm:col-span-2">{en?"Title":"ชื่อกิจกรรม"}<input className={input} required maxLength={100} name="title" defaultValue={row?.title}/></label>
      <div className="min-w-0">
        <label>{en?"Venue (optional)":"สถานที่ (ถ้ามี)"}<input className={input} name="venue" maxLength={120} value={venue} onChange={e=>setVenue(e.target.value)}/></label>
        {search && <a className="inline-flex min-h-11 items-center gap-2 text-[#245677] underline underline-offset-4" href={mapSearch(venue)}
          target="_blank" rel="noopener noreferrer"><MapPinned size={16}/>{en?"Search Google Maps":"ค้นหาใน Google Maps"}</a>}
      </div>
      <div className="min-w-0">
        <label>{en?"Saved pin (optional)":"ลิงก์แผนที่ (ถ้ามี)"}
          <textarea inputMode="url" name="map" rows={1} className={input+" max-h-32 [field-sizing:content] [overflow-wrap:anywhere]"} placeholder="https://maps.app.goo.gl/…" autoComplete="off"
            spellCheck={false} value={map} maxLength={1024} onChange={e=>setMap(e.target.value)} aria-invalid={pinError} aria-describedby="pin-hint"/></label>
        <p id="pin-hint" className={"mt-1 text-xs font-normal "+(pinError?"text-red-800":"text-slate-600")}>
          {pinError?(en?"Use a Google Maps HTTPS link":"ใช้ลิงก์ HTTPS จาก Google Maps เท่านั้น"):
            (en?"Search does not save a pin. Paste the chosen share link.":"การค้นหาไม่บันทึกหมุด วางลิงก์แชร์จากหมุดที่เลือก")}</p>
      </div>
      <label className="min-w-0">{en?"Start (Bangkok)":"วันและเวลาเริ่ม (ไทย)"}
        <input className={input} type="datetime-local" required name="start" min={published?dateInput(row.cutoff):undefined} value={start} onChange={e=>setStart(e.target.value)}/></label>
      <label className="min-w-0">{en?"End (optional)":"วันและเวลาสิ้นสุด (ถ้ามี)"}
        <input className={input} type="datetime-local" name="end" min={start} defaultValue={row?.ends_at?dateInput(row.ends_at):""}/></label>
      {!published && <label className="min-w-0">{en?"Cutoff (Bangkok)":"ปิดรับ (ไทย)"}
        <input className={input} type="datetime-local" required name="cutoff" max={start} defaultValue={row?dateInput(row.cutoff):""}/></label>}
      {!published && kind==="formal" && <label className="min-w-0">{en?"Reference year (BE)":"ปีอ้างอิงการแข่งขัน (พ.ศ.)"}
        <input className={input} required inputMode="numeric" pattern="2[56][0-9]{2}" maxLength={4} name="year"
          value={year??(start?Number(start.slice(0,4))+543:"")} onChange={e=>setYear(e.target.value)}/></label>}
      <label className="min-w-0 sm:col-span-2">{en?"Schedule / details (optional)":"กำหนดการ / รายละเอียด (ถ้ามี)"}
        <textarea name="note" className={input} rows={2} maxLength={360} defaultValue={row?.note}/></label>
      <div className="min-w-0 sm:col-span-2">{feedback}
        <button disabled={pinError} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[#102c46] px-4 text-white disabled:opacity-60 sm:ml-auto sm:w-auto">
          {busy?<LoaderCircle className="animate-spin" size={17}/>:<Save size={17}/>}
          {published?(en?"Save changes":"บันทึกการแก้ไข"):(en?"Save draft":"บันทึกร่าง")}</button>
      </div>
    </fieldset>
  </form>;
}
