"use client";

import { useCopy } from "@/i18n/admin-client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  completeStandardLeagueCompetition,
  confirmStandardLeagueChampion,
  confirmStandardLeagueFixtures,
  confirmStandardLeagueMatchweek,
  generateStandardLeagueFixturePreview,
  rescheduleStandardLeagueMatch,
  saveStandardLeagueConfigDraft,
  saveStandardLeagueMatch,
  saveStandardLeagueMatchweekDraft,
} from "@/app/admin/competitions/[id]/league-actions";
import { ActionButton, useActionFeedback } from "@/components/admin-action-feedback";
import type { AdminCompetitionMatch, AdminCompetitionMatchTeam } from "@/components/admin-competition-match-manager";
import { TeamLogo } from "@/components/team-logo";
import { calculateLeagueCompetitionWorkflow, calculateLeagueMatchweekSummary } from "@/lib/league-competition-workflow";
import { calculateLeagueMatchweekReadiness } from "@/lib/league-matchweek-readiness";
import { canEditFinishedLeagueMatch, canRescheduleMatch, isEditingFinishedLeagueMatch, isRescheduledMatch, isSupplementalMatchweek, movedMatchweekCounts, sortRescheduleHistory, validateRescheduleDraft } from "@/lib/league-matchweek-rescheduling";
import { calculateStandardLeagueStandings } from "@/lib/league-template/standings";
import { resolveStandardLeagueChampion } from "@/lib/league-template/champion-resolver";
import type {
  LeagueFixturePlan,
  StandardLeagueConfig,
  StandardLeagueMatchweek,
  StandardLeagueRescheduleConflict,
  StandardLeagueRescheduleHistory,
} from "@/lib/league-template/types";

type FixtureDraft = { awayTeamId: string; homeTeamId: string; matchDate: string; venue: string };
type RescheduleReason = "organizer" | "other" | "team" | "venue" | "weather";

const venueOptions = ["V1", "V2", "V3"];
const rescheduleReasonLabels: Record<RescheduleReason, string> = {
  organizer: "Organizer decision",
  other: "Other",
  team: "Team request",
  venue: "Venue unavailable",
  weather: "Weather",
};

function toInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function toIso(value: string) {
  return value ? new Date(`${value}:00+07:00`).toISOString() : null;
}

function effectiveWeek(match: AdminCompetitionMatch) {
  if (match.effectiveMatchweek) return match.effectiveMatchweek;
  if (match.originalMatchweek) return match.originalMatchweek;
  if (match.matchweek) return match.matchweek;
  return 0;
}

function nameFor(teams: Map<string, AdminCompetitionMatchTeam>, id: string) {
  return teams.get(id)?.name ?? "รอข้อมูลทีม";
}

function statusLabel(status: StandardLeagueMatchweek["status"]) {
  return ({ completed: "✓ แข่งขันครบแล้ว", confirmed: "✓ ยืนยันคู่แข่งขันแล้ว", draft: "ร่าง", unconfigured: "ยังไม่ได้กำหนด" })[status];
}

function statusClass(status: StandardLeagueMatchweek["status"]) {
  if (status === "completed") return "bg-emerald-100 text-emerald-800";
  if (status === "confirmed") return "bg-blue-100 text-blue-800";
  if (status === "draft") return "bg-amber-100 text-amber-900";
  return "bg-slate-100 text-slate-600";
}

function venueParts(value: string | null) {
  return venueOptions.includes(value ?? "") ? { other: "", value: value ?? "" } : { other: value ?? "", value: value ? "Other" : "" };
}

function formatDateTime(value: string | null, locale: string) {
  if (!value) return "ยังไม่กำหนดวันเวลา";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone:"Asia/Bangkok" }).format(new Date(value));
}

function VenueControl({ value, onChange, disabled = false }: { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const tr = useCopy();
  const parts = venueParts(value || null);
  const [mode, setMode] = useState(parts.value);
  return (
    <div>
      <label className="text-xs font-bold">{tr("สนาม")}
        <select className="mt-1 w-full rounded border p-2" disabled={disabled} onChange={(event) => {
          setMode(event.target.value);
          onChange(event.target.value === "Other" ? (parts.value === "Other" ? parts.other : "") : event.target.value);
        }} value={mode}>
          <option value="">{tr("เลือกสนาม")}</option>
          {venueOptions.map((venue) => <option key={venue} value={venue}>{venue}</option>)}
          <option value="Other">{tr("Other")}</option>
        </select>
      </label>
      {mode === "Other" ? <label className="mt-2 block text-xs font-bold">{tr("สนามอื่น")}<input className="mt-1 w-full rounded border p-2" disabled={disabled} onChange={(event) => onChange(event.target.value)} value={parts.other} /></label> : null}
    </div>
  );
}

function RescheduleHistoryPanel({ history }: { history: StandardLeagueRescheduleHistory[] }) {
  const tr = useCopy();
  const [open, setOpen] = useState(false);
  if (!history.length) return null;
  const sorted = sortRescheduleHistory(history);
  return (
    <div className="mt-2">
      <button className="text-xs font-bold text-slate-700 underline" onClick={() => setOpen((current) => !current)} type="button">
        {open ? tr("ซ่อนประวัติการเลื่อน") : tr("ดูประวัติการเลื่อน")}
      </button>
      {open ? <ol className="mt-2 space-y-2 border-l-2 border-slate-200 pl-3 text-xs text-slate-700">
        {sorted.map((entry) => <li key={entry.id}><p className="font-bold">{tr("Matchweek")} {entry.fromMatchweek} {tr("ไป Matchweek")} {entry.toMatchweek}</p><p>{entry.reason}</p><p className="text-slate-500">{formatDateTime(entry.changedAt, tr.locale)}{entry.changedByLabel ? ` · ${entry.changedByLabel}` : ""}</p></li>)}
      </ol> : null}
    </div>
  );
}

function RescheduleModal({
  competitionId,
  match,
  structuralMaximum,
  teams,
  onClose,
  onSaved,
}: {
  competitionId: string;
  match: AdminCompetitionMatch;
  structuralMaximum: number;
  teams: Map<string, AdminCompetitionMatchTeam>;
  onClose: () => void;
  onSaved: (result: Awaited<ReturnType<typeof rescheduleStandardLeagueMatch>>) => void;
}) {
  const tr = useCopy();
  const { runAction } = useActionFeedback();
  const currentWeek = effectiveWeek(match);
  const targetWeeks = Array.from(new Set([...Array.from({ length: Math.max(structuralMaximum, 1) }, (_, index) => index + 1), structuralMaximum + 1, structuralMaximum + 2])).filter((week) => week >= 1 && week <= 99);
  const [targetChoice, setTargetChoice] = useState(String(targetWeeks.find((week) => week !== currentWeek) ?? currentWeek));
  const [otherTarget, setOtherTarget] = useState("");
  const [reasonChoice, setReasonChoice] = useState<RescheduleReason>("venue");
  const [otherReason, setOtherReason] = useState("");
  const [acknowledgeConflict, setAcknowledgeConflict] = useState(false);
  const [conflicts, setConflicts] = useState<StandardLeagueRescheduleConflict[]>([]);
  const [error, setError] = useState("");
  const targetMatchweek = targetChoice === "other" ? Number(otherTarget) : Number(targetChoice);
  const reason = reasonChoice === "other" ? otherReason.trim() : rescheduleReasonLabels[reasonChoice];

  const submit = async () => {
    setError("");
    setConflicts([]);
    const validationError = validateRescheduleDraft(currentWeek, targetMatchweek, reason);
    if (validationError) { setError(validationError); return; }
    const result = await runAction({
      errorMessage: (value) => !value.success ? value.error : null,
      id: `league-match-reschedule:${match.id}`,
      loadingMessage: "กำลังเลื่อน…",
      successMessage: "เลื่อนการแข่งขันแล้ว",
    }, () => rescheduleStandardLeagueMatch({ acknowledgeConflict, competitionId, matchId: match.id, reason, targetMatchweek }));
    if (!result) return;
    if (!result.success) {
      if (result.conflict) setConflicts(result.conflicts);
      setError(result.error);
      return;
    }
    onSaved(result);
  };

  return (
    <div aria-modal="true" className="fixed inset-0 z-50 flex items-end bg-slate-950/45 p-3 sm:items-center sm:justify-center" role="dialog">
      <section className="max-h-[calc(100dvh-1.5rem)] w-full max-w-xl overflow-y-auto rounded-lg bg-white p-4 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3"><div><h3 className="text-lg font-black text-[#061426]">{tr("เลื่อนการแข่งขัน")}</h3><p className="mt-1 text-sm font-bold">{nameFor(teams, match.home_team_id)} {tr("พบ")} {nameFor(teams, match.away_team_id)}</p></div><button aria-label={tr("ปิด")} className="min-h-9 min-w-9 rounded border text-lg" onClick={onClose} type="button">×</button></div>
        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm"><div className="rounded bg-slate-50 p-2"><dt className="text-xs text-slate-500">{tr("Matchweek เดิม")}</dt><dd className="font-black">{match.originalMatchweek ?? match.matchweek ?? "-"}</dd></div><div className="rounded bg-slate-50 p-2"><dt className="text-xs text-slate-500">{tr("Matchweek ปัจจุบัน")}</dt><dd className="font-black">{currentWeek}</dd></div></dl>
        <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-bold">{tr("Matchweek เป้าหมาย")}<select className="mt-1 w-full rounded border p-2" onChange={(event) => setTargetChoice(event.target.value)} value={targetChoice}>{targetWeeks.map((week) => <option key={week} value={week}>{tr("Matchweek")} {week}{week > structuralMaximum ? " · นัดตกค้าง / สัปดาห์เพิ่มเติม" : ""}</option>)}<option value="other">{tr("Other Matchweek")}</option></select></label><label className="text-sm font-bold">{tr("เหตุผล")}<select className="mt-1 w-full rounded border p-2" onChange={(event) => setReasonChoice(event.target.value as RescheduleReason)} value={reasonChoice}>{Object.entries(rescheduleReasonLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
        {targetChoice === "other" ? <label className="mt-3 block text-sm font-bold">{tr("Other Matchweek")}<input className="mt-1 w-full rounded border p-2" inputMode="numeric" max="99" min="1" onChange={(event) => setOtherTarget(event.target.value)} type="number" value={otherTarget} /></label> : null}
        {reasonChoice === "other" ? <label className="mt-3 block text-sm font-bold">{tr("Other reason")}<input className="mt-1 w-full rounded border p-2" onChange={(event) => setOtherReason(event.target.value)} value={otherReason} /></label> : null}
        {conflicts.length ? <div className="mt-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><p className="font-black">{tr("พบทีมที่มีโปรแกรมซ้ำใน Matchweek ปลายทาง")}</p><ul className="mt-2 list-disc space-y-1 pl-5">{conflicts.map((conflict) => <li key={conflict.matchId}>{nameFor(teams, conflict.homeTeamId ?? "")} {tr("พบ")} {nameFor(teams, conflict.awayTeamId ?? "")}</li>)}</ul><label className="mt-3 flex items-start gap-2 font-bold"><input checked={acknowledgeConflict} onChange={(event) => setAcknowledgeConflict(event.target.checked)} type="checkbox" />{tr("ยืนยันแม้มีโปรแกรมซ้ำใน Matchweek นี้")}</label></div> : null}
        {error ? <p className="mt-3 rounded bg-red-50 p-3 text-sm font-bold text-red-700">{tr(error)}</p> : null}
        <div className="mt-5 flex flex-wrap justify-end gap-2"><button className="rounded border px-3 py-2 text-sm font-bold" onClick={onClose} type="button">{tr("ยกเลิก")}</button><ActionButton actionId={`league-match-reschedule:${match.id}`} className="rounded bg-[#061426] px-3 py-2 text-sm font-black text-[#f4d58a]" loadingLabel={tr("กำลังเลื่อน…")} onClick={submit} successLabel={tr("เลื่อนการแข่งขันแล้ว")} type="button">{tr("ยืนยันการเลื่อนการแข่งขัน")}</ActionButton></div>
      </section>
    </div>
  );
}

function MatchweekSection({
  competitionId,
  competitionStatus,
  initialMatches,
  state,
  teams,
  historyByMatch,
  movedOutCount,
  isSourceWeekEmpty,
  supplemental,
  onPersisted,
  onReschedule,
}: {
  competitionId: string;
  competitionStatus: string;
  initialMatches: AdminCompetitionMatch[];
  state: StandardLeagueMatchweek;
  teams: Map<string, AdminCompetitionMatchTeam>;
  historyByMatch: Map<string, StandardLeagueRescheduleHistory[]>;
  movedOutCount: number;
  isSourceWeekEmpty: boolean;
  supplemental: boolean;
  onPersisted: (matches: AdminCompetitionMatch[], state: StandardLeagueMatchweek) => void;
  onReschedule: (match: AdminCompetitionMatch) => void;
}) {
  const tr = useCopy();
  const router = useRouter();
  const { runAction } = useActionFeedback();
  const [drafts, setDrafts] = useState<Record<string, FixtureDraft>>(() => Object.fromEntries(initialMatches.map((match) => [match.id, { awayTeamId: match.away_team_id, homeTeamId: match.home_team_id, matchDate: toInput(match.match_date), venue: match.venue ?? "" }])));
  const [scores, setScores] = useState<Record<string, { away: string; home: string; status: "finished" | "scheduled" }>>({});
  const [editingFinishedMatchId, setEditingFinishedMatchId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [collapsed, setCollapsed] = useState(state.status === "completed");
  const update = (id: string, change: Partial<FixtureDraft>) => setDrafts((current) => ({ ...current, [id]: { ...current[id], ...change } }));
  const swap = (id: string) => { const current = drafts[id]; update(id, { awayTeamId: current.homeTeamId, homeTeamId: current.awayTeamId }); };
  const saveDraft = async () => {
    setSaving(true); setError("");
    const result = await runAction({ errorMessage: (value) => !value.ok ? value.error ?? "บันทึกร่างไม่สำเร็จ" : null, id: `league-matchweek-draft:${competitionId}:${state.matchweek}`, loadingMessage: "กำลังบันทึกร่าง...", successMessage: `บันทึกร่าง Matchweek ${state.matchweek} แล้ว` }, () => saveStandardLeagueMatchweekDraft(competitionId, state.matchweek, initialMatches.map((match) => ({ awayTeamId: drafts[match.id].awayTeamId, homeTeamId: drafts[match.id].homeTeamId, matchDate: toIso(drafts[match.id].matchDate), matchId: match.id, venue: drafts[match.id].venue }))));
    setSaving(false);
    if (!result?.ok || !result.matchweekState || !result.matches) { setError(result?.error ?? "บันทึกร่างไม่สำเร็จ"); return; }
    const next = initialMatches.map((match) => { const saved = result.matches?.find((item) => item.matchId === match.id); return saved ? { ...match, away_team_id: saved.awayTeamId, home_team_id: saved.homeTeamId, match_date: saved.matchDate, venue: saved.venue } : match; });
    onPersisted(next, result.matchweekState); router.refresh();
  };
  const confirm = async () => {
    setSaving(true); setError("");
    const editableFixtures = initialMatches.filter((match) => !["finished", "completed"].includes(match.status)).map((match) => ({ awayTeamId: drafts[match.id].awayTeamId, homeTeamId: drafts[match.id].homeTeamId, matchId: match.id }));
    const result = await runAction({ errorMessage: (value) => !value.ok ? value.error ?? "Matchweek นี้ยังไม่พร้อมยืนยันคู่แข่งขัน" : null, id: `league-matchweek-confirm:${competitionId}:${state.matchweek}`, loadingMessage: "กำลังยืนยัน Matchweek...", successMessage: `ยืนยัน Matchweek ${state.matchweek} แล้ว` }, () => confirmStandardLeagueMatchweek(competitionId, state.matchweek, editableFixtures));
    setSaving(false);
    if (!result?.ok || !result.matchweekState) { setError(result?.error?.includes("ขาดวัน เวลา สนาม") ? "ไม่สามารถยืนยันคู่แข่งขันได้ กรุณาตรวจสอบคู่แข่งขันใน Matchweek นี้" : result?.error ?? "ไม่สามารถยืนยันคู่แข่งขัน Matchweek นี้ได้"); return; }
    onPersisted(initialMatches, result.matchweekState); router.refresh();
  };
  const saveResult = async (match: AdminCompetitionMatch) => {
    const value = scores[match.id] ?? { away: match.away_score?.toString() ?? "", home: match.home_score?.toString() ?? "", status: ["finished", "completed"].includes(match.status) ? "finished" : "scheduled" };
    const result = await runAction({ errorMessage: (saved) => !saved.ok ? saved.error ?? "บันทึกผลไม่สำเร็จ" : null, id: `league-match-save:${match.id}`, loadingMessage: "กำลังบันทึกผล...", successMessage: "บันทึกผลการแข่งขันแล้ว" }, () => saveStandardLeagueMatch(competitionId, { awayScore: value.away === "" ? null : Number(value.away), homeScore: value.home === "" ? null : Number(value.home), matchDate: toIso(drafts[match.id].matchDate), matchId: match.id, status: value.status, venue: drafts[match.id].venue.trim() || null }));
    if (!result?.ok) { setError(result?.error ?? "บันทึกผลไม่สำเร็จ"); return; }
    const nextState = result.matchweekState ?? state;
    onPersisted(initialMatches.map((item) => item.id === match.id ? { ...item, away_score: value.away === "" ? null : Number(value.away), home_score: value.home === "" ? null : Number(value.home), status: value.status } : item), nextState);
    setEditingFinishedMatchId("");
    setCollapsed(nextState.status === "completed");
    router.refresh();
  };
  const readiness = calculateLeagueMatchweekReadiness(initialMatches.map((match) => ({ matchDate: match.match_date, venue: match.venue })));
  const totalGoals = initialMatches.reduce((sum, match) => sum + (match.home_score ?? 0) + (match.away_score ?? 0), 0);
  const finishedMatches = initialMatches.filter((match) => ["finished", "completed"].includes(match.status)).length;
  const canConfirmPairings = state.status === "draft" || state.status === "unconfigured";
  const competitionCompleted = !canEditFinishedLeagueMatch(competitionStatus);
  const changedAfterConfirmation = state.status === "draft" && (movedOutCount > 0 || initialMatches.some((match) => isRescheduledMatch({ id: match.id, originalMatchweek: match.originalMatchweek ?? match.matchweek ?? 0, scheduledMatchweek: match.scheduledMatchweek })));
  return <article className="rounded-lg border border-slate-200 bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-black">{supplemental ? "นัดตกค้าง / สัปดาห์เพิ่มเติม" : tr("Matchweek")} {state.matchweek}</h3><span className={`rounded-full px-2 py-1 text-xs font-bold ${statusClass(state.status)}`}>{statusLabel(state.status)}</span>{initialMatches.length ? <><span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">{tr("พร้อม")} {readiness.readyMatches}/{readiness.totalMatches} {tr("คู่")}</span>{readiness.incompleteMatches ? <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">{tr("รอกำหนด")} {readiness.incompleteMatches} {tr("คู่")}</span> : null}<span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-800">{tr("จบแล้ว")} {finishedMatches}/{initialMatches.length} {tr("คู่")}</span></> : null}</div>{state.status === "completed" ? <button className="text-xs font-bold" onClick={() => setCollapsed((current) => !current)} type="button">{collapsed ? tr("แสดงผล") : tr("พับผล")}</button> : null}</div>
    {movedOutCount ? <p className="mt-2 text-xs font-bold text-amber-900">{tr("เลื่อนออก")} {movedOutCount} {tr("คู่")}</p> : null}
    {isSourceWeekEmpty ? <p className="mt-2 rounded bg-slate-50 p-2 text-sm font-bold text-slate-700">{tr("ทุกคู่ถูกเลื่อนไป Matchweek อื่น")}</p> : null}
    {changedAfterConfirmation ? <p className="mt-2 text-xs font-bold text-amber-900">{tr("มีการเปลี่ยนแปลงหลังยืนยัน กรุณายืนยันคู่แข่งขันใหม่")}</p> : null}
    {state.status !== "completed" && initialMatches.length && readiness.incompleteMatches ? <p className="mt-2 rounded bg-amber-50 p-2 text-xs font-semibold text-amber-950">{tr("ยังมี")} {readiness.incompleteMatches} {tr("คู่ที่รอกำหนดวัน เวลา หรือสนาม · สามารถเติมวัน เวลา และสนามภายหลังได้")}</p> : null}
    {state.status === "completed" && collapsed ? <p className="mt-2 text-sm text-slate-600">{tr("จบแล้ว")} {initialMatches.length} {tr("คู่ ·")} {totalGoals} {tr("ประตู")}</p> : null}
    {state.status !== "completed" || !collapsed ? <>
      <div className="mt-3 space-y-3">{initialMatches.map((match) => {
      const draft = drafts[match.id];
      const result = scores[match.id] ?? { away: match.away_score?.toString() ?? "", home: match.home_score?.toString() ?? "", status: ["finished", "completed"].includes(match.status) ? "finished" : "scheduled" };
      const finished = ["finished", "completed"].includes(match.status);
      const editingFinishedMatch = finished && isEditingFinishedLeagueMatch(match.id, editingFinishedMatchId);
      const locked = competitionCompleted || (finished && !editingFinishedMatch);
      const canSaveResult = !competitionCompleted && (state.status === "confirmed" || (state.status === "completed" && editingFinishedMatch));
      const history = historyByMatch.get(match.id) ?? [];
      const latestHistory = sortRescheduleHistory(history)[0];
      const moved = isRescheduledMatch({ id: match.id, originalMatchweek: match.originalMatchweek ?? match.matchweek ?? 0, scheduledMatchweek: match.scheduledMatchweek });
      if (finished && !editingFinishedMatch) {
        const homeWon = (match.home_score ?? 0) > (match.away_score ?? 0);
        const awayWon = (match.away_score ?? 0) > (match.home_score ?? 0);
        return <article className="rounded border border-emerald-200 bg-emerald-50/50 px-3 py-2" key={match.id}><div className="flex flex-wrap items-center gap-2"><span className="text-emerald-700">✓</span><span className={`min-w-0 flex-1 text-sm ${homeWon ? "font-black" : "font-semibold"}`}>{nameFor(teams, draft.homeTeamId)}</span><strong className="text-base">{match.home_score ?? 0}–{match.away_score ?? 0}</strong><span className={`min-w-0 flex-1 text-right text-sm ${awayWon ? "font-black" : "font-semibold"}`}>{nameFor(teams, draft.awayTeamId)}</span><button className="text-xs font-black text-emerald-800 disabled:cursor-not-allowed disabled:opacity-50" disabled={competitionCompleted} onClick={() => setEditingFinishedMatchId(match.id)} type="button">{tr("แก้ไข")}</button></div><p className="mt-1 text-xs text-emerald-900">{tr("จบการแข่งขัน ·")} {match.venue ?? "ยังไม่กำหนดสนาม"} · {formatDateTime(match.match_date, tr.locale)} · {homeWon ? tr("เจ้าบ้านชนะ") : awayWon ? tr("ทีมเยือนชนะ") : tr("เสมอ")}</p><RescheduleHistoryPanel history={history} /></article>;
      }
      return <div className="rounded border bg-slate-50 p-3" key={match.id}><div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><p className="min-w-0 truncate text-sm font-black">{tr("เจ้าบ้าน:")} {nameFor(teams, draft.homeTeamId)} {tr("· ทีมเยือน:")} {nameFor(teams, draft.awayTeamId)}</p><div className="flex flex-wrap gap-2"><button className="rounded border px-2 py-1 text-xs font-bold disabled:opacity-50" disabled={competitionCompleted || finished} onClick={() => swap(match.id)} type="button">{tr("สลับเจ้าบ้าน–ทีมเยือน")}</button>{canRescheduleMatch(match.status, competitionStatus) ? <button className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-bold text-amber-950" onClick={() => onReschedule(match)} type="button">{tr("เลื่อนการแข่งขัน")}</button> : null}</div></div>{moved ? <div className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-950"><span className="font-black">{tr("เลื่อนมาจาก Matchweek")} {match.originalMatchweek ?? match.matchweek}</span>{match.rescheduleReason ? <span> · {match.rescheduleReason}</span> : null}{match.rescheduledAt ? <span> · {formatDateTime(match.rescheduledAt, tr.locale)}</span> : null}{latestHistory?.changedByLabel ? <span> · {latestHistory.changedByLabel}</span> : null}</div> : null}<p className="mt-1 text-xs text-slate-500">{tr("แข่งขันสนามกลาง")}</p>{(!draft.matchDate || !draft.venue.trim()) ? <p className="mt-1 text-xs font-bold text-amber-800">{tr("ข้อมูลยังไม่พร้อม: รอกำหนดวัน เวลา หรือสนาม")}</p> : null}<div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5"><label className="text-xs font-bold">{tr("วันเวลา")}<input className="mt-1 w-full rounded border p-2" disabled={locked} onChange={(event) => update(match.id, { matchDate: event.target.value })} type="datetime-local" value={draft.matchDate} /></label><VenueControl disabled={locked} value={draft.venue} onChange={(venue) => update(match.id, { venue })} /><label className="text-xs font-bold">{tr("สถานะ")}<select className="mt-1 w-full rounded border p-2" disabled={!canSaveResult} onChange={(event) => setScores({ ...scores, [match.id]: { ...result, status: event.target.value === "finished" ? "finished" : "scheduled" } })} value={result.status}><option value="scheduled">{tr("รอแข่งขัน")}</option><option value="finished">{tr("จบการแข่งขัน")}</option></select></label><label className="text-xs font-bold">{tr("ประตูเหย้า")}<input className="mt-1 w-full rounded border p-2" disabled={locked} min="0" onChange={(event) => setScores({ ...scores, [match.id]: { ...result, home: event.target.value } })} type="number" value={result.home} /></label><label className="text-xs font-bold">{tr("ประตูเยือน")}<input className="mt-1 w-full rounded border p-2" disabled={locked} min="0" onChange={(event) => setScores({ ...scores, [match.id]: { ...result, away: event.target.value } })} type="number" value={result.away} /></label></div>{canSaveResult && !locked ? <ActionButton actionId={`league-match-save:${match.id}`} className="mt-3 rounded border px-3 py-2 text-sm font-bold" loadingLabel={tr("กำลังบันทึกผล…")} onClick={() => saveResult(match)} successLabel={tr("บันทึกผลแล้ว")} type="button">{tr("บันทึกผลการแข่งขัน")}</ActionButton> : null}<RescheduleHistoryPanel history={history} /></div>;
      })}</div>
      {error ? <p className="mt-3 text-sm font-bold text-red-700">{tr(error)}</p> : null}
      {state.status !== "completed" && initialMatches.length && !competitionCompleted ? <div className="mt-4 flex flex-wrap gap-2"><ActionButton actionId={`league-matchweek-draft:${competitionId}:${state.matchweek}`} className="rounded border border-[#061426] px-3 py-2 text-sm font-bold" disabled={saving} loadingLabel={tr("กำลังบันทึกร่าง…")} onClick={saveDraft} successLabel={tr("บันทึกร่างแล้ว")} type="button">{tr("บันทึกร่าง")}</ActionButton>{canConfirmPairings ? <ActionButton actionId={`league-matchweek-confirm:${competitionId}:${state.matchweek}`} className="rounded bg-[#061426] px-3 py-2 text-sm font-black text-[#f4d58a]" disabled={saving} loadingLabel={tr("กำลังยืนยัน…")} onClick={confirm} successLabel={tr("ยืนยันแล้ว")} type="button">{tr("ยืนยันคู่แข่งขัน Matchweek")} {state.matchweek}</ActionButton> : <ActionButton actionId={`league-matchweek-confirm:${competitionId}:${state.matchweek}`} className="rounded bg-emerald-100 px-3 py-2 text-sm font-black text-emerald-800" disabled loadingLabel={tr("กำลังยืนยัน…")} successLabel={tr("✓ ยืนยันคู่แข่งขันแล้ว")} type="button">{tr("✓ ยืนยันคู่แข่งขันแล้ว")}</ActionButton>}</div> : null}
    </> : null}
  </article>;
}

export function AdminLeagueCompetitionWorkspace({ competitionId, competitionStatus, initialConfig, initialMatches, initialMatchweeks, rescheduleHistory: initialRescheduleHistory, teams }: { competitionId: string; competitionStatus: string; initialConfig: StandardLeagueConfig | null; initialMatches: AdminCompetitionMatch[]; initialMatchweeks: StandardLeagueMatchweek[]; rescheduleHistory: StandardLeagueRescheduleHistory[]; teams: AdminCompetitionMatchTeam[] }) {
  const tr = useCopy();
  const router = useRouter();
  const { runAction } = useActionFeedback();
  const [config, setConfig] = useState(initialConfig);
  const [matches, setMatches] = useState(initialMatches);
  const [matchweeks, setMatchweeks] = useState(initialMatchweeks);
  const [rescheduleHistory, setRescheduleHistory] = useState(initialRescheduleHistory);
  const [rescheduleMatch, setRescheduleMatch] = useState<AdminCompetitionMatch | null>(null);
  const [preview, setPreview] = useState<LeagueFixturePlan | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState({ drawPoints: initialConfig?.drawPoints ?? 1, lossPoints: initialConfig?.lossPoints ?? 0, standingsPolicyKey: "standard_league_v1" as const, winPoints: initialConfig?.winPoints ?? 3 });
  const [selectedChampionId, setSelectedChampionId] = useState("");
  const [championReason, setChampionReason] = useState("");
  const teamMap = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const leagueMatches = matches.filter((match) => !config || match.league_fixture_version === config.fixtureVersion);
  const historyByMatch = useMemo(() => rescheduleHistory.reduce((history, entry) => { const entries = history.get(entry.matchId) ?? []; entries.push(entry); history.set(entry.matchId, entries); return history; }, new Map<string, StandardLeagueRescheduleHistory[]>()), [rescheduleHistory]);
  const structuralMaximum = Math.max(0, ...leagueMatches.map((match) => match.originalMatchweek ?? match.matchweek ?? 0));
  const matchweeksByNumber = new Map(matchweeks.map((state) => [state.matchweek, state]));
  const allWeeks = Array.from(new Set([...matchweeks.map((state) => state.matchweek), ...leagueMatches.map(effectiveWeek)])).filter((week) => week > 0).sort((a, b) => a - b);
  const standings = calculateStandardLeagueStandings({ config: config ?? settings, matches: leagueMatches.map((match) => ({ awayScore: match.away_score, awayTeamId: match.away_team_id, fixtureKey: match.league_fixture_key ?? null, homeScore: match.home_score, homeTeamId: match.home_team_id, status: match.status })), teams: teams.map((team) => ({ id: team.id, name: team.name })) });
  const expectedFixtureCount = config ? teams.length * (teams.length - 1) / 2 * config.legs : 0;
  const championResolution = config ? resolveStandardLeagueChampion({ config, expectedFixtureCount, matches: leagueMatches.map((match) => ({ awayScore: match.away_score, fixtureKey: match.league_fixture_key ?? null, homeScore: match.home_score, status: match.status })), standings: standings.rows }) : { reason: "ยังไม่ได้ตั้งค่าลีก", status: "pending" as const };
  const effectiveWeeks = Array.from(new Set(leagueMatches.map(effectiveWeek).filter((week) => week > 0)));
  const incompleteWeeks = effectiveWeeks.filter((week) => matchweeksByNumber.get(week)?.status !== "completed");
  const unresolvedFinalRequirements = [
    leagueMatches.length !== expectedFixtureCount ? tr("จำนวนคู่แข่งขันไม่ครบ ({actual}/{expected})", { actual: leagueMatches.length, expected: expectedFixtureCount }) : "",
    leagueMatches.filter((match) => !["finished", "completed"].includes(match.status)).length ? tr("ยังมีผลการแข่งขันที่ไม่จบ") : "",
    incompleteWeeks.length ? tr("Matchweek {weeks} ยังไม่แข่งขันครบ", { weeks: incompleteWeeks.join(", ") }) : "",
    standings.rows.length !== teams.length || new Set(standings.rows.map((row) => row.teamId)).size !== teams.length ? tr("ตารางคะแนนมีข้อมูลทีมไม่ครบหรือซ้ำ") : "",
  ].filter(Boolean);
  const eligibleChampionIds = championResolution.status === "champion"
    ? [championResolution.championTeamId]
    : championResolution.status === "needs_admin_resolution"
      ? championResolution.candidateTeamIds
      : [];
  const championConfirmed = Boolean(config?.championTeamId && config.championConfirmedByLabel && eligibleChampionIds.includes(config.championTeamId));
  const totalGoals = leagueMatches.reduce((sum, match) => sum + (match.home_score ?? 0) + (match.away_score ?? 0), 0);
  const finishedFixtureCount = leagueMatches.filter((match) => ["finished", "completed"].includes(match.status)).length;
  const workflow = calculateLeagueCompetitionWorkflow({ competitionStatus, config, matches: leagueMatches.map((match) => ({ awayScore: match.away_score, awayTeamId: match.away_team_id, fixtureKey: match.league_fixture_key ?? null, homeScore: match.home_score, homeTeamId: match.home_team_id, status: match.status })), matchweeks, plan: preview, standings: standings.rows, teamCount: teams.length });
  const summary = calculateLeagueMatchweekSummary(matchweeks);
  const scheduleReadiness = calculateLeagueMatchweekReadiness(leagueMatches.map((match) => ({ matchDate: match.match_date, venue: match.venue })));
  const saveSettings = async () => { setSaving(true); const result = await runAction({ errorMessage: (value) => !value.ok ? value.error ?? "บันทึกไม่สำเร็จ" : null, id: `league-settings:${competitionId}`, loadingMessage: "กำลังบันทึกการตั้งค่า...", successMessage: "บันทึกการตั้งค่าลีกแล้ว" }, () => saveStandardLeagueConfigDraft(competitionId, settings)); setSaving(false); if (!result?.ok) { setError(result?.error ?? "บันทึกไม่สำเร็จ"); return; } setConfig(result.config ?? null); };
  const createPreview = async () => { const result = await runAction({ errorMessage: (value) => !value.ok ? value.error ?? "สร้างตัวอย่างไม่สำเร็จ" : null, id: `league-structure-preview:${competitionId}`, loadingMessage: "กำลังสร้างตัวอย่าง...", successMessage: "สร้างตัวอย่างโครงสร้างแล้ว" }, () => generateStandardLeagueFixturePreview(competitionId)); if (!result?.ok || !result.plan) { setError(result?.error ?? "สร้างตัวอย่างไม่สำเร็จ"); return; } setPreview(result.plan); };
  const confirmStructure = async () => { const result = await runAction({ errorMessage: (value) => !value.ok ? value.error ?? "ยืนยันโครงสร้างไม่สำเร็จ" : null, id: `league-structure-confirm:${competitionId}`, loadingMessage: "กำลังยืนยันโครงสร้าง...", successMessage: "ยืนยันโครงสร้างการแข่งขันแล้ว" }, () => confirmStandardLeagueFixtures(competitionId)); if (!result?.ok) { setError(result?.error ?? "ยืนยันโครงสร้างไม่สำเร็จ"); return; } setConfig(result.config ?? null); router.refresh(); };
  const confirmChampion = async () => {
    const championTeamId = selectedChampionId || (championResolution.status === "champion" ? championResolution.championTeamId : "");
    const result = await runAction({ errorMessage: (value) => !value.ok ? value.error ?? "ยืนยันแชมป์ไม่สำเร็จ" : null, id: `league-champion-confirm:${competitionId}`, loadingMessage: "กำลังยืนยันแชมป์…", successMessage: "ยืนยันแชมป์แล้ว" }, () => confirmStandardLeagueChampion(competitionId, championTeamId, championReason));
    if (!result?.ok) { setError(result?.error ?? "ยืนยันแชมป์ไม่สำเร็จ"); return; }
    setConfig(result.config ?? null); router.refresh();
  };
  const completeSeason = async () => {
    if (!window.confirm(tr("ตรวจสอบแล้วว่าผลการแข่งขันและแชมป์ถูกต้อง ต้องการปิดฤดูกาลใช่หรือไม่"))) return;
    const result = await runAction({ errorMessage: (value) => !value.ok ? value.error ?? "ปิดฤดูกาลไม่สำเร็จ" : null, id: `league-complete:${competitionId}`, loadingMessage: "กำลังปิดฤดูกาล…", successMessage: "ปิดฤดูกาลแล้ว" }, () => completeStandardLeagueCompetition(competitionId));
    if (!result?.ok) { setError(result?.error ?? "ปิดฤดูกาลไม่สำเร็จ"); return; }
    router.refresh();
  };
  const persistWeek = (weekMatches: AdminCompetitionMatch[], state: StandardLeagueMatchweek) => { setMatches((current) => current.map((match) => weekMatches.find((next) => next.id === match.id) ?? match)); setMatchweeks((current) => { const remaining = current.filter((item) => item.matchweek !== state.matchweek); return [...remaining, state].sort((a, b) => a.matchweek - b.matchweek); }); };
  const handleRescheduleSaved = (result: Awaited<ReturnType<typeof rescheduleStandardLeagueMatch>>) => {
    if (!result.success) return;
    setMatches((current) => current.map((match) => match.id === result.updatedMatch.id ? { ...match, ...result.updatedMatch } : match));
    setMatchweeks((current) => {
      const updates = [result.sourceMatchweekState, result.targetMatchweekState].filter((state): state is StandardLeagueMatchweek => state !== null);
      const next = new Map(current.map((state) => [state.matchweek, state]));
      updates.forEach((state) => next.set(state.matchweek, state));
      return Array.from(next.values()).sort((a, b) => a.matchweek - b.matchweek);
    });
    setRescheduleHistory((current) => [result.history, ...current.filter((entry) => entry.id !== result.history.id)]);
    setRescheduleMatch(null);
    router.refresh();
  };
  return <section className="mx-auto w-full max-w-7xl space-y-5 px-4 pb-12 sm:px-6 lg:px-10">
    {rescheduleMatch ? <RescheduleModal competitionId={competitionId} match={rescheduleMatch} onClose={() => setRescheduleMatch(null)} onSaved={handleRescheduleSaved} structuralMaximum={structuralMaximum} teams={teamMap} /> : null}
    <div className="cc-step">{tr("cc.next")} <strong>{tr(workflow.find(step=>step.state==="current")?.label ?? (competitionStatus==="completed"?"Completed":"cc.setup"))}</strong></div>
    <nav className="cc-nav" aria-label={tr("cc.manage")}>
      <a href="#league-teams">{tr("Teams")}</a><a href="#league-setup">{tr("cc.setup")}</a>
      {config?.fixtureStatus === "confirmed" && <a href="#league-results">{tr("cc.matchday")}</a>}
      <a href="#league-table">{tr("cc.standings")}</a><a href="#league-finish">{tr("cc.close")}</a>
    </nav>
    {error ? <p className="rounded bg-red-50 p-3 text-sm font-bold text-red-700">{tr(error)}</p> : null}
    <details className="cc-fold" open={!teams.length}><summary>{tr("Teams")} · {teams.length}</summary>
      <section id="league-teams" className="rounded-lg border bg-white p-4"><div className="flex items-center justify-between"><h2 className="text-xl font-black">{tr("ทีมที่เข้าแข่งขัน")}</h2><Link className="rounded bg-[#061426] px-3 py-2 text-sm font-bold text-[#f4d58a]" href={`/admin/teams?competition=${competitionId}`}>{tr("จัดการทีม")}</Link></div><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{teams.map((team) => <div className="flex min-w-0 items-center gap-2 rounded border bg-slate-50 p-2" key={team.id}><TeamLogo className="!size-8" initials={team.name.slice(0, 2)} logoUrl={team.logo_url ?? ""} teamName={team.name} /><span className="truncate text-sm font-bold">{team.name}</span></div>)}</div></section>
    </details>
    <details className="cc-fold" open={config?.fixtureStatus !== "confirmed"}><summary>{tr("ตั้งค่าลีก")}</summary>
      <p id="league-setup">{tr("ลีก 1 เลก · ทุกทีมพบกันครั้งเดียว · แข่งขันสนามกลาง")}</p>
      <section className="rounded-lg border bg-white p-4"><h2 className="text-xl font-black">{tr("ตั้งค่าลีก")}</h2>{config?.fixtureStatus === "confirmed" ? <p className="mt-2 text-sm font-bold text-emerald-700">{tr("ยืนยันโครงสร้างแล้ว")}</p> : <><p className="mt-2 text-sm">{tr("ทุกทีมพบกันครั้งเดียว · วัน เวลา สนาม และลำดับเจ้าบ้าน/ทีมเยือนกำหนดทีละ Matchweek ได้")}</p><div className="mt-3 grid gap-2 sm:grid-cols-3">{(["winPoints", "drawPoints", "lossPoints"] as const).map((key) => <label className="text-sm font-bold" key={key}>{tr(key === "winPoints" ? "คะแนนชนะ" : key === "drawPoints" ? "คะแนนเสมอ" : "คะแนนแพ้")}<input className="mt-1 w-full rounded border p-2" min="0" onChange={(event) => setSettings({ ...settings, [key]: Number(event.target.value) })} type="number" value={settings[key]} /></label>)}</div><ActionButton actionId={`league-settings:${competitionId}`} className="mt-3 rounded bg-[#061426] px-3 py-2 text-sm font-black text-[#f4d58a]" disabled={saving} loadingLabel={tr("กำลังบันทึก…")} onClick={saveSettings} successLabel={tr("บันทึกแล้ว")} type="button">{tr("บันทึกการตั้งค่าลีก")}</ActionButton></>}</section>
      <section className="rounded-lg border bg-white p-4"><h2 className="text-xl font-black">{tr("โครงสร้างการแข่งขัน")}</h2>{config?.fixtureStatus === "confirmed" ? <p className="mt-2 text-sm font-bold text-emerald-700">{tr("สร้างคู่และ Matchweek ครบทั้งฤดูกาลแล้ว")}</p> : <><ActionButton actionId={`league-structure-preview:${competitionId}`} className="mt-3 rounded border px-3 py-2 text-sm font-bold" loadingLabel={tr("กำลังสร้าง…")} onClick={createPreview} successLabel={tr("สร้างแล้ว")} type="button">{tr("สร้างตัวอย่างโครงสร้าง")}</ActionButton>{preview ? <><p className="mt-3 text-sm font-bold">{preview.summary.roundCount} {tr("Matchweek ·")} {preview.summary.fixtureCount} {tr("คู่")}</p><ActionButton actionId={`league-structure-confirm:${competitionId}`} className="mt-3 rounded bg-[#061426] px-3 py-2 text-sm font-black text-[#f4d58a]" loadingLabel={tr("กำลังยืนยัน…")} onClick={confirmStructure} successLabel={tr("ยืนยันแล้ว")} type="button">{tr("ยืนยันโครงสร้างการแข่งขัน")}</ActionButton></> : null}</>}</section>
    </details>
    {config?.fixtureStatus === "confirmed" ? <section id="league-results" className="space-y-4"><div className="rounded-lg border bg-white p-4"><h2 className="text-xl font-black">{tr("จัดการโปรแกรมราย Matchweek")}</h2><p className="mt-1 text-sm text-slate-600">{tr("ยืนยันคู่แข่งขันแล้ว")} {summary.confirmed}/{matchweeks.length} {tr("Matchweek · ข้อมูลพร้อม")} {scheduleReadiness.readyMatches}/{scheduleReadiness.totalMatches} {tr("คู่ · รอกำหนด")} {scheduleReadiness.incompleteMatches} {tr("คู่ · แข่งขันครบแล้ว")} {summary.completed} {tr("Matchweek")}</p></div>{allWeeks.map((week) => { const state = matchweeksByNumber.get(week) ?? { confirmedAt: null, confirmedBy: null, matchweek: week, status: "unconfigured" as const, updatedAt: null }; const weekMatches = leagueMatches.filter((match) => effectiveWeek(match) === week); const moved = movedMatchweekCounts(leagueMatches.map((match) => ({ id: match.id, originalMatchweek: match.originalMatchweek ?? match.matchweek ?? 0, scheduledMatchweek: match.scheduledMatchweek })), week); const structuralMatches = leagueMatches.filter((match) => (match.originalMatchweek ?? match.matchweek) === week); return <MatchweekSection competitionId={competitionId} competitionStatus={competitionStatus} historyByMatch={historyByMatch} initialMatches={weekMatches} isSourceWeekEmpty={structuralMatches.length > 0 && weekMatches.length === 0} key={`${week}-${state.status}-${state.updatedAt ?? ""}-${weekMatches.map((match) => `${match.id}:${effectiveWeek(match)}`).join("|")}`} movedOutCount={moved.movedOut} onPersisted={persistWeek} onReschedule={setRescheduleMatch} state={state} supplemental={isSupplementalMatchweek(week, structuralMaximum)} teams={teamMap} />; })}</section> : null}
    <section id="league-table" className="rounded-lg border bg-white p-4"><h2 className="text-xl font-black">{tr("ตารางคะแนน")}</h2><div className="mt-3 overflow-x-auto"><table className="min-w-[620px] w-full text-sm"><thead><tr><th>#</th><th>{tr("ทีม")}</th><th>{tr("แข่ง")}</th><th>{tr("ชนะ")}</th><th>{tr("เสมอ")}</th><th>{tr("แพ้")}</th><th>{tr("ได้")}</th><th>{tr("เสีย")}</th><th>+/-</th><th>{tr("คะแนน")}</th></tr></thead><tbody>{standings.rows.map((row, index) => <tr className="border-t" key={row.teamId}><td>{index + 1}</td><td className="py-2 font-bold">{row.teamName}</td><td>{row.played}</td><td>{row.wins}</td><td>{row.draws}</td><td>{row.losses}</td><td>{row.goalsFor}</td><td>{row.goalsAgainst}</td><td>{row.goalDifference}</td><td className="font-black">{row.points}</td></tr>)}</tbody></table></div></section>
    <section id="league-finish" className="rounded-lg border bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-black">{tr("Champion")}</h2><span className={`rounded-full px-2 py-1 text-xs font-black ${competitionStatus === "completed" ? "bg-emerald-100 text-emerald-800" : championConfirmed ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>{competitionStatus === "completed" ? tr("Completed · การแข่งขันเสร็จสิ้น") : championConfirmed ? tr("ยืนยันแล้ว") : tr("รอยืนยัน")}</span></div>{unresolvedFinalRequirements.length ? <div className="mt-3 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"><p className="font-black">{tr("ยังไม่พร้อมสรุปแชมป์")}</p><ul className="mt-1 list-disc pl-5">{unresolvedFinalRequirements.map((item) => <li key={item}>{item}</li>)}</ul></div> : <><div className="mt-3 grid gap-2 sm:grid-cols-3">{standings.rows.slice(0, 3).map((row, index) => <div className="rounded border bg-slate-50 p-3" key={row.teamId}><p className="text-xs font-bold text-slate-500">{index === 0 ? tr("Champion") : index === 1 ? tr("Runner-up") : tr("Third place")}</p><p className="mt-1 font-black">{row.teamName}</p><p className="mt-1 text-xs text-slate-600">{row.points} {tr("คะแนน ·")} {row.wins} {tr("ชนะ")} {row.draws} {tr("เสมอ")} {row.losses} {tr("แพ้ · ได้")} {row.goalsFor} {tr("เสีย")} {row.goalsAgainst} · {row.goalDifference >= 0 ? "+" : ""}{row.goalDifference}</p></div>)}</div>{championResolution.status === "needs_admin_resolution" ? <div className="mt-3 rounded border border-amber-300 bg-amber-50 p-3"><p className="text-sm font-black text-amber-950">{tr("ต้องให้แอดมินตัดสิน:")} {tr(championResolution.reason)}</p><label className="mt-2 block text-sm font-bold">{tr("เลือก Champion")}<select className="mt-1 w-full rounded border p-2" disabled={competitionStatus === "completed"} onChange={(event) => setSelectedChampionId(event.target.value)} value={selectedChampionId}>{championResolution.candidateTeamIds.map((teamId) => <option key={teamId} value={teamId}>{nameFor(teamMap, teamId)}</option>)}</select></label><label className="mt-2 block text-sm font-bold">{tr("เหตุผลการตัดสิน")}<input className="mt-1 w-full rounded border p-2" disabled={competitionStatus === "completed"} onChange={(event) => setChampionReason(event.target.value)} value={championReason} /></label></div> : null}{championResolution.status === "champion" && !championConfirmed ? <p className="mt-3 text-sm text-slate-700">{tr("ระบบคำนวณผู้นำตาม คะแนน · ผลต่างประตู · ประตูได้ · จำนวนชนะ:")} <strong>{nameFor(teamMap, championResolution.championTeamId)}</strong></p> : null}{championConfirmed ? <p className="mt-3 text-sm font-bold text-emerald-800">{tr("ยืนยันแชมป์:")} {nameFor(teamMap, config?.championTeamId ?? "")}{config?.championConfirmedByLabel ? ` · ${config.championConfirmedByLabel}` : ""}</p> : null}{competitionStatus !== "completed" && !championConfirmed ? <ActionButton actionId={`league-champion-confirm:${competitionId}`} className="mt-3 rounded bg-[#061426] px-3 py-2 text-sm font-black text-[#f4d58a]" disabled={!eligibleChampionIds.length} loadingLabel={tr("กำลังยืนยันแชมป์…")} onClick={confirmChampion} successLabel={tr("ยืนยันแชมป์แล้ว")} type="button">{tr("ยืนยันแชมป์")}</ActionButton> : null}{competitionStatus !== "completed" && championConfirmed ? <ActionButton actionId={`league-complete:${competitionId}`} className="mt-3 rounded bg-emerald-700 px-3 py-2 text-sm font-black text-white" loadingLabel={tr("กำลังปิดฤดูกาล…")} onClick={completeSeason} successLabel={tr("ปิดฤดูกาลแล้ว")} type="button">{tr("ปิดฤดูกาล")}</ActionButton> : null}</>}</section>
    <section className="rounded-lg border bg-white p-4"><h2 className="text-xl font-black">{tr("สรุปฤดูกาล")}</h2><div className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4"><p><span className="text-slate-500">{tr("จำนวนทีม")}</span><br /><strong>{teams.length} {tr("ทีม")}</strong></p><p><span className="text-slate-500">{tr("จำนวน Matchweek")}</span><br /><strong>{effectiveWeeks.length} {tr("สัปดาห์")}</strong></p><p><span className="text-slate-500">{tr("แมตช์ที่จบ")}</span><br /><strong>{finishedFixtureCount}/{leagueMatches.length} {tr("คู่")}</strong></p><p><span className="text-slate-500">{tr("ประตูรวม")}</span><br /><strong>{totalGoals} {tr("ประตู ·")} {finishedFixtureCount ? (totalGoals / finishedFixtureCount).toFixed(2) : "0.00"} {tr("ต่อนัด")}</strong></p><p><span className="text-slate-500">{tr("Champion")}</span><br /><strong>{championConfirmed ? nameFor(teamMap, config?.championTeamId ?? "") : tr("รอยืนยัน")}</strong></p><p><span className="text-slate-500">{tr("Runner-up")}</span><br /><strong>{standings.rows[1]?.teamName ?? "-"}</strong></p><p><span className="text-slate-500">{tr("Third place")}</span><br /><strong>{standings.rows[2]?.teamName ?? "-"}</strong></p><p><span className="text-slate-500">{tr("ชนะมากที่สุด")}</span><br /><strong>{standings.rows[0] ? `${standings.rows[0].teamName} · ${standings.rows[0].wins} นัด` : "-"}</strong></p><p><span className="text-slate-500">{tr("ยิงประตูมากที่สุด")}</span><br /><strong>{[...standings.rows].sort((left, right) => right.goalsFor - left.goalsFor)[0] ? `${[...standings.rows].sort((left, right) => right.goalsFor - left.goalsFor)[0].teamName} · ${[...standings.rows].sort((left, right) => right.goalsFor - left.goalsFor)[0].goalsFor} ประตู` : "-"}</strong></p></div></section>
  </section>;
}
