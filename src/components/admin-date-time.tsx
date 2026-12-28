import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { dateDigits, dateInput, displayDate, isoDate, timeDigits, type DateTimeFields } from "@/lib/bangkok-date-time";

type Props = {
  name: string;
  label: string;
  en: boolean;
  value: DateTimeFields;
  onChange: (next:DateTimeFields)=>void;
  error?: string;
  suggestedDay?: string | null;
  timeHintId?: string;
};

const box="min-h-11 min-w-0 w-full rounded-md border border-slate-300 bg-white py-2 text-base font-normal focus-visible:outline-2 focus-visible:outline-[#245677] aria-invalid:border-red-700";
const iconButton="grid size-11 shrink-0 place-items-center rounded-md text-[#245677] hover:bg-slate-100 disabled:opacity-40";

export function AdminDateTime({name,label,en,value,onChange,error,suggestedDay,timeHintId}:Props) {
  const id=useId();
  const [open,setOpen]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  function dismiss(){
    setOpen(false);
    requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}));
  }
  const day=isoDate(value.date,en);
  const dateLabel=en?"Date":"วันที่";
  const timeLabel=en?"Time":"เวลา";
  const calendar=en?"Calendar":"ปฏิทิน";
  const invalidDate=!!error && !day;
  const invalidTime=!!error && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time);
  return <div className="min-w-0" role="group" aria-labelledby={id}>
    <p id={id}>{label}</p>
    <div className="mt-1 grid grid-cols-[minmax(0,1fr)_5.25rem] gap-2 sm:grid-cols-[minmax(0,1fr)_6rem]">
      <div className="min-w-0">
        <label htmlFor={id+"-date"} className="block text-xs font-normal text-slate-600">
          {en?"Date · DD/MM/YYYY":"วันที่ · วว/ดด/พ.ศ."}</label>
        <div className="relative mt-1">
          <input id={id+"-date"} aria-label={label+" · "+dateLabel} name={name+"-date"} inputMode="numeric" autoComplete="off"
            className={box+" pl-2 pr-11 tabular-nums"} placeholder={en?"DD/MM/YYYY":"วว/ดด/ปปปป"} maxLength={10}
            aria-invalid={invalidDate} aria-describedby={error?id+"-error":undefined}
            value={value.date} onChange={e=>onChange({...value,date:dateDigits(e.target.value)})}/>
          <button ref={trigger} className={iconButton+" absolute right-0 top-0"} type="button" aria-label={calendar+" · "+label}
            aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}><CalendarDays size={18}/></button>
        </div>
      </div>
      <label className="block text-xs font-normal text-slate-600">{timeLabel} · HH:mm
        <input name={name+"-time"} aria-label={label+" · "+timeLabel} inputMode="decimal" autoComplete="off" maxLength={5}
          className={box+" mt-1 px-1 text-center tabular-nums"} placeholder="07:30"
          aria-invalid={invalidTime || (!!error && !invalidDate)}
          aria-describedby={[timeHintId,error && id+"-error"].filter(Boolean).join(" ") || undefined}
          value={value.time} onChange={e=>onChange({...value,time:timeDigits(e.target.value)})}/>
      </label>
    </div>
    {error && <p role="alert" id={id+"-error"} className="mt-1 text-sm font-medium text-red-800">{error}</p>}
    {open && <Calendar en={en} label={label} selected={day} seed={day || suggestedDay || dateInput(new Date().toISOString()).slice(0,10)}
      close={dismiss} choose={iso=>{onChange({...value,date:displayDate(iso,en)});dismiss();}}/>}
  </div>;
}

function Calendar({en,label,selected,seed,close,choose}:{
  en:boolean; label:string; selected:string|null; seed:string; close:()=>void; choose:(iso:string)=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const focusGrid=useRef(true);
  const [cursor,move]=useState(()=>new Date(seed+"T00:00:00Z"));
  // Calendar arithmetic on civil days, independent of the device time zone.
  const year=cursor.getUTCFullYear(),month=cursor.getUTCMonth(),day=cursor.getUTCDate();
  const date=(d:number)=>new Date(Date.UTC(year,month,d));
  const days=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  const locale=en?"en-GB":"th-TH";
  const full=new Intl.DateTimeFormat(locale,{dateStyle:"full",timeZone:"UTC"});
  const months=new Intl.DateTimeFormat(locale,{month:"long",timeZone:"UTC"});
  const weekdays=new Intl.DateTimeFormat(locale,{weekday:"short",timeZone:"UTC"});
  const era=(y:number)=>y+(en?0:543);
  const changeMonth=(y:number,m:number)=>{
    const last=new Date(Date.UTC(y,m+1,0)).getUTCDate();
    move(new Date(Date.UTC(y,m,Math.min(day,last))));
  };
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  useEffect(()=>{
    if (focusGrid.current) dialog.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
    focusGrid.current=false;
  },[cursor]);

  function navigate(e:KeyboardEvent<HTMLButtonElement>) {
    const weekday=cursor.getUTCDay();
    const offsets:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-weekday,End:6-weekday};
    if (!Object.hasOwn(offsets,e.key) && !["PageUp","PageDown"].includes(e.key)) return;
    e.preventDefault();
    if (e.key==="PageUp" || e.key==="PageDown") {
      const offset=(e.key==="PageUp"?-1:1)*(e.shiftKey?12:1);
      const next=new Date(Date.UTC(year,month+offset,1)).getUTCFullYear();
      if (next<2000 || next>2099) return;
      focusGrid.current=true;
      changeMonth(year,month+offset);
    } else {
      const next=date(day+offsets[e.key]);
      if (next.getUTCFullYear()<2000 || next.getUTCFullYear()>2099) return;
      focusGrid.current=true;
      move(next);
    }
  }

  return <dialog ref={dialog} aria-label={label} onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close();}}
    className="m-auto max-h-[92dvh] w-[min(23rem,96vw)] max-w-none rounded-lg bg-white text-[#102c46] shadow-xl backdrop:bg-black/45">
    <div className="p-2">
      <div className="flex items-center justify-between pl-2">
        <strong>{label}</strong>
        <button type="button" className={iconButton} aria-label={en?"Close":"ปิด"} onClick={close}><X size={19}/></button>
      </div>
      <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_4.75rem_2.75rem] items-center gap-1">
        <button type="button" className={iconButton} aria-label={en?"Previous month":"เดือนก่อนหน้า"} disabled={year===2000 && month===0}
          onClick={()=>changeMonth(year,month-1)}><ChevronLeft size={19}/></button>
        <select className={box+" px-1"} aria-label={en?"Month":"เดือน"} value={month} onChange={e=>changeMonth(year,Number(e.target.value))}>
          {Array.from({length:12},(_,m)=><option key={m} value={m}>{months.format(Date.UTC(year,m,1))}</option>)}
        </select>
        <select className={box+" px-1"} aria-label={en?"Year":"ปี พ.ศ."} value={year} onChange={e=>changeMonth(Number(e.target.value),month)}>
          {Array.from({length:100},(_,i)=><option key={i} value={2000+i}>{era(2000+i)}</option>)}
        </select>
        <button type="button" className={iconButton} aria-label={en?"Next month":"เดือนถัดไป"} disabled={year===2099 && month===11}
          onClick={()=>changeMonth(year,month+1)}><ChevronRight size={19}/></button>
      </div>
      <div className="mt-2 grid grid-cols-7 text-center">
        {Array.from({length:7},(_,i)=><span key={i} className="py-1 text-xs text-slate-600">{weekdays.format(Date.UTC(2023,0,i+1))}</span>)}
        {Array.from({length:days},(_,i)=>{
          const d=date(i+1),iso=d.toISOString().slice(0,10);
          return <button key={iso} type="button" aria-label={full.format(d)} aria-pressed={selected===iso}
            tabIndex={i+1===day?0:-1} style={i===0?{gridColumnStart:d.getUTCDay()+1}:undefined}
            className="min-h-11 rounded-md tabular-nums hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#a37418] aria-pressed:bg-[#102c46] aria-pressed:text-white"
            onKeyDown={navigate} onClick={()=>choose(iso)}>{i+1}</button>;
        })}
      </div>
    </div>
  </dialog>;
}
