"use client";

import { Check, ClipboardCheck, Copy, Inbox, LoaderCircle, UserPlus, X } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { useCopy } from "@/i18n/admin-client";
import { intakeOrigin, intakePath, type IntakeRequest } from "@/lib/email-intake";
import { manageIntake } from "./intake-actions";

export type Intake = { accepting: boolean; revision: string; requests: IntakeRequest[] };
const button = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-slate-300 px-3 text-sm font-semibold disabled:opacity-60";

export function IntakeInbox({ intake, names, review }: {
  intake: Intake; names: Map<string,string>; review: (button: HTMLButtonElement, item: IntakeRequest) => void;
}) {
  const tr = useCopy();
  const [busy, start] = useTransition();
  const [notice, setNotice] = useState({ ok: true, message: "" });
  const locked = useRef(false);
  const pending = intake.requests.filter(r => r.state === "pending");
  const reviewed = intake.requests.filter(r => r.state === "reviewed");
  function run(action: string, row?: IntakeRequest) {
    if (locked.current) return;
    locked.current = true;
    start(async () => {
      try {
        setNotice(await manageIntake(action, row?.revision ?? intake.revision, row?.id));
      } catch {
        setNotice({ ok: false, message: "intake.stale" });
      } finally { locked.current = false; }
    });
  }
  const link = intakeOrigin + intakePath;
  return <section aria-labelledby="intake-title" className="min-w-0 rounded-lg border border-slate-200 bg-white text-[#102c46]">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4">
      <h2 id="intake-title" className="flex items-center gap-2 font-bold">
        <Inbox className="text-[#916a20]" size={20} aria-hidden/>{tr("intake.title")}
        <span className="rounded-full bg-[#102c46] px-2 text-sm text-white">{pending.length}</span>
      </h2>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={intake.accepting ? "font-medium text-emerald-800" : "text-slate-600"}>{tr(intake.accepting ? "intake.open" : "intake.closed")}</span>
        {intake.accepting && <button className={button+" min-w-11"} disabled={busy} title={tr("intake.copy")} aria-label={tr("intake.copy")} onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setNotice({ ok: true, message: "intake.copied" });
          } catch { setNotice({ ok: false, message: link }); }
        }}><Copy size={16} aria-hidden/><span className="hidden sm:inline">{tr("intake.copy")}</span></button>}
        <button className={button} disabled={busy} onClick={() => run(intake.accepting ? "close" : "open")}>
          {busy && <LoaderCircle className="animate-spin" size={15} aria-hidden/>}
          {tr(intake.accepting ? "intake.stop" : "intake.start")}</button>
      </div>
    </div>
    {notice.message && <p role="status" className={"break-all px-4 pt-3 text-sm " + (notice.ok ? "text-emerald-800" : "text-red-800")}>{tr(notice.message)}</p>}
    {pending.length ? <p className="border-l-2 border-[#b58938] bg-[#fcf8ed] px-4 py-3 text-sm">{tr("intake.warning")}</p> :
      <p className="p-4 text-sm text-slate-600">{tr("intake.empty")}</p>}
    <div className="max-h-[60dvh] divide-y divide-slate-200 overflow-y-auto">
      {pending.map(r => <article key={r.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <h3 className="break-words font-semibold">{names.get(r.member_id)}</h3>
          <p className="break-all text-sm">{r.email}</p>
          <time dateTime={r.created_at} className="text-xs text-slate-600">{new Intl.DateTimeFormat(tr.locale === "en" ? "en-GB" : "th-TH", {
            dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok",
          }).format(new Date(r.created_at))}</time>
          {r.conflict && <p className="mt-1 text-sm font-medium text-amber-900">{tr("intake."+r.conflict)}</p>}
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          {!r.conflict && names.has(r.member_id) && <button className={button+" col-span-2 bg-[#102c46] text-white"} aria-haspopup="dialog"
            disabled={busy} onClick={e => review(e.currentTarget, r)}>
            <UserPlus size={16} aria-hidden/>{tr("intake.prefill")}</button>}
          <button className={button} disabled={busy} onClick={() => run("reviewed",r)}>
            <ClipboardCheck size={16} aria-hidden/>{tr("intake.review")}</button>
          <button className={button+" text-red-800"} disabled={busy} onClick={() => run("rejected",r)}>
            <X size={16} aria-hidden/>{tr("intake.reject")}</button>
        </div>
      </article>)}
    </div>
    {reviewed.length > 0 && <details className="max-h-64 overflow-y-auto border-t border-slate-200 px-4 text-sm">
      <summary className="cursor-pointer py-3 font-medium">{tr("intake.manual")} ({reviewed.length})</summary>
      {reviewed.map(r => <p key={r.id} className="mb-3 flex items-start gap-2 break-all"><Check size={16} aria-hidden/>{names.get(r.member_id)} · {r.email}</p>)}
    </details>}
  </section>;
}
