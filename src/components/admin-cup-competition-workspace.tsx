"use client";

import { useCopy } from "@/i18n/admin-client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, type MouseEvent, useEffect, useMemo, useState, useTransition } from "react";
import { Boxes, CalendarDays, CheckCircle2, Circle, Crown, Flag, ListChecks, LockKeyhole, ShieldCheck, Swords, Trophy, UsersRound } from "lucide-react";
import { updateMatch } from "@/app/admin/matches/actions";
import { approveCupQualification, reopenCupQualification, saveCupQualificationSettings, type ApprovedQualificationSummary } from "@/app/admin/competitions/[id]/qualification-actions";
import { AdminCompetitionGroupsManager, type AdminCompetitionGroup, type AdminCompetitionGroupTeam } from "@/components/admin-competition-groups-manager";
import { AdminCompetitionTreeEngineV2 } from "@/components/admin-competition-tree-engine-v2";
import { TeamLogo } from "@/components/team-logo";
import { useActionFeedback } from "@/components/admin-action-feedback";
import { calculateCupQualification } from "@/lib/cup-qualification";
import { calculateCupCompetitionWorkflow, type CouncilWorkflowPartition, type CupCompetitionWorkflowStep } from "@/lib/cup-competition-workflow";
import { calculateCompetitionStructure } from "@/lib/competition-structure";
import { sortTeamsByName } from "@/lib/team-sort";
import type { CompetitionEngineV2Config, CompetitionKnockoutMatchV2 } from "@/app/admin/competitions/[id]/competition-engine-v2-actions";
import type { CompetitionEngineV2Integrity } from "@/lib/competition-engine-v2-state";
import type { CompetitionTreeNode, CompetitionTreeSummary } from "@/lib/competition-tree";
import type { AdminCompetitionMatch, AdminCompetitionMatchTeam } from "@/components/admin-competition-match-manager";

type MatchForm = { awayScore: string; homeScore: string; matchDate: string; status: "finished" | "scheduled"; venue: string };

function asDateInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { dateStyle: "short", hour: "2-digit", hour12: false, minute: "2-digit", timeZone: "Asia/Bangkok" }).formatToParts(date);
  const byType = new Map(parts.map((part) => [part.type, part.value]));
  return `${byType.get("year")}-${byType.get("month")}-${byType.get("day")}T${byType.get("hour")}:${byType.get("minute")}`;
}

function formFromMatch(match: AdminCompetitionMatch): MatchForm {
  return {
    awayScore: match.away_score === null ? "" : String(match.away_score),
    homeScore: match.home_score === null ? "" : String(match.home_score),
    matchDate: asDateInput(match.match_date),
    status: match.status === "finished" ? "finished" : "scheduled",
    venue: match.venue ?? "",
  };
}

function number(value: string) { return value.trim() === "" ? null : Number(value); }

function compactMatchDate(value: string | null, locale: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }).format(date);
}

function CupGroupMatchCard({
  away,
  home,
  match,
  onEditingChange,
  onSave,
}: {
  away: AdminCompetitionMatchTeam | undefined;
  home: AdminCompetitionMatchTeam | undefined;
  match: AdminCompetitionMatch;
  onEditingChange?: (editing: boolean) => void;
  onSave: (match: AdminCompetitionMatch, draft: MatchForm) => Promise<{ error?: string; ok: boolean }>;
}) {
  const tr = useCopy();
  const [draft, setDraft] = useState(() => formFromMatch(match));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const isFinished = match.status === "finished";
  const hasScore = match.home_score !== null && match.away_score !== null;
  const isDraw = hasScore && match.home_score === match.away_score;
  const winner = !isDraw && hasScore
    ? match.home_score! > match.away_score! ? home : away
    : undefined;

  function cancelEdit() {
    setDraft(formFromMatch(match));
    setError("");
    setSaved(false);
    setEditing(false);
    onEditingChange?.(false);
  }

  function updateDraft(patch: Partial<MatchForm>) {
    setError("");
    setSaved(false);
    setDraft((current) => ({ ...current, ...patch }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const result = await onSave(match, draft);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "ไม่สามารถบันทึกแมตช์ได้");
      return;
    }
    setSaved(true);
    setEditing(false);
    onEditingChange?.(false);
  }

  if (isFinished && !editing) {
    const date = compactMatchDate(match.match_date, tr.locale);
    return (
      <article className="min-w-0 rounded-md border border-emerald-200 bg-emerald-50/40 px-2.5 py-2" id={`group-match-${match.id}`}>
        <div className="flex min-w-0 items-center gap-2">
          <span aria-label={tr("จบการแข่งขัน")} className="size-2 shrink-0 rounded-full bg-emerald-600" title={tr("จบการแข่งขัน")} />
          <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
            <div className={`flex min-w-0 items-center gap-1.5 ${winner?.id === home?.id ? "font-black text-[#061426]" : "text-slate-700"}`}><TeamLogo className="!size-7 shrink-0 bg-[#061426]" initials={(home?.short_name || home?.name || "ทีม").slice(0, 3)} logoUrl={home?.logo_url ?? ""} teamName={home?.name ?? "ทีมเหย้า"} /><span className="min-w-0 break-words text-sm leading-4">{home?.name ?? "ทีมเหย้า"}</span></div>
            <p className="rounded border border-emerald-200 bg-white px-2 py-1 text-center text-lg font-black tabular-nums text-[#061426]">{hasScore ? `${match.home_score}-${match.away_score}` : "-"}</p>
            <div className={`flex min-w-0 items-center justify-end gap-1.5 text-right ${winner?.id === away?.id ? "font-black text-[#061426]" : "text-slate-700"}`}><span className="min-w-0 break-words text-sm leading-4">{away?.name ?? "ทีมเยือน"}</span><TeamLogo className="!size-7 shrink-0 bg-[#061426]" initials={(away?.short_name || away?.name || "ทีม").slice(0, 3)} logoUrl={away?.logo_url ?? ""} teamName={away?.name ?? "ทีมเยือน"} /></div>
          </div>
          <button aria-label={tr("แก้ไขผลการแข่งขัน")} className="min-h-8 shrink-0 rounded border border-emerald-200 bg-white px-2 py-1 text-xs font-black text-emerald-800" onClick={() => { setSaved(false); setEditing(true); onEditingChange?.(true); }} type="button">{tr("แก้ไข")}</button>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] font-bold leading-4 text-slate-600"><span>{isDraw ? tr("เสมอ") : winner ? `ผู้ชนะ: ${winner.name}` : tr("รอผลสกอร์")}</span>{date ? <span>{date}</span> : null}{match.venue ? <span>{match.venue}</span> : null}{saved ? <span className="text-emerald-800">{tr("บันทึกแล้ว")}</span> : null}</div>
      </article>
    );
  }

  return (
    <form className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3" id={`group-match-${match.id}`} onSubmit={save}>
      <div className="grid gap-3 sm:grid-cols-2">{[{ key: "homeScore", team: home }, { key: "awayScore", team: away }].map(({ key, team }) => <label className="flex min-w-0 items-center gap-3 rounded-md border border-slate-200 bg-white p-3 text-sm font-black" key={key}><TeamLogo className="!size-9 shrink-0 bg-[#061426]" initials={(team?.short_name || team?.name || "ทีม").slice(0, 3)} logoUrl={team?.logo_url ?? ""} teamName={team?.name ?? "ทีม"} /><span className="min-w-0 flex-1 break-words">{team?.name ?? "ทีม"}</span><input className="min-h-11 w-16 shrink-0 rounded-md border border-slate-200 px-2 text-center" max="999" min="0" onChange={(event) => updateDraft({ [key]: event.target.value })} step="1" type="number" value={draft[key as "homeScore" | "awayScore"]} /></label>)}</div>
      {(draft.homeScore !== "" || draft.awayScore !== "") && draft.status !== "finished" ? <p className="mt-3 rounded-md border border-[#d8ad45]/35 bg-[#fff7e6] px-3 py-2 text-xs font-bold text-[#8a6418]">{tr("มีสกอร์แล้ว แต่ยังไม่ยืนยันจบการแข่งขัน")}</p> : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-3"><label className="grid min-w-0 gap-1 text-xs font-black">{tr("วันและเวลา")}<input className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 px-3" onChange={(event) => updateDraft({ matchDate: event.target.value })} type="datetime-local" value={draft.matchDate} /></label><label className="grid min-w-0 gap-1 text-xs font-black">{tr("สนาม")}<input className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 px-3" onChange={(event) => updateDraft({ venue: event.target.value })} value={draft.venue} /></label><label className="grid min-w-0 gap-1 text-xs font-black">{tr("สถานะ")}<select className="min-h-11 w-full rounded-md border border-slate-200 px-3" onChange={(event) => updateDraft({ status: event.target.value as MatchForm["status"] })} value={draft.status}><option value="scheduled">{tr("รอแข่งขัน")}</option><option value="finished">{tr("จบการแข่งขัน")}</option></select></label></div>
      {error ? <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-800">{tr(error)}</p> : null}
      {saved ? <p className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">{draft.status === "finished" ? tr("บันทึกแล้ว ตารางคะแนนและทีมผ่านเข้ารอบอัปเดตทันที") : tr("บันทึกแล้ว")}</p> : null}
      <div className="mt-3 flex flex-wrap justify-end gap-2">{isFinished ? <button className="min-h-11 rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-black text-[#061426]" disabled={saving} onClick={cancelEdit} type="button">{tr("ยกเลิก")}</button> : null}<button className="min-h-11 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] disabled:opacity-60" disabled={saving} type="submit">{saving ? tr("กำลังบันทึก...") : saved ? tr("บันทึกแล้ว") : tr("บันทึกแมตช์")}</button></div>
    </form>
  );
}

function CupGroupProgram({
  group,
  matches,
  onSave,
  teamsById,
}: {
  group: AdminCompetitionGroup;
  matches: AdminCompetitionMatch[];
  onSave: (match: AdminCompetitionMatch, draft: MatchForm) => Promise<{ error?: string; ok: boolean }>;
  teamsById: Map<string, AdminCompetitionMatchTeam>;
}) {
  const tr = useCopy();
  const [finishedCollapsed, setFinishedCollapsed] = useState(false);
  const [editingMatchId, setEditingMatchId] = useState("");
  const groupMatches = matches.filter((match) => match.competition_stage === "group" && match.group_id === group.id);
  const finishedMatches = groupMatches.filter((match) => match.status === "finished");
  const displayedMatches = finishedCollapsed ? groupMatches.filter((match) => match.status !== "finished") : groupMatches;
  const finishedGoals = finishedMatches.reduce((total, match) => total + (match.home_score ?? 0) + (match.away_score ?? 0), 0);
  return (
    <section className="mt-5 min-w-0 border-t border-slate-200 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-lg font-black text-[#061426]">{tr("โปรแกรมการแข่งขัน")}</h4>{finishedMatches.length ? <button className="min-h-10 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm font-black text-[#061426] disabled:opacity-50" disabled={Boolean(editingMatchId)} onClick={() => setFinishedCollapsed((current) => !current)} title={editingMatchId ? tr("ปิดการแก้ไขผลก่อนพับรายการ") : undefined} type="button">{finishedCollapsed ? tr("แสดงผลการแข่งขัน") : tr("พับผลการแข่งขัน")}</button> : null}</div>
      {finishedCollapsed ? <p className="mt-2 text-xs font-bold text-slate-600">{tr("จบแล้ว")} {finishedMatches.length} {tr("นัด")}{finishedMatches.length ? ` · รวม ${finishedGoals} ประตู` : ""}</p> : null}
      <div className="mt-3 grid gap-3">
        {groupMatches.length ? displayedMatches.map((match) => <CupGroupMatchCard away={teamsById.get(match.away_team_id)} home={teamsById.get(match.home_team_id)} key={match.id} match={match} onEditingChange={(editing) => setEditingMatchId(editing ? match.id : "")} onSave={onSave} />) : <p className="rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-600">{tr("ยังไม่มีโปรแกรมของกลุ่มนี้ กด “สร้างโปรแกรมการแข่งขัน” ด้านบน")}</p>}
      </div>
    </section>
  );
}

function CupQualificationPanel({ competitionId, config, groups, matches, teams }: { competitionId: string; config: CompetitionEngineV2Config | null; groups: AdminCompetitionGroup[]; matches: AdminCompetitionMatch[]; teams: AdminCompetitionGroupTeam[] }) {
  const tr = useCopy();
  const router = useRouter();
  const { runAction } = useActionFeedback();
  const [enabled, setEnabled] = useState(config?.extraRankEnabled ?? false);
  const [rank, setRank] = useState(String(config?.extraRank ?? 3));
  const [count, setCount] = useState(String(config?.extraQualifierCount ?? 0));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [workflowState, setWorkflowState] = useState<"approved" | "editing" | "pending">(config?.qualificationStatus === "approved" ? "approved" : "pending");
  const [detailsOpen, setDetailsOpen] = useState(config?.qualificationStatus !== "approved");
  const [approvedSummary, setApprovedSummary] = useState<ApprovedQualificationSummary | null>(config?.qualificationSnapshotSummary ?? null);
  const [pending, startTransition] = useTransition();
  const result = useMemo(() => calculateCupQualification({ groups: groups as unknown as Record<string, unknown>[], matches: matches as unknown as Record<string, unknown>[], settings: { extraRankEnabled: enabled, extraRank: enabled ? Number(rank) : null, extraQualifierCount: enabled ? Number(count) : 0 }, teams: teams as unknown as Record<string, unknown>[] }), [count, enabled, groups, matches, rank, teams]);
  const approved = workflowState === "approved";
  const status = approved
    ? { className: "border-emerald-200 bg-emerald-50 text-emerald-800", icon: "✓", label: "อนุมัติแล้ว" }
    : workflowState === "editing"
      ? { className: "border-blue-200 bg-blue-50 text-blue-800", icon: "▣", label: "เปิดแก้ไข" }
      : { className: "border-[#d8ad45]/40 bg-[#fff7e6] text-[#8a6418]", icon: "◷", label: "รอการตรวจสอบ" };
  const approvedAt = config?.qualificationApprovedAt
    ? new Intl.DateTimeFormat(tr.locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }).format(new Date(config.qualificationApprovedAt))
    : null;
  const orderedGroups = useMemo(
    () => [...groups].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [groups],
  );
  const bestRanked = result.preview.filter((entry) => entry.type === "best_ranked");
  const configReady = config !== null;
  const automaticQualifierCount = groups.reduce((total, group) => total + group.qualifiers_count, 0);
  const totalKnockoutEntrants = automaticQualifierCount + (enabled ? Number(count) || 0 : 0);
  const structurePreview = useMemo(() => {
    try {
      return calculateCompetitionStructure({ entrantCount: totalKnockoutEntrants, entryMode: "bye", groupCount: groups.length, groupStageEnabled: true, qualifiersPerGroup: null, totalParticipantCount: teams.length });
    } catch {
      return null;
    }
  }, [groups.length, teams.length, totalKnockoutEntrants]);

  function save() {
    startTransition(async () => {
      const response = await runAction({ errorMessage: (value) => !value.ok ? value.error ?? "บันทึกกติกาไม่สำเร็จ" : null, id: `cup-qualification-settings:${competitionId}`, loadingMessage: "กำลังบันทึกกติกา...", successMessage: "บันทึกกติกาทีมผ่านเข้ารอบแล้ว" }, () => saveCupQualificationSettings(competitionId, enabled, enabled ? Number(rank) : null, enabled ? Number(count) : 0));
      if (!response?.ok) { setError(response?.error ?? "บันทึกไม่สำเร็จ"); return; }
      setError("");
      setMessage("บันทึกกติกาแล้ว");
      setWorkflowState("pending");
      router.refresh();
    });
  }

  function approve() {
    startTransition(async () => {
      const response = await runAction({ errorMessage: (value) => !value.ok ? value.error ?? "ยืนยันทีมผ่านเข้ารอบไม่สำเร็จ" : null, id: `cup-qualification-approve:${competitionId}`, loadingMessage: "กำลังยืนยันทีมผ่านเข้ารอบ...", successMessage: "ยืนยันทีมผ่านเข้ารอบแล้ว" }, () => approveCupQualification(competitionId));
      if (!response?.ok) { setError(response?.error ?? "ยืนยันไม่สำเร็จ"); return; }
      setError("");
      setMessage("ยืนยันทีมผ่านเข้ารอบแล้ว");
      setWorkflowState("approved");
      setApprovedSummary(response.summary ?? null);
      setDetailsOpen(false);
      router.refresh();
    });
  }

  function reopen() {
    startTransition(async () => {
      const response = await runAction({ errorMessage: (value) => !value.ok ? value.error ?? "เปิดแก้ไขทีมผ่านเข้ารอบไม่สำเร็จ" : null, id: `cup-qualification-reopen:${competitionId}`, loadingMessage: "กำลังเปิดให้แก้ไข...", successMessage: "เปิดให้แก้ไขทีมผ่านเข้ารอบแล้ว" }, () => reopenCupQualification(competitionId));
      if (!response?.ok) { setError(response?.error ?? "ยกเลิกการยืนยันไม่สำเร็จ"); return; }
      setError("");
      setMessage("เปิดให้แก้ไขรายชื่อทีมผ่านเข้ารอบแล้ว");
      setWorkflowState("editing");
      setApprovedSummary(null);
      setDetailsOpen(true);
      router.refresh();
    });
  }

  const snapshotSummary = approvedSummary ?? config?.qualificationSnapshotSummary ?? null;
  const approvedEntrants = snapshotSummary?.entrantCount ?? 0;
  const approvedCapacity = snapshotSummary?.bracketCapacity ?? 0;
  const approvedByeCount = snapshotSummary?.byeCount ?? 0;
  const approvedPlayInCount = snapshotSummary?.playInCount ?? 0;
  const approvedRoundCount = snapshotSummary?.roundCount ?? 0;
  const approvedExtraQualifierCount = snapshotSummary?.extraQualifierCount ?? 0;
  const approvedMatchCount = snapshotSummary?.knockoutMatchCount ?? 0;

  if (approved && !detailsOpen) {
    return (
      <section className="mx-auto w-full max-w-7xl scroll-mt-28 px-4 pb-10 sm:px-6 lg:px-10" id="cup-qualification">
        <article className="min-w-0 rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-black text-[#061426]">{tr("ทีมผ่านเข้ารอบ")}</h2><p className="mt-1 text-sm font-semibold text-emerald-900">{tr("อนุมัติแล้ว")}{config?.qualificationApprovedByLabel ? ` โดย ${config.qualificationApprovedByLabel}` : ""}{approvedAt ? ` · ${approvedAt}` : ""}</p></div><span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-black text-emerald-800"><span aria-hidden="true">✓</span>{tr("อนุมัติแล้ว")}</span></div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"><div className="rounded-md border border-emerald-200 bg-white px-3 py-2 text-sm font-bold"><span className="block text-xs text-slate-500">{tr("ทีมผ่านเข้ารอบ")}</span>{approvedEntrants || "-"}</div><div className="rounded-md border border-emerald-200 bg-white px-3 py-2 text-sm font-bold"><span className="block text-xs text-slate-500">{tr("ทีมอันดับเพิ่มเติม")}</span>{approvedExtraQualifierCount}</div><div className="rounded-md border border-emerald-200 bg-white px-3 py-2 text-sm font-bold"><span className="block text-xs text-slate-500">{tr("ขนาดสาย")}</span>{approvedCapacity || "-"}</div><div className="rounded-md border border-emerald-200 bg-white px-3 py-2 text-sm font-bold"><span className="block text-xs text-slate-500">{approvedPlayInCount ? tr("Play-in") : tr("Bye")}</span>{approvedPlayInCount || approvedByeCount || tr("ไม่มี")}</div><div className="rounded-md border border-emerald-200 bg-white px-3 py-2 text-sm font-bold"><span className="block text-xs text-slate-500">{tr("จำนวนรอบน็อกเอาต์")}</span>{approvedRoundCount || "-"}</div><div className="rounded-md border border-emerald-200 bg-white px-3 py-2 text-sm font-bold"><span className="block text-xs text-slate-500">{tr("จำนวนแมตช์")}</span>{approvedMatchCount || "-"}</div></div>
          <div className="mt-4 flex flex-wrap gap-2"><a className="inline-flex min-h-10 items-center rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-black text-[#061426]" href="#cup-workspace-nav">{tr("กลับเมนูลัด")}</a><button className="min-h-10 rounded-md border border-emerald-200 bg-white px-3 py-2 text-sm font-black text-emerald-800" onClick={() => setDetailsOpen(true)} type="button">{tr("แสดงรายละเอียด")}</button><button className="min-h-10 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-black text-blue-800 disabled:opacity-60" disabled={pending || !configReady} onClick={reopen} type="button">{tr("ยกเลิกการยืนยันเพื่อแก้ไข")}</button></div>
        </article>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-7xl scroll-mt-28 px-4 pb-10 sm:px-6 lg:px-10" id="cup-qualification">
      <article className="min-w-0 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-2xl font-black text-[#061426]">{tr("ทีมผ่านเข้ารอบ")}</h2>
            <p className="mt-1 text-sm font-semibold text-slate-600">{tr("ตรวจสอบรายชื่อก่อนนำไปใช้ในรอบน็อกเอาต์")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2"><a className="inline-flex min-h-10 items-center rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-black text-[#061426]" href="#cup-workspace-nav">{tr("กลับเมนูลัด")}</a><span className={`inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-black ${status.className}`}><span aria-hidden="true">{status.icon}</span>{tr(status.label)}</span>{approved ? <button className="min-h-10 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-black text-[#061426]" onClick={() => setDetailsOpen(false)} type="button">{tr("พับรายละเอียด")}</button> : null}</div>
        </div>

        {approved ? <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm font-semibold text-emerald-900"><p><strong>{tr("ผู้อนุมัติ:")}</strong> {config?.qualificationApprovedByLabel ?? "ผู้ดูแลระบบ"}</p>{approvedAt ? <p className="mt-1"><strong>{tr("วันเวลาอนุมัติ:")}</strong> {approvedAt}</p> : null}</div> : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <label className="flex min-h-11 items-center gap-2 text-sm font-bold"><input checked={enabled} disabled={approved} onChange={(event) => setEnabled(event.target.checked)} type="checkbox" />{tr("ใช้อันดับเพิ่มเติม")}</label>
          <label className="grid gap-1 text-sm font-bold">{tr("อันดับเพิ่มเติม")}<input className="min-h-11 rounded-md border border-slate-200 px-3 disabled:bg-slate-100" disabled={!enabled || approved} min="1" onChange={(event) => setRank(event.target.value)} type="number" value={rank} /></label>
          <label className="grid gap-1 text-sm font-bold">{tr("จำนวนทีม")}<input className="min-h-11 rounded-md border border-slate-200 px-3 disabled:bg-slate-100" disabled={!enabled || approved} min="0" onChange={(event) => setCount(event.target.value)} type="number" value={count} /></label>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-sm font-black text-[#061426]">{tr("กติกาทีมผ่านเข้ารอบ")}</p><p className="mt-1 text-xs font-semibold text-slate-600">{tr("ทีมเข้ารอบต่อกลุ่มใช้ค่าที่กำหนดไว้ในแต่ละกลุ่ม รวม")} {automaticQualifierCount} {tr("ทีม")}</p></div>
            {!approved ? <button className="min-h-11 rounded-md border border-slate-200 px-4 py-2 text-sm font-black text-[#061426] disabled:opacity-60" disabled={pending || !structurePreview} onClick={save} type="button">{tr("บันทึกกติกา")}</button> : null}
          </div>
        </div>

        {structurePreview ? <section className="mt-4 min-w-0 rounded-md border border-slate-200 bg-slate-50 p-3"><h3 className="text-sm font-black text-[#061426]">{tr("สรุปรอบน็อกเอาต์")}</h3><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"><div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold"><span className="block text-xs text-slate-500">{tr("ทีมเข้ารอบทั้งหมด")}</span>{structurePreview.qualifiedTeams}</div><div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold"><span className="block text-xs text-slate-500">{tr("ขนาดสาย")}</span>{structurePreview.bracketCapacity}</div>{structurePreview.byeNeeded ? <div className="rounded-md border border-[#d8ad45]/35 bg-white px-3 py-2 text-sm font-bold text-[#8a6418]"><span className="block text-xs text-slate-500">{tr("Bye")}</span>{structurePreview.byeNeeded}</div> : null}{structurePreview.preliminaryNeeded ? <div className="rounded-md border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-blue-800"><span className="block text-xs text-slate-500">{tr("Play-in")}</span>{structurePreview.preliminaryNeeded}</div> : null}<div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold"><span className="block text-xs text-slate-500">{tr("จำนวนรอบ")}</span>{structurePreview.roundCount}</div><div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold"><span className="block text-xs text-slate-500">{tr("จำนวนแมตช์")}</span>{structurePreview.totalMatches}</div></div></section> : <p className="mt-4 rounded-md border border-[#d8ad45]/35 bg-[#fff7e6] px-3 py-2 text-sm font-bold text-[#8a6418]">{tr("กำหนดทีมผ่านเข้ารอบรวมอย่างน้อย 2 ทีมก่อนบันทึกกติกา")}</p>}

        {result.unevenGroups ? <p className="mt-3 rounded-md border border-[#d8ad45]/35 bg-[#fff7e6] px-3 py-2 text-sm font-bold text-[#8a6418]">{tr("ขนาดกลุ่มไม่เท่ากัน จึงใช้คะแนนต่อเกมก่อนผลต่างประตูต่อเกม")}</p> : null}
        <div className="mt-5 grid gap-4">
          {orderedGroups.map((group) => {
            const entries = result.preview.filter((entry) => entry.type === "group_rank" && entry.groupId === group.id);
            const complete = result.groupComplete.get(group.id) === true;
            return (
              <section className="min-w-0 rounded-md border border-slate-200 bg-slate-50/60 p-3" key={group.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-black text-[#061426]">{group.label || group.name}</h3>
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-black ${complete ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-[#d8ad45]/40 bg-[#fff7e6] text-[#8a6418]"}`}><span aria-hidden="true">●</span>{complete ? tr("แข่งครบแล้ว") : tr("รอผลการแข่งขัน")}</span>
                </div>
                {entries.length ? <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">{entries.map((entry) => {
                  const rankStyle = entry.rank === 1
                    ? "border-l-[#d8ad45] bg-white"
                    : entry.rank === 2
                      ? "border-l-slate-300 bg-white"
                      : "border-l-slate-200 bg-white";
                  const badgeStyle = entry.rank === 1
                    ? "border-[#d8ad45]/40 bg-[#fff7e6] text-[#8a6418]"
                    : entry.rank === 2
                      ? "border-slate-200 bg-slate-100 text-slate-700"
                      : "border-slate-200 bg-slate-50 text-slate-700";
                  return <article className={`min-w-0 border border-slate-200 border-l-4 px-3 py-3 ${rankStyle}`} key={`${entry.label}-${entry.teamId}`}><div className="flex min-w-0 items-start justify-between gap-3"><div className="min-w-0"><p className="break-words text-sm font-black text-[#061426]">{entry.teamName}</p><p className="mt-1 text-xs font-bold text-slate-500">{tr("อันดับ")} {entry.rank}</p></div><span className={`shrink-0 rounded-full border px-2 py-1 text-xs font-black ${badgeStyle}`}>{entry.label}</span></div></article>;
                })}</div> : <p className="mt-3 text-sm font-semibold text-slate-600">{complete ? tr("ยังไม่มีทีมผ่านเข้ารอบจากกลุ่มนี้") : tr("รอผลการแข่งขันก่อนยืนยันทีมผ่านเข้ารอบ")}</p>}
              </section>
            );
          })}
          {bestRanked.length ? <section className="min-w-0 rounded-md border border-blue-200 bg-blue-50/40 p-3"><h3 className="text-base font-black text-[#061426]">{tr("ทีมอันดับเพิ่มเติมที่ดีที่สุด")}</h3><div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">{bestRanked.map((entry) => <article className="min-w-0 border border-blue-200 border-l-4 border-l-blue-400 bg-white px-3 py-3" key={`${entry.bestOrder}-${entry.teamId}`}><div className="flex min-w-0 items-start justify-between gap-3"><div className="min-w-0"><p className="break-words text-sm font-black text-[#061426]">{entry.teamName}</p><p className="mt-1 text-xs font-bold text-slate-500">{tr("อันดับ")} {entry.rank} {tr("ที่ดีที่สุด")}{entry.temporary ? tr(" · อันดับชั่วคราว") : ""}</p></div><span className="shrink-0 rounded-full border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-black text-blue-800">#{entry.bestOrder}</span></div></article>)}</div></section> : null}
          {!result.preview.length && !orderedGroups.length ? <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-600">{tr("ยังไม่มีข้อมูลกลุ่มสำหรับคำนวณทีมผ่านเข้ารอบ")}</p> : null}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {Array.from(result.groupComplete.entries()).map(([id, complete]) => <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-black ${complete ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-[#d8ad45]/40 bg-[#fff7e6] text-[#8a6418]"}`} key={id}><span aria-hidden="true">●</span>{groups.find((group) => group.id === id)?.label || tr("กลุ่ม")}: {complete ? tr("แข่งครบแล้ว") : tr("รอผลการแข่งขัน")}</span>)}
        </div>

        {error ? <div className="mt-5 rounded-md border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-900"><p>{tr(error)}</p><button className="mt-3 min-h-11 rounded-md border border-red-300 bg-white px-4 py-2 font-black text-red-800" onClick={() => { setError(""); router.refresh(); }} type="button">{tr("ลองใหม่")}</button></div> : null}
        {message ? <p className="mt-5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">{tr(message)}</p> : null}

        <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-100 pt-5">
          {approved ? <button className="min-h-11 rounded-md border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-black text-blue-800 disabled:opacity-60" disabled={pending || !configReady} onClick={reopen} type="button">{tr("ยกเลิกการยืนยันเพื่อแก้ไข")}</button> : <button className="min-h-11 rounded-md bg-[#061426] px-5 py-2 text-sm font-black text-[#f4d58a] disabled:opacity-60" disabled={pending || !configReady || result.preview.some((entry) => entry.temporary)} onClick={approve} type="button">{pending ? tr("กำลังดำเนินการ...") : tr("ยืนยันทีมผ่านเข้ารอบ")}</button>}
        </div>
      </article>
    </section>
  );
}

function CupCompetitionProgress({ steps }: { steps: CupCompetitionWorkflowStep[] }) {
  const tr = useCopy();
  const [openStep, setOpenStep] = useState<string | null>(null);
  const presentation = {
    complete: { className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
    current: { className: "border-[#d8ad45]/40 bg-[#fff7e6] text-[#8a6418]" },
    locked: { className: "border-slate-300 bg-slate-100 text-slate-600" },
    upcoming: { className: "border-slate-200 bg-slate-50 text-slate-600" },
  } as const;
  const icons = {
    champion: Crown,
    completed: Flag,
    group_matches: CalendarDays,
    groups: Boxes,
    knockout_matches: Trophy,
    knockout_setup: Swords,
    qualification: ShieldCheck,
    teams: UsersRound,
  } as const;

  return (
    <><h2 className="inline-flex items-center gap-2 text-lg font-black text-[#061426]"><ListChecks aria-hidden="true" className="size-5 shrink-0 text-[#8a6418]" />{tr("ลำดับการจัดการแข่งขัน")}</h2><ol className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">{steps.map((step) => {
      const style = presentation[step.state];
      const isOpen = openStep === step.id;
      const StepIcon = icons[step.id];
      return <li className="min-w-0" key={step.id}><button aria-current={step.state === "current" ? "step" : undefined} aria-expanded={isOpen} className={`relative flex min-h-32 w-full flex-col items-center justify-center rounded-md border px-3 py-4 text-center text-sm font-black ${style.className}`} onClick={() => setOpenStep((current) => current === step.id ? null : step.id)} title={tr(step.description)} type="button">{step.state === "complete" ? <CheckCircle2 aria-hidden="true" className="absolute right-2 top-2 size-4 shrink-0" /> : step.state === "locked" ? <LockKeyhole aria-hidden="true" className="absolute right-2 top-2 size-3.5 shrink-0 opacity-70" /> : <Circle aria-hidden="true" className="absolute right-2 top-2 size-3.5 shrink-0 opacity-70" />}<StepIcon aria-hidden="true" className="mb-2 size-5 shrink-0" /><span className="min-w-0 break-words leading-5">{tr(step.label)}</span>{step.subStatus ? <span className="mt-1 inline-flex items-center justify-center gap-1 break-words text-[10px] font-bold leading-4 opacity-80">{step.state === "complete" ? <CheckCircle2 aria-hidden="true" className="size-3 shrink-0" /> : null}{step.subStatus.split(" · ").map(part => { const [division, ...status] = part.split(" "); return `${division} ${tr(status.join(" "))}`; }).join(" · ")}</span> : null}{isOpen ? <span className="mt-2 block w-full border-t border-current/15 pt-2 text-left text-xs font-semibold leading-5">{tr(step.description)}</span> : null}</button></li>;
    })}</ol></>
  );
}

function CupWorkspaceNavigation({ steps, templateKey }: { steps: CupCompetitionWorkflowStep[]; templateKey: CompetitionEngineV2Config["templateKey"] | null }) {
  const tr = useCopy();
  const shortcuts = [
    { id: "teams", label: "ทีม", target: "cup-teams" },
    { id: "group_matches", label: "รอบแบ่งกลุ่ม", target: "cup-group-stage" },
    { id: "qualification", label: "ทีมผ่านเข้ารอบ", target: "cup-qualification" },
    ...(templateKey === "council_two_division" ? [
      { id: "knockout_setup", label: "Division 1", target: "cup-division-1" },
      { id: "knockout_setup", label: "Division 2", target: "cup-division-2" },
      { id: "knockout_matches", label: "Knockout D1", target: "cup-knockout-d1" },
      { id: "knockout_matches", label: "Knockout D2", target: "cup-knockout-d2" },
    ] : [{ id: "knockout_matches", label: "รอบน็อกเอาต์", target: "cup-knockout" }]),
    { id: "champion", label: "แชมป์", target: "cup-champion" },
  ] as const;
  const statusLabels = { complete: "เสร็จแล้ว", current: "กำลังดำเนินการ", locked: "ล็อก", upcoming: "รอดำเนินการ" } as const;
  const statusClasses = { complete: "border-emerald-200 bg-emerald-50 text-emerald-800", current: "border-[#d8ad45]/40 bg-[#fff7e6] text-[#8a6418]", locked: "border-slate-300 bg-slate-100 text-slate-600", upcoming: "border-slate-200 bg-slate-50 text-slate-600" } as const;

  useEffect(() => {
    const targetId = window.location.hash.slice(1);
    if (!targetId) return;
    requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ block: "start" }));
  }, []);

  function jump(event: MouseEvent<HTMLAnchorElement>, target: string) {
    event.preventDefault();
    document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${target}`);
  }

  return (
    <nav aria-label={tr("เมนูลัดพื้นที่จัดการแข่งขัน")} className="mt-3 border-t border-slate-200 pt-3" id="cup-workspace-nav">
      <div className="flex flex-wrap gap-1.5">{shortcuts.map((shortcut) => {
        const state = steps.find((item) => item.id === shortcut.id)?.state ?? "locked";
        return <a className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-black ${statusClasses[state]}`} href={`#${shortcut.target}`} key={shortcut.target} onClick={(event) => jump(event, shortcut.target)}>{state === "complete" ? <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0" /> : <Circle aria-hidden="true" className="size-3 shrink-0 opacity-70" />}<span className="whitespace-nowrap">{tr(shortcut.label)}</span><span className="text-[10px] font-bold opacity-75">{tr(statusLabels[state])}</span></a>;
      })}</div>
    </nav>
  );
}

export function AdminCupCompetitionWorkspace({
  competitionId,
  competitionStatus,
  councilWorkflowPartitions,
  engineConfig,
  engineSummary,
  engineWorkflow,
  groups,
  groupDataReady,
  groupTeams,
  initialMatches,
  matchTeams,
  nodes,
  teams,
}: {
  competitionId: string;
  competitionStatus: string | null;
  councilWorkflowPartitions: CouncilWorkflowPartition[];
  engineConfig: CompetitionEngineV2Config | null;
  engineSummary: CompetitionTreeSummary | null;
  engineWorkflow: CompetitionEngineV2Integrity | null;
  groups: AdminCompetitionGroup[];
  groupDataReady: boolean;
  groupTeams: AdminCompetitionGroupTeam[];
  initialMatches: AdminCompetitionMatch[];
  matchTeams: AdminCompetitionMatchTeam[];
  nodes: CompetitionTreeNode[];
  teams: AdminCompetitionMatchTeam[];
}) {
  const tr = useCopy();
  const [matches, setMatches] = useState(initialMatches);
  const teamsById = useMemo(() => new Map(matchTeams.map((team) => [team.id, team])), [matchTeams]);
  const [showAllTeams, setShowAllTeams] = useState(false);
  const sortedTeams = useMemo(() => sortTeamsByName(teams), [teams]);
  const visibleTeams = showAllTeams ? sortedTeams : sortedTeams.slice(0, 16);
  const workflowSteps = useMemo(() => calculateCupCompetitionWorkflow({
    competitionStatus,
    councilPartitions: councilWorkflowPartitions,
    groups: groups as unknown as Record<string, unknown>[],
    matches: matches as unknown as Record<string, unknown>[],
    nodes,
    qualificationStatus: engineConfig?.qualificationStatus ?? null,
    knockoutStatus: engineConfig?.status ?? null,
    templateKey: engineConfig?.templateKey ?? null,
    teams: groupTeams as unknown as Record<string, unknown>[],
  }), [competitionStatus, councilWorkflowPartitions, engineConfig?.qualificationStatus, engineConfig?.status, engineConfig?.templateKey, groupTeams, groups, matches, nodes]);

  async function saveGroupMatch(match: AdminCompetitionMatch, form: MatchForm) {
    const result = await updateMatch(match.id, {
      away_score: number(form.awayScore),
      away_team_id: match.away_team_id,
      home_score: number(form.homeScore),
      home_team_id: match.home_team_id,
      league_id: competitionId,
      match_date: form.matchDate ? new Date(`${form.matchDate}:00+07:00`).toISOString() : null,
      status: form.status,
      venue: form.venue.trim() || null,
    }, competitionId);
    if (!result.ok) return result;
    const updated: AdminCompetitionMatch = {
      ...match,
      away_score: number(form.awayScore),
      home_score: number(form.homeScore),
      match_date: form.matchDate ? new Date(`${form.matchDate}:00+07:00`).toISOString() : null,
      status: form.status,
      venue: form.venue.trim() || null,
    };
    setMatches((current) => current.map((item) => item.id === match.id ? updated : item));
    return { ok: true };
  }

  return (
    <>
      <section className="mx-auto w-full max-w-7xl px-4 pb-5 sm:px-6 lg:px-10"><article className="min-w-0 rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm shadow-slate-900/5 sm:p-4"><CupCompetitionProgress steps={workflowSteps} /><CupWorkspaceNavigation steps={workflowSteps} templateKey={engineConfig?.templateKey ?? null} />{competitionStatus === "completed" ? <p className="mt-3 flex min-w-0 items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm font-bold leading-6 text-emerald-900"><CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-emerald-700" />{tr("การแข่งขันเสร็จสิ้นแล้ว หากต้องแก้ไขผล ต้องเปิดการแข่งขันเพื่อแก้ไขก่อน เพราะอาจกระทบแชมป์")}</p> : null}</article></section>
      <section className="mx-auto w-full max-w-7xl scroll-mt-28 px-4 pb-7 sm:px-6 lg:px-10" id="cup-teams">
        <article className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-2xl font-black text-[#061426]">{tr("ทีมที่เข้าแข่งขัน")}</h2><p className="mt-1 text-sm font-semibold text-slate-600">{tr("รายชื่อทีมในรายการนี้")}</p></div>
            <Link className="inline-flex min-h-11 w-fit items-center rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] hover:bg-[#091f39]" href={`/admin/teams?competition=${encodeURIComponent(competitionId)}`}>{tr("จัดการทีม")}</Link>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-600"><span>{tr("ทีมทั้งหมด")} <strong className="text-[#061426]">{sortedTeams.length}</strong></span><span>{tr("ทีม KSW")} <strong className="text-[#8a6418]">{sortedTeams.filter((team) => team.is_ksw).length}</strong></span></div>
          <div className="mt-4 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {visibleTeams.map((team) => <div className="flex min-w-0 items-center gap-2 rounded-md border border-slate-100 bg-slate-50 px-2.5 py-2" key={team.id}><TeamLogo className="!size-8 shrink-0 bg-[#061426]" initials={(team.short_name || team.name || "ทีม").slice(0, 3)} logoUrl={team.logo_url ?? ""} teamName={team.name} /><div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-black leading-5 text-[#061426]">{team.name}</p></div>{team.is_ksw ? <span className="shrink-0 rounded-full bg-[#fff7e6] px-2 py-1 text-[10px] font-black text-[#8a6418]">KSW</span> : null}</div>)}
          </div>
          {sortedTeams.length > 16 ? <button className="mt-4 min-h-11 rounded-md border border-slate-200 px-4 py-2 text-sm font-black text-[#061426] hover:border-[#d8ad45]" onClick={() => setShowAllTeams((current) => !current)} type="button">{showAllTeams ? tr("แสดงน้อยลง") : "แสดงทั้งหมด / Show all"}</button> : null}
        </article>
      </section>
      <div className="scroll-mt-28" id="cup-group-stage"><AdminCompetitionGroupsManager competitionId={competitionId} competitionStatus={competitionStatus} groups={groups} matches={matches} onMatchesChange={(nextMatches) => setMatches(nextMatches as AdminCompetitionMatch[])} renderGroupProgram={(group) => <CupGroupProgram group={group} matches={matches} onSave={saveGroupMatch} teamsById={teamsById} />} schemaReady={groupDataReady} teams={groupTeams} /></div>
      <CupQualificationPanel competitionId={competitionId} config={engineConfig} groups={groups} matches={matches} teams={groupTeams} />
      <AdminCompetitionTreeEngineV2 bracketCapacity={engineConfig?.bracketCapacity ?? null} competitionId={competitionId} competitionStatus={competitionStatus} configReady={Boolean(engineConfig)} entryMode={engineConfig?.entryMode ?? "bye"} groupNames={groups.map(({ id, name }) => ({ id, name }))} initialMatches={matches.filter((match) => match.competition_stage === "knockout").map((match) => ({ ...match, manual_winner_team_id: match.manual_winner_team_id ?? null, penalty_away_score: match.penalty_away_score ?? null, penalty_home_score: match.penalty_home_score ?? null, winner_team_id: match.winner_team_id ?? null })) as CompetitionKnockoutMatchV2[]} initialSummary={engineSummary} key={engineConfig?.qualificationApprovedAt ?? "qualification-pending"} nodes={nodes} qualificationApproved={engineConfig?.qualificationStatus === "approved"} qualificationSnapshot={engineConfig?.qualificationSnapshot ?? []} teams={matchTeams.map(({ id, logo_url, name, short_name }) => ({ id, logo_url, name, short_name }))} templateKey={engineConfig?.templateKey ?? null} workflow={engineWorkflow} />
    </>
  );
}
