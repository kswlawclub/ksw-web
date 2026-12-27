"use client";

import { Check, CheckCircle2, LoaderCircle, Mail, Search, Send } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { intakeApi, normalizeAddress, type RosterOption } from "@/lib/email-intake";

const input = "min-h-12 w-full rounded-md border border-slate-300 bg-white pl-11 pr-3 text-base outline-none focus:border-[#946b26] focus:ring-2 focus:ring-amber-100";

export function EmailRegistration({options, revision}: { options: RosterOption[]; revision: string }) {
  const [name, setName] = useState("");
  const [person, setPerson] = useState<RosterOption | null>(null);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "closed">("idle");
  const [error, setError] = useState("");
  const locked = useRef(false);
  const search = useRef<HTMLInputElement>(null);
  const mailbox = useRef<HTMLInputElement>(null);
  const matches = options.filter(o => o.name.toLowerCase().includes(name.trim().toLowerCase()));
  const choose = (option: RosterOption) => {
    setPerson(option);
    setName(option.name);
    setOpen(false);
    setError("");
    mailbox.current?.focus();
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    if (!person) {
      setError("โปรดเลือกชื่อของคุณจากรายชื่อ");
      search.current?.focus();
      return;
    }
    const email = normalizeAddress(mailbox.current?.value ?? "");
    if (!email) {
      setError("โปรดตรวจสอบรูปแบบอีเมล");
      mailbox.current?.focus();
      return;
    }
    locked.current = true;
    setStatus("sending");
    setError("");
    try {
      const result = await fetch(intakeApi, {
        method: "POST", credentials: "omit", redirect: "error",
        headers: { "X-KSW-Intake": "1" },
        body: new URLSearchParams({ member: person.id, revision, email }),
      });
      if (result.status === 202) return setStatus("done");
      if (result.status === 410) return setStatus("closed");
    } catch { /* A retry of the same pair does not create a second request. */ }
    locked.current = false;
    setStatus("idle");
    setError("ยังยืนยันการส่งไม่ได้ กรุณาลองอีกครั้ง");
  }

  if (status === "closed") return <p role="status">แบบฟอร์มนี้ปิดรับแล้ว โปรดติดต่อผู้ดูแลชมรม</p>;
  if (status === "done") return <div role="status" className="flex gap-3 border-l-4 border-emerald-600 bg-emerald-50 p-4">
    <CheckCircle2 className="shrink-0 text-emerald-700" aria-hidden/>
    <div><h2 className="font-semibold">ส่งคำขอแล้ว</h2>
      <p className="mt-1 text-sm leading-6">โปรดรอผู้ดูแลชมรมตรวจสอบ การส่งคำขอยังไม่ใช่การเปิดสิทธิ์เข้าใช้งาน</p></div>
  </div>;

  return <form method="post" action={intakeApi} noValidate onSubmit={submit}>
    <fieldset disabled={status === "sending"} className="grid min-w-0 gap-5">
      <div>
        <label htmlFor="person" className="font-semibold">ชื่อสมาชิก</label>
        <div className="relative mt-1.5">
          {person ? <Check aria-hidden className="absolute left-3 top-3.5 size-5 text-emerald-700"/> :
            <Search aria-hidden className="absolute left-3 top-3.5 size-5 text-slate-500"/>}
          <input ref={search} id="person" className={input} value={name} role="combobox" required
            autoComplete="off" placeholder="ค้นหาด้วยชื่อเล่น" aria-expanded={open} aria-autocomplete="list"
            aria-controls="roster" aria-activedescendant={open && matches[index] ? "candidate-"+index : undefined}
            onFocus={e => { e.currentTarget.select(); setIndex(0); setOpen(true); }}
            onClick={() => setOpen(true)} onBlur={() => setOpen(false)}
            onChange={e => { setName(e.target.value); setPerson(null); setOpen(true); setIndex(0); }}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Escape") setOpen(false);
              if (open && e.key === "Enter") {
                e.preventDefault();
                if (matches[index] && name.trim()) choose(matches[index]);
              }
              if (matches.length && ["ArrowUp","ArrowDown"].includes(e.key)) {
                e.preventDefault();
                const next = (index + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
                setOpen(true);
                setIndex(next);
                document.getElementById("candidate-"+next)?.scrollIntoView({block:"nearest"});
              }
            }}/>
          <ul id="roster" role="listbox" aria-label="รายชื่อสมาชิก" hidden={!open}
            className="max-h-44 overflow-y-auto overscroll-contain rounded-md border border-slate-200 bg-white">
            {matches.map((o,i) => <li role="option" key={o.id} id={"candidate-"+i} aria-selected={i===index}
              onMouseDown={e => e.preventDefault()} onClick={() => choose(o)}
              className="flex min-h-11 cursor-pointer items-center break-all px-4 hover:bg-slate-100 aria-selected:bg-[#f8f1df]">{o.name}</li>)}
            {!matches.length && <li className="p-3 text-sm text-slate-600">ไม่พบชื่อที่ค้นหา</li>}
          </ul>
        </div>
        <p className="mt-1.5 text-sm text-slate-600">หากไม่พบชื่อหรือชื่อซ้ำ โปรดติดต่อผู้ดูแลชมรม</p>
      </div>
      <div>
        <label htmlFor="mailbox" className="font-semibold">อีเมลของคุณ</label>
        <div className="relative mt-1.5">
          <Mail aria-hidden className="absolute left-3 top-3.5 size-5 text-slate-500"/>
          <input ref={mailbox} id="mailbox" type="email" autoComplete="email" required className={input}
            placeholder="name@example.com" maxLength={254} autoCapitalize="none" spellCheck={false}/>
        </div>
      </div>
      <p className="border-l-2 border-[#c8a150] pl-3 text-sm leading-6 text-slate-600">ผู้ดูแลชมรมจะใช้ชื่อที่เลือกและอีเมลเพื่อตรวจสอบและจัดการสิทธิ์เข้าสู่ระบบสมาชิกเท่านั้น ข้อมูลคำขอไม่แสดงต่อสาธารณะ</p>
      {error && <p role="alert" className="text-sm font-medium text-red-800">{error}</p>}
      <button type="submit" className="flex min-h-12 items-center justify-center gap-2 rounded-md bg-[#102c46] font-semibold text-white disabled:opacity-70">
        {status === "sending" ? <><LoaderCircle className="animate-spin" size={18} aria-hidden/>กำลังส่ง…</> :
          <><Send aria-hidden size={18} className="text-[#f5d58d]"/>ส่งคำขอ</>}
      </button>
    </fieldset>
  </form>;
}
