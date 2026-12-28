import { Check, CircleCheck, CircleHelp, Clock3, Copy, LoaderCircle, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  bangkokTime, categories, signInLabel, signInSummary,
  type Category, type Member, type SignIn, type signInReport,
} from "./sign-in";

const cues = {
  recorded: { Icon: CircleCheck, color: "text-emerald-800" },
  unrecorded: { Icon: Clock3, color: "text-slate-600" },
  unknown: { Icon: CircleHelp, color: "text-amber-900" },
};

export function SignInStatus({ value, en }: { value: SignIn; en: boolean }) {
  if (value.kind === "excluded") return <p className="text-sm text-slate-600">
    {en ? "Not included in sign-in counts" : "ไม่นับในสรุปการเข้าสู่ระบบ"}
  </p>;
  const { Icon, color } = cues[value.kind];
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
    <span className={"inline-flex items-center gap-1.5 font-medium " + color}>
      <Icon size={16} aria-hidden />{signInLabel(value.kind, en)}
    </span>
    {value.kind === "recorded" && <time dateTime={value.at} className="tabular-nums text-slate-600">
      {en ? "Last: " : "ล่าสุด "}{bangkokTime(value.at, en)}{en ? " ICT" : " น."}
    </time>}
  </div>;
}

type OverviewProps = {
  report: ReturnType<typeof signInReport>; members: Member[]; asOf: string; en: boolean;
  filter: "all" | Category; onFilter: (filter: "all" | Category) => void;
};

export function SignInOverview({ report, members, asOf, en, filter, onFilter }: OverviewProps) {
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [copyState, setCopyState] = useState<"idle" | "pending" | "copied" | "manual">("idle");
  const manual = useRef<HTMLTextAreaElement>(null);
  const pending = copyState === "pending";
  const copied = copyState === "copied";
  const summary = () => signInSummary(report, members, asOf, en);
  useEffect(() => {
    if (copyState === "manual") manual.current?.select();
    if (copyState !== "copied") return;
    const timer = window.setTimeout(() => setCopyState("idle"), 2500);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  async function copy() {
    setCopyState("pending");
    try {
      await navigator.clipboard.writeText(summary());
      setCopyState("copied");
    } catch {
      setCopyState("manual");
    }
  }

  const copyLabel = pending ? (en ? "Copying…" : "กำลังคัดลอก…") : copied ? (en ? "Copied" : "คัดลอกแล้ว")
    : (en ? "Copy all groups" : "คัดลอกสรุปทุกกลุ่ม");
  const CopyIcon = pending ? LoaderCircle : copied ? Check : Copy;
  const choices = ["all", ...categories.filter(kind => kind !== "unknown" || report.groups.unknown.length)] as const;
  return <div className="grid min-w-0 gap-3 border-b border-slate-200 py-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="font-semibold text-[#102c46]">
          {en ? "Members with access: " : "สมาชิกที่เข้าใช้งานได้ "}
          <span className="text-lg tabular-nums">{report.total}</span>{!en && " คน"}
        </h3>
        <p className="text-sm text-slate-600">{en ? "As of " : "ข้อมูล ณ "}
          <time dateTime={asOf}>{bangkokTime(asOf, en)}</time>{en ? " Bangkok time" : " น. เวลาไทย"}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => refresh(() => router.refresh())}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-slate-300 px-2 text-sm font-medium disabled:opacity-60"
          disabled={refreshing || pending} aria-busy={refreshing}>
          <RefreshCw size={15} aria-hidden className={refreshing ? "motion-safe:animate-spin" : ""}/>
          {en ? "Refresh" : "รีเฟรช"}
        </button>
        <button type="button" onClick={copy} disabled={!report.total || pending || refreshing}
          aria-live="polite" aria-busy={pending}
          className={"inline-flex min-h-11 min-w-36 items-center justify-center gap-1.5 rounded-md border px-2 text-sm font-semibold disabled:opacity-60 " +
            (copied ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-[#102c46] bg-[#102c46] text-white")}>
          <CopyIcon size={16} aria-hidden className={pending ? "motion-safe:animate-spin" : ""}/>{copyLabel}
        </button>
      </div>
    </div>
    {copyState === "manual" && <label className="grid min-w-0 gap-1 text-sm font-medium text-amber-950">
      <span role="status">{en ? "Clipboard unavailable. Copy manually." : "คัดลอกอัตโนมัติไม่ได้ เลือกข้อความเพื่อคัดลอก"}</span>
      <textarea ref={manual} readOnly rows={5} value={summary()} onFocus={e => e.currentTarget.select()}
        className="w-full min-w-0 rounded-md border border-amber-300 p-2 text-base text-slate-900"/>
    </label>}
    <div role="group" aria-label={en ? "Filter by sign-in history" : "กรองตามประวัติการเข้าสู่ระบบ"}
      className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
      {choices.map(kind => {
        const selected = kind === filter;
        const label = kind === "all" ? (en ? "All records" : "ทุกรายการ") :
          kind === "recorded" ? (en ? "Recorded" : "เคยเข้าสู่ระบบ") :
          kind === "unrecorded" ? (en ? "No record" : "ไม่พบประวัติ") : signInLabel(kind, en);
        return <button type="button" key={kind} aria-pressed={selected} onClick={() => onFilter(kind)}
          className={"inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-1.5 py-1 text-sm font-semibold sm:px-3 " +
            (selected ? "border-[#102c46] bg-[#102c46] text-white" : "border-slate-300 bg-white text-[#102c46] hover:bg-slate-50") +
            (choices.length === 3 && kind === "all" ? " col-span-2" : "")}>
          {label}
          {kind !== "all" && <span className={"rounded px-1.5 tabular-nums " +
            (selected ? "bg-white/15" : "bg-slate-100 " + cues[kind].color)}>{report.groups[kind].length}</span>}
        </button>;
      })}
    </div>
    <p className="text-sm text-slate-600">{en
      ? "Only active members with login enabled and a linked account. History is for the current account, not online status."
      : "นับเฉพาะสมาชิกปัจจุบันที่ผูกบัญชีและเปิดสิทธิ์เข้าใช้ ประวัติเป็นของบัญชีปัจจุบัน ไม่ใช่สถานะออนไลน์"}</p>
  </div>;
}
