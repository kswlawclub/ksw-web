"use client";

import { useCopy } from "@/i18n/admin-client";
import { LoaderCircle, Pencil, Plus, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { getMemberDisplayName } from "@/lib/club-members";
import type { IntakeRequest } from "@/lib/email-intake";
import { IntakeInbox, type Intake } from "./intake-inbox";
import { enrollFromIntake } from "./intake-actions";
import { cancelAccess, recoverCanceledAccess, saveAccess } from "./actions";
import { signInReport, type AccessRow, type Category, type Grant, type Member } from "./sign-in";
import { SignInOverview, SignInStatus } from "./sign-in-overview";

export type { Grant } from "./sign-in";

const levels = {
  none: "ไม่อนุญาตให้เข้าใช้งาน",
  member: "สมาชิกทั่วไป",
  finance: "สมาชิกที่ดูข้อมูลการเงินได้",
} as const;
type Level = keyof typeof levels;
const titles = {
  create: "ลงทะเบียนใหม่", edit: "แก้ไขสิทธิ์", disable: "ปิดสิทธิ์",
  enable: "เปิดสิทธิ์", cancel: "ยกเลิกการลงทะเบียน",
};
type Intent = keyof typeof titles;
type Reservation = Pick<Grant, "id" | "revision" | "email">;
type Draft = {
  request?: IntakeRequest;
  intent: Intent; row: Grant | null; target: string; person: string;
  email: string; level: Level; verified: boolean; resume?: Reservation; recovery?: Pick<Reservation,"id"|"revision">;
};
type Problem = { message: string; field?: "target" | "email" | "level" | "verified" };
type Outcome = { ok: boolean; message: string; resume?: Reservation; recovery?: Pick<Reservation,"id"|"revision"> };
const field = "grid min-w-0 gap-1 text-sm font-medium";
const control = "min-h-11 w-full min-w-0 rounded border border-slate-400 bg-white px-3 text-base";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded border px-3 py-2 text-sm font-semibold disabled:opacity-60";
const normalize = (email: string) => email.trim().toLowerCase();
const effectiveLevel = (g: Grant): Level => g.status !== "eligible" || !g.login_enabled ? "none" : g.finance_read ? "finance" : "member";
const bindingLabel = (status: string) => status === "eligible" ? "ผูกบัญชีแล้ว" : status === "unbound" ? "รอผูกบัญชี" : status === "inactive" ? "สมาชิกไม่ใช้งาน" : "ยืนยันบัญชีเดิมไม่ได้";

export function AccessEditor({ members, rows, intake, asOf }: { members: Member[]; rows: AccessRow[]; intake?: Intake; asOf: string }) {
  const tr = useCopy();
  const en = tr.locale === "en";
  const [selection, setSelection] = useState<Category | "all">("all");
  const report = signInReport(rows);
  const filter = selection === "unknown" && !report.groups.unknown.length ? "all" : selection;
  const visible = filter === "all" ? rows : report.groups[filter];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const locked = useRef(false);
  const open = draft !== null;
  useEffect(() => {
    if (!open) return;
    const modal = dialog.current!;
    const trigger = opener.current, fallback = createButton.current;
    modal.showModal();
    return () => {
      modal.close();
      (trigger?.isConnected ? trigger : fallback)?.focus();
    };
  }, [open]);

  const byId = new Map(members.map(m => [m.id, m.nickname]));
  const intakeNames = new Map(intake ? members.filter(m => m.nickname?.trim()).map(m => [m.id, getMemberDisplayName(m)]) : []);
  const reserved = new Set(rows.map(g => g.member_id));
  const candidates = members.filter(m => m.is_active && !reserved.has(m.id));
  const personName = (target: string) => target === "viewer" ? tr("ผู้ชมภายนอก") : byId.get(target) ?? tr("สมาชิก");
  const begin = (trigger: HTMLButtonElement, intent: Intent, row: Grant | null = null, request?: IntakeRequest) => {
    if (locked.current) return;
    opener.current = trigger;
    const target = request?.member_id ?? (row ? row.member_id ?? "viewer" : "");
    setProblem(null);
    setNotice("");
    setDraft({ intent, row, request, target, person: request ? intakeNames.get(target) ?? "" : target ? personName(target) : "",
      email: request?.email ?? row?.email ?? "", level: request ? "member" : intent === "edit" && row ? effectiveLevel(row) : "none", verified: false });
  };
  const change = (patch: Partial<Draft>) => {
    if (!locked.current && draft) {
      setDraft({ ...draft, ...patch });
      setProblem(null);
    }
  };
  const current = draft?.resume ?? draft?.row;
  const needsVerification = !!draft && draft.intent !== "cancel" && draft.intent !== "disable" && (!current || !!draft.resume ||
    draft.row?.status === "unbound" || normalize(draft.email) !== normalize(current.email));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || locked.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    let error: Problem | undefined;
    if (draft.intent !== "cancel" && draft.intent !== "disable") {
      if (!current && !draft.target) error = { field: "target", message: "เลือกบุคคลที่จะลงทะเบียน" };
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalize(draft.email)) ||
        !(form.elements.namedItem("email") as HTMLInputElement).validity.valid)
        error = { field: "email", message: "กรอกอีเมลให้ถูกต้อง" };
      else if (draft.intent === "enable" && draft.level === "none")
        error = { field: "level", message: "เลือกระดับสิทธิ์ที่ต้องการเปิด" };
      else if (needsVerification && !draft.verified)
        error = { field: "verified", message: "กรุณายืนยันตัวบุคคลและเจ้าของอีเมลก่อนบันทึก" };
    }
    if (error) {
      setProblem(error);
      (form.elements.namedItem(error.field!) as HTMLElement)?.focus();
      return;
    }
    locked.current = true;
    setBusy(true);
    setProblem(null);
    startTransition(async () => {
      try {
        const result: Outcome = await (draft.request ? enrollFromIntake : draft.recovery ? recoverCanceledAccess : draft.intent === "cancel" ? cancelAccess : saveAccess)(data);
        if (result.ok) {
          setNotice(result.message);
          setDraft(null);
        } else {
          if (result.recovery && !current && draft.intent === "create") {
            setDraft({...draft,recovery:result.recovery,verified:false,level:"none"});
            setProblem(null);
            return;
          } else if (result.resume) {
            // Only this open draft may carry the administrator's explicit selection forward.
            const sameSource = result.resume.id === current?.id && normalize(result.resume.email) === normalize(current.email);
            const intendedMailbox = normalize(result.resume.email) === normalize(draft.email);
            if (sameSource || intendedMailbox) {
              setDraft({ ...draft, resume: result.resume, recovery:undefined });
            } else {
              setProblem({ message: "ผลการบันทึกไม่ตรงกับอีเมลที่เลือก กรุณาปิดหน้าต่างและตรวจสอบทะเบียนล่าสุด" });
              return;
            }
          }
          setProblem({ message: result.message });
        }
      } catch {
        setProblem({ message: "ไม่ได้รับผลยืนยัน กรุณาตรวจสอบทะเบียนก่อนลองอีกครั้ง" });
      } finally {
        locked.current = false;
        setBusy(false);
      }
    });
  }
  const invalid = (name: Problem["field"]) => ({
    "aria-invalid": problem?.field === name || undefined,
    "aria-describedby": problem?.field === name ? "access-problem" : undefined,
  });

  return <>
    <div role="status" aria-live="polite" className={notice ? "rounded border-l-4 border-emerald-700 bg-emerald-50 p-3" : "sr-only"}>{tr(notice)}</div>
    {intake && <IntakeInbox intake={intake} names={intakeNames} rows={rows}
      edit={(button, row) => begin(button, "edit", row)}
      review={(button, request) => begin(button, "create", null, request)}/>}
    <section aria-labelledby="registry-title" className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-3">
        <h2 id="registry-title" className="font-bold">{tr("ทะเบียนสิทธิ์รายบุคคล")}</h2>
        <button ref={createButton} type="button" aria-haspopup="dialog" className={button + " bg-[#102c46] text-white"}
          onClick={e => begin(e.currentTarget, "create")}><Plus aria-hidden size={16} />{tr(titles.create)}</button>
      </div>
      <SignInOverview key={asOf + tr.locale} report={report} members={members} asOf={asOf} en={en}
        filter={filter} onFilter={setSelection}/>
      {rows.length > 0 && !visible.length && <p role="status" className="py-4 text-sm text-slate-600">
        {en ? "No matching members" : "ไม่พบสมาชิกตามตัวกรอง"}
      </p>}
      {!rows.length && <p className="py-4">{tr("ยังไม่มีรายการลงทะเบียน")}</p>}
      {visible.map(g => {
        const level = effectiveLevel(g);
        const toggle = g.login_enabled || g.finance_read ? "disable" : "enable";
        return <article key={g.id} aria-label={g.email} className="grid min-w-0 gap-2 border-b border-slate-300 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-x-4">
          <div className="min-w-0">
            <h3 className="break-words font-semibold">{personName(g.member_id ?? "viewer")}</h3>
            <p className="break-all text-sm text-slate-700">{g.email}</p>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
            <span className={"rounded px-2 py-1 font-medium " + (level === "none" ? "bg-slate-100 text-slate-800" : "bg-emerald-100 text-emerald-900")}>{tr(levels[level])}</span>
            <span>{tr(bindingLabel(g.status))}</span>
          </div>
          <SignInStatus value={g.signIn} en={en}/>
          <div className="flex flex-wrap gap-2 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:max-w-sm lg:justify-end">
            <button type="button" aria-haspopup="dialog" className={button} onClick={e => begin(e.currentTarget, "edit", g)}>
              <Pencil aria-hidden size={15} />{tr("แก้ไข")}</button>
            {(toggle === "disable" || g.status === "eligible" || g.status === "unbound") &&
              <button type="button" aria-haspopup="dialog" className={button} onClick={e => begin(e.currentTarget, toggle, g)}>{tr(titles[toggle])}</button>}
            {g.cancelCandidate && <button type="button" aria-haspopup="dialog" className={button + " text-red-800"}
              onClick={e => begin(e.currentTarget, "cancel", g)}>{tr(titles.cancel)}</button>}
          </div>
        </article>;
      })}
    </section>

    {draft && <dialog ref={dialog} aria-labelledby="access-title" onCancel={e => {
      e.preventDefault();
      if (!locked.current) setDraft(null);
    }} onKeyDown={e => {
      if (e.key !== "Tab") return;
      const controls = e.currentTarget.querySelectorAll<HTMLElement>("button:enabled, input:enabled:not([type=hidden]), select:enabled");
      const first = controls[0], last = controls[controls.length - 1];
      if (!first) e.preventDefault();
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto overscroll-contain rounded-lg bg-white p-4 text-slate-900 shadow-xl backdrop:bg-black/50 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="access-title" className="text-lg font-bold">{draft.recovery ? tr("recovery.title") : tr(titles[draft.intent])}</h2>
        <button type="button" disabled={busy} aria-label={tr("ปิดหน้าต่าง")} title={tr("ปิดหน้าต่าง")} className={button + " min-w-11 border-transparent"}
          onClick={() => setDraft(null)}><X aria-hidden size={20} /></button>
      </div>
      <p role="status" className="sr-only">{busy ? tr("กำลังบันทึก…") : ""}</p>
      <form method="post" noValidate onSubmit={submit} aria-busy={busy}>
        <fieldset disabled={busy} className="grid min-w-0 gap-3">
          {draft.recovery && <>
            <input type="hidden" name="source" value={draft.recovery.id}/>
            <input type="hidden" name="sourceRevision" value={draft.recovery.revision}/>
            <input type="hidden" name="target" value={draft.target}/>
            <input type="hidden" name="level" value="none"/>
          </>}
          {draft.request ? <>
            <input type="hidden" name="requestId" value={draft.request.id}/>
            <input type="hidden" name="requestRevision" value={draft.request.revision}/>
            <input type="hidden" name="target" value={draft.target}/>
            <p className="border-l-2 border-[#b58938] bg-[#fcf8ed] p-3 text-sm">{tr("intake.warning")}</p>
            <label className={field}>{tr("บุคคล")}<input className={control} value={draft.person} readOnly/></label>
          </> : current ? <>
            <input type="hidden" name="id" value={current.id} />
            <input type="hidden" name="revision" value={current.revision} />
            <div className="grid gap-2 border-y border-slate-200 py-2">
              <label className={field}>{tr("บุคคล")}<input className="w-full font-semibold" value={draft.person} readOnly /></label>
              <label className={field}>{tr("อีเมลเดิม")}<input className="w-full" value={draft.row?.email ?? current.email} readOnly /></label>
              <p className="text-sm text-slate-700">{tr("สิทธิ์ปัจจุบัน:")} {tr(levels[draft.resume || !draft.row ? "none" : effectiveLevel(draft.row)])}</p>
            </div>
          </> : <label className={field}>{tr("บุคคล")}
            <select name="target" disabled={!!draft.recovery} required className={control} value={draft.target} {...invalid("target")}
              onChange={e => change({ target: e.target.value, person: personName(e.target.value), verified: false, level: "none" })}>
              <option value="" disabled>{tr("เลือกบุคคล")}</option>
              {draft.target && draft.target !== "viewer" && !candidates.some(m => m.id === draft.target) &&
                <option value={draft.target}>{draft.person}</option>}
              {candidates.map(m => <option key={m.id} value={m.id}>{m.nickname}</option>)}
              <option value="viewer">{tr("ผู้ชมภายนอก")}</option>
            </select></label>}
          {draft.intent === "cancel" ? <p>{tr("ยืนยันยกเลิกการลงทะเบียนของบุคคลนี้หรือไม่")}</p> : draft.intent === "disable" ? <>
            <input type="hidden" name="email" value={draft.email} />
            <input type="hidden" name="level" value="none" />
            <p>{tr("เมื่อบันทึก บุคคลนี้จะเข้าใช้งานและดูข้อมูลการเงินไม่ได้ โดยยังเก็บทะเบียนเดิมไว้")}</p>
          </> : <>
            {draft.intent === "enable" ? <input type="hidden" name="email" value={draft.email} /> : <label className={field}>{tr("อีเมล")}
              <input className={control} name="email" type="email" maxLength={254} required readOnly={!!draft.recovery || !!draft.request} autoComplete="off" autoCapitalize="none"
                spellCheck={false} value={draft.email} {...invalid("email")} onChange={e => {
                  const email = e.target.value;
                  change(normalize(email) === normalize(draft.email) ? { email } : { email, level: "none", verified: false });
                }} /></label>}
            {draft.request ? <fieldset className="grid min-w-0 gap-2">
              <legend className="mb-1 text-sm font-semibold">{tr("ระดับสิทธิ์")}</legend>
              {(["member","finance"] as const).map(level =>
                <label key={level} className={"flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm font-semibold " +
                  (draft.level === level ? "border-[#946b26] bg-[#fcf8ed] text-[#102c46]" : "border-slate-300")}>
                  <input className="size-5 shrink-0 accent-[#102c46]" type="radio" name="level" value={level}
                    checked={draft.level === level} onChange={() => change({ level })}
                    aria-describedby={level === "finance" ? "finance-info" : undefined}/>
                  {tr(levels[level])}
                </label>)}
              <p className="text-sm text-amber-900" id="finance-info">{tr("intake.financeHelp")}</p>
            </fieldset> : <label className={field}>{tr("ระดับสิทธิ์")}
              <select className={control} name="level" disabled={!!draft.recovery} value={draft.level} {...invalid("level")} onChange={e => change({ level: e.target.value as Level })}>
                {Object.entries(levels).map(([value, label]) => <option key={value} value={value}>{tr(label)}</option>)}
              </select></label>}
            {draft.recovery && <div role="status" className="border-l-4 border-amber-500 bg-amber-50 px-3 py-2 text-sm">
              <p className="font-semibold">{tr("recovery.offer")}</p><p>{tr("recovery.help")}</p>
            </div>}
            {needsVerification && <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" name="verified" className="size-5 shrink-0" required checked={draft.verified} {...invalid("verified")}
                onChange={e => change({ verified: e.target.checked })} />{tr("ยืนยันว่าตรวจสอบตัวบุคคลและเจ้าของอีเมลแล้ว")}
            </label>}
            {draft.row?.member_id && draft.intent === "edit" && normalize(draft.email) !== draft.row.email &&
              <p className="text-sm text-slate-700">{tr("เมื่อเปลี่ยนอีเมล เซสชันเดิมทุกอุปกรณ์จะใช้ไม่ได้ สมาชิกต้องขอรหัสใหม่ตามสิทธิ์ที่เลือก")}</p>}
          </>}
          {problem && <p role="alert" id="access-problem" className="break-words rounded border-l-4 border-red-700 bg-red-50 p-3 text-sm">{tr(problem.message)}</p>}
          <button type="submit" disabled={busy} className={button + (draft.intent === "cancel" ? " bg-red-800 text-white" : " bg-[#102c46] text-white")}>
            {busy && <LoaderCircle aria-hidden size={16} className="motion-safe:animate-spin" />}
            {busy ? tr("กำลังบันทึก…") : draft.recovery ? tr("recovery.confirm") : draft.request
              ? tr(draft.level === "finance" ? "intake.confirmFinance" : "intake.confirm")
              : draft.resume ? tr("บันทึกต่อ") : tr("บันทึก")}
          </button>
        </fieldset>
      </form>
    </dialog>}
  </>;
}
