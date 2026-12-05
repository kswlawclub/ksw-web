"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { changeAccess, provisionAccess, recoverAccess, retireAccess } from "./actions";

export type Grant = {
  id: string; revision: string; member_id: string | null; email: string;
  status: string; login_enabled: boolean; finance_read: boolean;
};
type Member = { id: string; nickname: string; is_active: boolean };
const titles = {
  provision: "เปิดสิทธิ์เข้าสู่ระบบ", change: "กำหนดสิทธิ์", recover: "กู้คืนการผูกบัญชี",
  correct: "แก้ไขอีเมล", replace_legacy: "เปลี่ยนอีเมลทะเบียนเดิมหลังตรวจตัวสมาชิก", cancel: "ยกเลิกการลงทะเบียน", revoke: "เพิกถอนสิทธิ์",
};
type Operation = keyof typeof titles;
const actions = { provision: provisionAccess, change: changeAccess, recover: recoverAccess,
  correct: retireAccess, replace_legacy: retireAccess, cancel: retireAccess, revoke: changeAccess };
type Submit = (event: FormEvent<HTMLFormElement>, op: Operation, key: string, success: () => void, requestReview?: () => void) => void;
const field = "grid min-w-0 gap-1 text-sm font-medium";
const control = "min-h-11 w-full min-w-0 rounded border border-slate-400 bg-white px-3 text-base";
const button = "min-h-11 rounded border px-3 py-2 text-sm font-semibold disabled:cursor-wait disabled:opacity-60";
const panel = "grid min-w-0 gap-3 border-l-2 border-slate-300 pl-3 sm:pl-5";
type Feedback = {key:string; ok:boolean; message:string};
function Failure({message}: {message:string}) {
  return <p role="alert" className="break-words rounded border-l-4 border-red-700 bg-red-50 p-3">{message}</p>;
}

function Email({ name, label }: { name: string; label: string }) {
  return <label className={field}>{label}
    <input className={control} name={name} type="email" maxLength={254} autoComplete="off" required />
  </label>;
}
function Check({ name, label }: { name: "confirmed" | "verified" | "identity_verified"; label: string }) {
  return <label className="flex min-h-11 items-center gap-3 text-sm">
    <input className="size-5 shrink-0" type="checkbox" name={name} required />{label}
  </label>;
}
function Save({ busy, op }: { busy: boolean; op: Operation }) {
  return <button type="submit" disabled={busy} aria-busy={busy}
    className={button + (op === "cancel" || op === "revoke" ? " bg-red-800 text-white" : " bg-[#102c46] text-white")}>
    {busy && <LoaderCircle aria-hidden className="mr-2 inline size-4 motion-safe:animate-spin" />}
    {busy ? "กำลังบันทึก…" : titles[op]}
  </button>;
}

function GrantRow({ g, member, submit, pending, feedback }: { g: Grant; member?: Member; submit: Submit; pending: string | null; feedback: Feedback | null }) {
  // Keep the reviewed revision with the draft, even if another action refreshes the list.
  const [draft, setDraft] = useState<{ op: Exclude<Operation, "provision">; revision: string } | null>(null);
  const [legacyRevision, setLegacyRevision] = useState<string | null>(null);
  const eligible = g.status === "eligible", unbound = g.status === "unbound";
  const options: Exclude<Operation, "provision">[] = [];
  if (eligible) options.push("change");
  if (unbound) options.push("recover");
  if (g.login_enabled || g.finance_read) options.push("revoke");
  options.push("correct", "cancel");
  if (legacyRevision === g.revision) options.push("replace_legacy");
  const op = draft?.op, key = g.id + ":" + op;
  const badge = "rounded px-2 py-1 text-sm font-medium ";
  return <article aria-label={g.email} className="grid min-w-0 gap-3 border-b border-slate-300 py-4">
    <div><h3 className="break-all font-semibold">{g.email}</h3>
      <p className="break-words text-sm text-slate-700">{g.member_id ? (member?.nickname ?? "สมาชิก") + " · " + g.member_id.slice(-8) : "ผู้ชมภายนอก"}</p>
    </div>
    <div className="flex flex-wrap gap-2">
      <span className={badge + (eligible ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-950")}>
        {eligible ? "ผูกบัญชีแล้ว" : unbound ? "รอผูกบัญชี" : g.status === "inactive" ? "สมาชิกไม่ใช้งาน" : "ยืนยันบัญชีเดิมไม่ได้"}
      </span>
      <span className={badge + "bg-slate-100"}>{eligible && g.login_enabled ? "เข้าสู่ระบบได้" : "เข้าสู่ระบบไม่ได้"}</span>
      <span className={badge + "bg-slate-100"}>{eligible && g.login_enabled && g.finance_read ? "อ่านการเงินได้" : "ไม่มีสิทธิ์การเงิน"}</span>
    </div>
    {unbound && <p className="text-sm">กู้คืนการผูกบัญชีก่อน แล้วจึงกำหนดสิทธิ์ใหม่ การกู้คืนไม่เปิดสิทธิ์เดิม</p>}
    <div className="flex flex-wrap gap-2">
      {options.map(option => <button key={option} type="button" aria-pressed={op === option}
        disabled={pending !== null} className={button + (op === option ? " border-slate-700 bg-slate-100" : " border-slate-300")}
        onClick={() => setDraft(op === option ? null : { op: option, revision: g.revision })}>{titles[option]}</button>)}
    </div>
    {draft && op && <form key={op} method="post" aria-label={titles[op]} className={panel}
      onSubmit={e => submit(e, op, key, () => setDraft(null), () => setLegacyRevision(draft.revision))}>
      <fieldset disabled={pending !== null} className="grid min-w-0 gap-3">
        <legend className="mb-2 font-semibold">{titles[op]}</legend>
        <input type="hidden" name="id" value={g.id} />
        <input type="hidden" name="revision" value={draft.revision} />
        {op === "change" && <label className={field}>สิทธิ์ใช้งาน
          <select className={control} name="mode" defaultValue="" required>
            <option value="" disabled>เลือกสิทธิ์ใหม่</option>
            <option value="login">เข้าสู่ระบบเท่านั้น</option><option value="finance">เข้าสู่ระบบและอ่านการเงิน</option>
          </select></label>}
        {op === "revoke" && <><input type="hidden" name="mode" value="revoke" />
          <p>ปิดสิทธิ์เข้าสู่ระบบและอ่านการเงิน โดยเก็บทะเบียนเดิมไว้</p></>}
        {op === "recover" && <><Email label="ยืนยันอีเมลเดิม" name="email" />
          <Check name="verified" label="ตรวจสอบว่าเป็นบุคคลเดิมผ่านช่องทางอื่นแล้ว" /></>}
        {(op === "correct" || op === "cancel" || op === "replace_legacy") && <>
          <input type="hidden" name="operation" value={op} />
          {op === "replace_legacy" ? <>
            <p>ทะเบียนรุ่นเดิมถูกเพิกถอนแล้ว ให้ตรวจตัวสมาชิกโดยตรงก่อนจองอีเมลใหม่ บัญชีเดิมจะไม่ได้รับสิทธิ์กลับคืน</p>
            <label className={field}>รหัสสมาชิก 8 ตัวท้าย<input name="member_suffix" className={control} autoComplete="off" maxLength={8} pattern="[0-9a-f]{8}" required /></label>
            <Check name="identity_verified" label="ยืนยันตัวสมาชิกผ่านช่องทางที่เชื่อถือได้แยกจากอีเมลแล้ว" />
          </> : <p className="text-sm">ดำเนินการได้เฉพาะรายการที่ตรวจสอบได้ว่ายังไม่เคยเข้าสู่ระบบ</p>}
          <Email name="old_email" label="พิมพ์อีเมลเดิมเพื่อยืนยันรายการ" />
          {op !== "cancel" ? <>
            <Email name="new_email" label="อีเมลใหม่" />
            <Check name="verified" label="ตรวจสอบเจ้าของอีเมลใหม่ผ่านช่องทางอื่นแล้ว" />
            <p>สิทธิ์เดิมไม่โอนไปยังอีเมลใหม่ ต้องกู้คืนการผูกบัญชีแล้วกำหนดสิทธิ์ใหม่แยกต่างหาก</p>
          </> : <><input type="hidden" name="new_email" value="" />
            <p>ยกเลิกทะเบียนนี้ หากต้องการให้สิทธิ์อีกครั้งต้องลงทะเบียนใหม่</p></>}
        </>}
        {op !== "recover" && <Check name="confirmed" label={"ยืนยัน: " + titles[op]} />}
        <Save op={op} busy={pending === key} />
        {feedback?.key===key && !feedback.ok && <Failure message={feedback.message} />}
      </fieldset>
    </form>}
  </article>;
}

export function AccessEditor({ members, rows }: { members: Member[]; rows: Grant[] }) {
  const lock = useRef(false);
  const [pending, setPending] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (feedback) notice.current?.focus(); }, [feedback]);
  const submit: Submit = (event, op, key, success, requestReview) => {
    event.preventDefault();
    if (lock.current) return;
    const data = new FormData(event.currentTarget);
    lock.current = true;
    setPending(key);
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await actions[op](data);
        setFeedback({ key, ok: result.ok, message: titles[op] + (result.ok ? "สำเร็จ: " : "ไม่สำเร็จ: ") + result.message });
        if (result.ok) success();
        else if (result.legacyReview) requestReview?.();
      } catch {
        setFeedback({ key, ok: false, message: titles[op] + ": ไม่ได้รับผลยืนยัน กรุณาตรวจสอบทะเบียนก่อนลองอีกครั้ง" });
      } finally {
        lock.current = false;
        setPending(null);
      }
    });
  };
  const reserved = new Set(rows.map(g => g.member_id));
  const byId = new Map(members.map(m => [m.id, m]));
  return <>
    {feedback && (feedback.ok || (feedback.key!=="provision" && !rows.some(g=>feedback.key.startsWith(g.id+":")))) && <p ref={notice} tabIndex={-1} role={feedback.ok ? "status" : "alert"}
      className={"break-words rounded border-l-4 p-3 " + (feedback.ok ? "border-emerald-700 bg-emerald-50" : "border-red-700 bg-red-50")}>{feedback.message}</p>}
    <form method="post" aria-label={titles.provision} className="border-y border-slate-300 py-5"
      onSubmit={e => { const form = e.currentTarget; submit(e, "provision", "provision", () => form.reset()); }}>
      <fieldset disabled={pending !== null} className="grid min-w-0 gap-3">
        <legend className="mb-3 font-bold">ลงทะเบียนผู้มีสิทธิ์</legend>
        <label className={field}>บุคคล<select className={control} name="target" defaultValue="" required>
          <option value="" disabled>เลือกสมาชิกหรือผู้ชมภายนอก</option>
          {members.filter(m => m.is_active && !reserved.has(m.id)).map(m =>
            <option key={m.id} value={m.id}>{m.nickname} · {m.id.slice(-8)}</option>)}
          <option value="viewer">ผู้ชมภายนอก (ไม่ใช่สมาชิก)</option>
        </select></label>
        <Email name="email" label="อีเมลที่ตรวจสอบเจ้าของแล้ว" />
        <label className={field}>สิทธิ์เริ่มต้น<select className={control} name="finance" defaultValue="" required>
          <option value="" disabled>เลือกสิทธิ์เริ่มต้น</option><option value="off">เข้าสู่ระบบเท่านั้น</option>
          <option value="on">เข้าสู่ระบบและอ่านการเงิน</option>
        </select></label>
        <Check name="confirmed" label="ยืนยันบุคคล อีเมล และสิทธิ์เริ่มต้น" />
        <Save op="provision" busy={pending === "provision"} />
        {feedback?.key==="provision" && !feedback.ok && <Failure message={feedback.message} />}
      </fieldset>
    </form>
    <section className="min-w-0"><h2 className="font-bold">ทะเบียนสิทธิ์รายบุคคล</h2>
      {!rows.length && <p className="py-4">ยังไม่มีผู้ได้รับสิทธิ์</p>}
      {rows.map(g => <GrantRow key={g.id} g={g} member={byId.get(g.member_id ?? "")} submit={submit} pending={pending} feedback={feedback} />)}
    </section>
  </>;
}
