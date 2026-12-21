"use client";

import { CupSwitch, RetainedPanel, useCupLocation } from "./admin-cup-navigation";
import { knockoutRoundText } from "@/i18n/knockout-round";
import { useCopy } from "@/i18n/admin-client";
import { FormEvent, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Check, TriangleAlert, X } from "lucide-react";
import {
  completeCupCompetitionV2,
  correctCompetitionKnockoutMatchV2,
  generateCompetitionTreeV2,
  createCompetitionFixturesV2,
  previewCompetitionFixturesV2,
  reopenCompetitionTreeV2,
  reviewCompetitionTreeV2,
  saveCompetitionKnockoutMatchV2,
  selectCompetitionKnockoutTemplateV2,
} from "@/app/admin/competitions/[id]/competition-engine-v2-actions";
import type { CompetitionFixturesV2Result, CompetitionKnockoutMatchV2 } from "@/app/admin/competitions/[id]/competition-engine-v2-actions";
import { approveCouncilDivisionsV2, getCouncilDivisionStateV2, getCouncilTemplatePreflightV2, reopenCouncilDivisionsV2, saveCouncilDivisionDraftV2 } from "@/app/admin/competitions/[id]/council-division-actions";
import type { CouncilDivisionExtraSelections, CouncilDivisionState, CouncilTemplatePreflightResult } from "@/app/admin/competitions/[id]/council-division-actions";
import {
  completeCouncilCupCompetitionV2,
  correctCouncilPartitionMatchV2,
  confirmCouncilBracketV2,
  createCouncilPartitionFixturesV2,
  getCouncilBracketStateV2,
  repairCouncilPrematureFixtureDraftsV2,
  inspectCouncilKnockoutRuntimeResetV2,
  resetCouncilKnockoutRuntimeV2,
  saveCouncilPartitionMatchV2,
} from "@/app/admin/competitions/[id]/council-bracket-actions";
import type { CouncilBracketMatch, CouncilBracketState } from "@/app/admin/competitions/[id]/council-bracket-actions";
import type { CouncilKnockoutResetInspection } from "@/lib/council-knockout-runtime-reset";
import {
  canGenerateTree,
  canReviewTree,
  competitionEngineV2StatusLabel,
  type CompetitionEngineV2Integrity,
} from "@/lib/competition-engine-v2-state";
import { buildCompetitionTree, type CompetitionTreeEntryMode, type CompetitionTreeNode, type CompetitionTreeSource, type CompetitionTreeSummary } from "@/lib/competition-tree";
import { buildKnockoutTemplatePreview, getKnockoutTemplate, listKnockoutTemplates, validateKnockoutTemplateSources } from "@/lib/knockout-templates/registry";
import { getKnockoutTemplateSwitchGuard } from "@/lib/knockout-template-switching";
import { deriveKnockoutRoundState } from "@/lib/knockout-round-engine";
import { analyzeKnockoutMatchCorrectionImpact } from "@/lib/knockout-match-correction";
import { buildKnockoutMatchReadinessByMatchId, deriveKnockoutRoundRuntime, getKnockoutMatchPresentation, getPrematureKnockoutFixtureDrafts, type KnockoutNodeReadiness } from "@/lib/knockout-round-readiness";
import type { KnockoutTemplateDiagram, KnockoutTemplateKey } from "@/lib/knockout-templates/types";
import type { KswQualificationSource } from "@/lib/ksw-knockout-template";
import { TeamLogo } from "@/components/team-logo";

type AdminCompetitionTreeEngineV2Props = {
  summaryView: boolean;
  bracketCapacity: number | null;
  competitionId: string;
  competitionStatus: string | null;
  configReady: boolean;
  entryMode: CompetitionTreeEntryMode;
  initialSummary: CompetitionTreeSummary | null;
  initialMatches: CompetitionKnockoutMatchV2[];
  nodes: CompetitionTreeNode[];
  qualificationApproved: boolean;
  qualificationSnapshot: CompetitionTreeSource[];
  groupNames: Array<{ id: string; name: string }>;
  teams: Array<{ id: string; logo_url: string | null; name: string; short_name: string | null }>;
  templateKey: KnockoutTemplateKey | null;
  workflow: CompetitionEngineV2Integrity | null;
};

type ResultForm = {
  awayScore: string;
  homeScore: string;
  matchDate: string;
  penaltyAwayScore: string;
  penaltyHomeScore: string;
  status: "finished" | "scheduled";
  venue: string;
};

type KnockoutRoundView = {
  allMatchesReady: boolean;
  complete: boolean;
  label: string;
  matches: CompetitionKnockoutMatchV2[];
  nodes: CompetitionTreeNode[];
  roundIndex: number;
};

type Notice = string | { key: string; round?: string; values?: Record<string, string | number> };

function noticeText(tr: ReturnType<typeof useCopy>, notice: Notice) {
  if (typeof notice === "string") return tr(notice);
  return tr(notice.key, { ...notice.values, ...(notice.round ? { round: knockoutRoundText(notice.round, tr) } : {}) });
}

function dateValue(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", minute: "2-digit", timeZone: "Asia/Bangkok" }).formatToParts(date);
  const valueByType = new Map(parts.map((part) => [part.type, part.value]));
  return `${valueByType.get("year")}-${valueByType.get("month")}-${valueByType.get("day")}T${valueByType.get("hour")}:${valueByType.get("minute")}`;
}

function formFromMatch(match: CompetitionKnockoutMatchV2): ResultForm {
  return {
    awayScore: match.away_score === null ? "" : String(match.away_score),
    homeScore: match.home_score === null ? "" : String(match.home_score),
    matchDate: dateValue(match.match_date),
    penaltyAwayScore: match.penalty_away_score === null ? "" : String(match.penalty_away_score),
    penaltyHomeScore: match.penalty_home_score === null ? "" : String(match.penalty_home_score),
    status: match.status === "finished" ? "finished" : "scheduled",
    venue: match.venue ?? "",
  };
}

function score(value: string) {
  return value.trim() === "" ? null : Number(value);
}

function compactMatchDate(value: string | null, locale: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }).format(date);
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="min-w-0 rounded-md border border-slate-200 bg-slate-50 px-3 py-3">
      <p className="text-[10px] font-black uppercase tracking-[0.12em] text-slate-500">{label}</p>
      <p className="mt-1 break-words text-xl font-black text-[#061426]">{value}</p>
    </div>
  );
}

function TemplateMiniDiagram({ diagram }: { diagram: KnockoutTemplateDiagram }) {
  const tr = useCopy();
  if (diagram.mode === "linear") {
    return (
      <div aria-label={tr("ลำดับรูปแบบการแข่งขัน")} className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-3">
        <div className="flex flex-col items-center gap-1.5 text-center text-xs font-black text-slate-700">
          {diagram.steps.map((step, index) => <div className="contents" key={step}><span className="w-full rounded border border-slate-200 bg-white px-2 py-1.5">{tr(step)}</span>{index < diagram.steps.length - 1 ? <span aria-hidden="true" className="leading-none text-[#8a6418]">↓</span> : null}</div>)}
        </div>
      </div>
    );
  }

  return (
    <div aria-label={tr("ลำดับรูปแบบการแข่งขัน")} className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-3">
      <div className="flex flex-col items-center gap-1.5 text-center text-xs font-black text-slate-700">
        {diagram.steps.map((step, index) => <div className="contents" key={step}><span className="w-full rounded border border-slate-200 bg-white px-2 py-1.5">{tr(step)}</span>{index < diagram.steps.length - 1 ? <span aria-hidden="true" className="leading-none text-[#8a6418]">↓</span> : null}</div>)}
        <div aria-hidden="true" className="grid w-full grid-cols-2 gap-2 text-[#8a6418]"><span>↙</span><span>↘</span></div>
        <div className="grid w-full grid-cols-2 gap-2">
          {diagram.branches.map((branch) => <div className="min-w-0" key={branch.label}><span className="block rounded border border-slate-200 bg-white px-2 py-1.5 break-words">{branch.label}</span><span aria-hidden="true" className="my-1 block leading-none text-[#8a6418]">↓</span><span className="block rounded border border-[#d8ad45]/35 bg-[#fffdf7] px-2 py-1.5 break-words text-[#8a6418]">{tr(branch.championLabel)}</span></div>)}
        </div>
      </div>
    </div>
  );
}

// Older actions return display messages with embedded numbers. Only match their known formats.
function divisionCopy(tr: ReturnType<typeof useCopy>, message: string) {
  const missing = /^Division ([12]) ต้องเลือกทีมอันดับ 3 ที่ดีที่สุดเพิ่มอีก (\d+) ทีม$/.exec(message);
  if (missing) return tr("Division {division} ต้องเลือกทีมอันดับ 3 ที่ดีที่สุดเพิ่มอีก {count} ทีม", { division: missing[1], count: missing[2] });
  const ranked = /^(อันดับ 3 ที่ดีที่สุด|อันดับเพิ่มเติม) #(\d+|\?)$/.exec(message);
  if (ranked) return tr(ranked[1] === "อันดับเพิ่มเติม" ? "อันดับเพิ่มเติม #{order}" : "อันดับ 3 ที่ดีที่สุด #{order}", { order: ranked[2] });
  return tr(message);
}

function fixtureErrorText(tr: ReturnType<typeof useCopy>, message: string) {
  const node = /^Node ([\w-]+)([: ].+)$/.exec(message);
  return node ? tr("Node {id}" + node[2], { id: node[1] }) : tr(message);
}

function CouncilDivisionApproval({
  canReopenDivisions,
  error,
  extras,
  onApprove,
  onExtrasChange,
  onReopen,
  onResetRuntime,
  onSaveDraft,
  pending,
  resetInspection,
  state,
}: {
  canReopenDivisions: boolean;
  error: string;
  extras: { division1: string[]; division2: string[] };
  onApprove: () => void;
  onExtrasChange: (value: { division1: string[]; division2: string[] }) => void;
  onReopen: () => void;
  onResetRuntime: () => void;
  onSaveDraft: () => void;
  pending: boolean;
  resetInspection: CouncilKnockoutResetInspection | null;
  state: CouncilDivisionState | null;
}) {
  const tr = useCopy();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  if (!state) return <section className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4" id="cup-division-approval"><h3 className="font-black text-[#061426]">{tr("ตรวจสอบและแบ่งดิวิชั่น")}</h3><p className="mt-2 text-sm font-semibold text-slate-600">{tr("กำลังโหลดข้อมูลการแบ่งดิวิชั่น...")}</p></section>;
  const approved = state.approvalStatus === "approved";
  const selectedExtras = [...state.division1.entries, ...state.division2.entries].filter((entry) => entry.sourceType !== "group_rank");
  const candidateOptions = [...selectedExtras, ...state.candidatePool].filter((entry, index, entries) => entries.findIndex((candidate) => candidate.teamId === entry.teamId) === index);
  const divisionCard = (key: "division-1" | "division-2", title: string, division: CouncilDivisionState["division1"], detail: string) => {
    const theme = key === "division-1" ? { accent: "border-blue-200", badge: "border-[#d8ad45]/45 bg-[#fffdf7] text-[#8a6418]", heading: "text-blue-900", panel: "bg-blue-50/40" } : { accent: "border-emerald-200", badge: "border-slate-300 bg-slate-50 text-slate-700", heading: "text-emerald-900", panel: "bg-emerald-50/40" };
    return <article className={`min-w-0 rounded-md border ${theme.accent} ${theme.panel} p-4`} id={`cup-${key}`}><div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className={`text-lg font-black ${theme.heading}`}>{title}</h4><p className="mt-1 text-sm font-semibold text-slate-600">{tr(detail)}</p></div><span className={`rounded-full border px-2.5 py-1 text-xs font-black ${theme.badge}`}>{division.entries.length} {tr("ทีม")}</span></div><div className="mt-3 grid gap-2 text-sm font-bold sm:grid-cols-3"><span>{tr("เริ่มรอบ")} {division.bracketCapacity ?? "-"} {tr("ทีม")}</span><span>{tr("ทีมเติม")} {division.extraCount}/{division.extraNeeded} {tr("ทีม")}</span><span>{tr("สถานะ:")} {approved ? tr("พร้อมจัดสาย") : divisionCopy(tr, division.error ?? "รออนุมัติ")}</span></div><div className="mt-3 grid gap-2 sm:grid-cols-2">{division.entries.map((entry) => <div className="min-w-0 rounded border border-slate-200 bg-white/80 px-3 py-2" key={entry.teamId}><p className="break-words text-sm font-black text-[#061426]">{entry.teamName}</p><p className="mt-1 text-xs font-bold text-slate-500">{entry.sourceType === "group_rank" ? entry.label : divisionCopy(tr, entry.label)} · {tr(entry.reason)}</p></div>)}</div></article>;
  };
  const extraControl = (key: "division1" | "division2", title: string, needed: number) => !approved && needed > 0 ? <div className="mt-4 rounded-md border border-slate-200 bg-white p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-black text-[#061426]">{tr(title)}</p><div className="flex gap-2"><button className="text-sm font-black text-[#8a6418]" onClick={() => onExtrasChange({ division1: state.recommendedDivision1ExtraTeamIds, division2: state.recommendedDivision2ExtraTeamIds })} type="button">{tr("ใช้การจัดลำดับอัตโนมัติ")}</button><button className="text-sm font-black text-blue-800" onClick={() => setEditing((value) => !value)} type="button">{editing ? tr("ปิดการแก้ไข") : tr("เลือกทีม")}</button></div></div>{editing ? <div className="mt-3 grid gap-2">{Array.from({ length: needed }, (_, index) => <label className="grid gap-1 text-sm font-bold" key={index}>{tr("ทีมเติม")} {index + 1}<select className="min-h-10 rounded-md border border-slate-200 bg-white px-2" onChange={(event) => onExtrasChange({ ...extras, [key]: extras[key].map((teamId, teamIndex) => teamIndex === index ? event.target.value : teamId) })} value={extras[key][index] ?? ""}><option value="">{tr("เลือกทีม")}</option>{candidateOptions.map((entry) => <option key={entry.teamId} value={entry.teamId}>{entry.teamName} · {entry.sourceType === "group_rank" ? entry.label : divisionCopy(tr, entry.label)}</option>)}</select></label>)}</div> : null}</div> : null;
  const lockNotice = approved && !canReopenDivisions && resetInspection?.hasPlayedKnockoutData;
  return <section className="mt-5 min-w-0 rounded-lg border border-blue-200 bg-blue-50/30 p-4" id="cup-division-approval"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-xl font-black text-[#061426]">{tr("ตรวจสอบและแบ่งดิวิชั่น")}</h3><p className="mt-1 text-sm font-semibold text-slate-600">{tr("คัพสภา – สองดิวิชั่น ใช้ผลการคัดเลือกและอันดับ 3 ที่ดีที่สุด")}</p></div><span className={`rounded-full border px-3 py-1.5 text-xs font-black ${approved ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-[#d8ad45]/40 bg-[#fff7e6] text-[#8a6418]"}`}>{approved ? tr("อนุมัติการแบ่งดิวิชั่นแล้ว") : tr("รออนุมัติการแบ่งดิวิชั่น")}</span></div>{state.thirdPlaceTieRequiresConfirmation ? <p className="mt-3 rounded-md border border-[#8a6418]/25 bg-[#fff7e6] px-3 py-2 text-sm font-bold text-[#8a6418]">{tr("ต้องยืนยันทีมอันดับ 3 ที่ดีที่สุด เนื่องจากคะแนนและสถิติยังเสมอกัน")}</p> : null}<div className="mt-4 grid gap-3">{divisionCard("division-1", "Division 1", state.division1, "แชมป์กลุ่มและทีมอันดับ 3 ที่ดีที่สุด")}{divisionCard("division-2", "Division 2", state.division2, "รองแชมป์กลุ่มและทีมอันดับ 3 ที่เหลือ")}</div>{extraControl("division1", "ทีมเติม Division 1", state.division1.extraNeeded)}{extraControl("division2", "ทีมเติม Division 2", state.division2.extraNeeded)}{!approved ? <button className="mt-4 min-h-10 rounded-md border border-blue-200 bg-white px-3 py-2 text-sm font-black text-blue-800" onClick={() => setPreviewOpen((value) => !value)} type="button">{previewOpen ? tr("ซ่อนตัวอย่างสายแข่งขัน") : tr("ดูตัวอย่างสายแข่งขัน")}</button> : null}{previewOpen ? <div className="mt-3 grid gap-3"><p className="text-sm font-black text-[#061426]">{tr("ตัวอย่างสายแข่งขันจากร่างปัจจุบัน")}</p>{[state.division1, state.division2].map((division, index) => <div className="rounded-md border border-slate-200 bg-white p-3" key={index}><p className="text-sm font-black text-[#061426]">{tr("Division")} {index + 1} {tr("· เริ่มรอบ")} {division.bracketCapacity} {tr("ทีม")}</p><ol className="mt-2 grid gap-1 text-sm font-semibold text-slate-700 sm:grid-cols-2">{division.entries.map((entry, position) => <li key={entry.teamId}>{position + 1}. {entry.teamName} ({entry.sourceType === "group_rank" ? entry.label : divisionCopy(tr, entry.label)})</li>)}</ol></div>)}</div> : null}{error ? <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-800">{tr(error)}</p> : null}{lockNotice ? <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700"><div className="flex flex-wrap items-center justify-between gap-2"><span>{tr("การแบ่งดิวิชั่นถูกล็อก เนื่องจากการแข่งขันรอบน็อกเอาต์เริ่มแล้ว")}</span><button className="font-black text-[#061426]" onClick={() => setDetailsOpen((value) => !value)} type="button">{detailsOpen ? tr("ซ่อนเหตุผล") : tr("ดูเหตุผล")}</button></div>{detailsOpen ? <ul className="mt-2 list-disc space-y-1 pl-5 text-xs font-bold text-slate-600">{resetInspection.reasonMessages.map((message) => <li key={message}>{tr(message)}</li>)}</ul> : null}</div> : null}<div className="mt-5 flex flex-wrap gap-2">{approved ? <><button className="min-h-10 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-black text-[#061426]" onClick={() => setDetailsOpen((value) => !value)} type="button">{detailsOpen ? tr("พับรายละเอียด") : tr("แสดงรายละเอียด")}</button>{canReopenDivisions ? <><button className="min-h-10 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-black text-amber-900 disabled:opacity-60" disabled={pending} onClick={onResetRuntime} type="button">{tr("ล้างสายและโปรแกรมน็อกเอาต์")}</button><button className="min-h-10 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-black text-blue-800 disabled:opacity-60" disabled={pending} onClick={onReopen} type="button">{tr("เปิดการแบ่งดิวิชั่นเพื่อแก้ไข")}</button></> : null}</> : <><button className="min-h-10 rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-black text-[#061426] disabled:opacity-60" disabled={pending || Boolean(state.division1.error || state.division2.error)} onClick={onSaveDraft} type="button">{tr("บันทึกร่าง")}</button><button className="min-h-10 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] disabled:opacity-60" disabled={pending || Boolean(state.division1.error || state.division2.error)} onClick={onApprove} type="button">{tr("ยืนยันการแบ่งดิวิชั่น")}</button></>}</div></section>;
}

function KnockoutMatchCard({
  editable = true,
  match,
  onEditingChange,
  onSave,
  onCorrect,
  correctionContext,
  teamsById,
  readinessState = "ready",
  waitingSources = [],
}: {
  editable?: boolean;
  match: CompetitionKnockoutMatchV2;
  onEditingChange?: (editing: boolean) => void;
  onSave: (match: CompetitionKnockoutMatchV2, draft: ResultForm) => Promise<{ error?: string; ok: boolean }>;
  onCorrect?: (match: CompetitionKnockoutMatchV2, draft: ResultForm, reason: string) => Promise<{ error?: string; ok: boolean }>;
  correctionContext?: { matches: CompetitionKnockoutMatchV2[]; nodes: CompetitionTreeNode[] };
  teamsById: Map<string, { id: string; logo_url: string | null; name: string; short_name: string | null }>;
  readinessState?: "missing" | "ready" | "waiting";
  waitingSources?: (number | null)[];
}) {
  const tr = useCopy();
  const [draft, setDraft] = useState(() => formFromMatch(match));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("");
  const [correcting, setCorrecting] = useState(false);
  const home = teamsById.get(match.home_team_id);
  const away = teamsById.get(match.away_team_id);
  const normalScoreDraw = draft.homeScore !== "" && draft.awayScore !== "" && score(draft.homeScore) === score(draft.awayScore);
  const showPenaltyInputs = normalScoreDraw || draft.penaltyHomeScore !== "" || draft.penaltyAwayScore !== "";
  const hasScore = match.home_score !== null && match.away_score !== null;
  const compactDraw = hasScore && match.home_score === match.away_score;
  const winner = match.winner_team_id ? teamsById.get(match.winner_team_id) : undefined;
  const proposedWinner = draft.status !== "finished" || score(draft.homeScore) === null || score(draft.awayScore) === null
    ? null
    : score(draft.homeScore) !== score(draft.awayScore)
      ? score(draft.homeScore)! > score(draft.awayScore)! ? match.home_team_id : match.away_team_id
      : score(draft.penaltyHomeScore) !== null && score(draft.penaltyAwayScore) !== null && score(draft.penaltyHomeScore) !== score(draft.penaltyAwayScore)
        ? score(draft.penaltyHomeScore)! > score(draft.penaltyAwayScore)! ? match.home_team_id : match.away_team_id
        : null;
  const correctionPlan = correctionContext ? analyzeKnockoutMatchCorrectionImpact({
    matches: correctionContext.matches.map((entry) => ({ awayScore: entry.away_score, awayTeamId: entry.away_team_id, homeScore: entry.home_score, homeTeamId: entry.home_team_id, id: entry.id, manualWinnerTeamId: entry.manual_winner_team_id, penaltyAwayScore: entry.penalty_away_score, penaltyHomeScore: entry.penalty_home_score, status: entry.status, venue: entry.venue, winnerTeamId: entry.winner_team_id })),
    nodes: correctionContext.nodes,
    proposed: { awayScore: score(draft.awayScore), homeScore: score(draft.homeScore), matchDate: draft.matchDate ? new Date(draft.matchDate).toISOString() : null, penaltyAwayScore: score(draft.penaltyAwayScore), penaltyHomeScore: score(draft.penaltyHomeScore), status: draft.status, venue: draft.venue.trim() || null, winnerTeamId: proposedWinner },
    targetMatchId: match.id,
  }) : null;

  if (!editable) {
    return (
      <article className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4" id={`knockout-match-${match.id}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-black text-[#061426]">{readinessState === "missing" ? tr("ยังตรวจสอบความพร้อมของแมตช์นี้ไม่ได้") : tr("รอผู้ชนะจากรอบก่อนหน้า")}</p>
            <p className="mt-1 text-sm font-semibold text-slate-600">{readinessState === "missing" ? tr("ระบบยังไม่พบสถานะความพร้อมของแมตช์นี้ จึงไม่อนุญาตให้บันทึกผล") : tr("แมตช์นี้จะเปิดให้กำหนดวันเวลา สนาม และบันทึกผลเมื่อทั้งสองทีมเข้ารอบครบแล้ว")}</p>
          </div>
          <span className="shrink-0 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-black text-slate-600">{tr("รอทีมเข้ารอบ")}</span>
        </div>
        {waitingSources.length ? <p className="mt-3 text-xs font-bold text-slate-500">{waitingSources.map((order) => order === null ? tr("รอผู้ชนะจากรอบก่อนหน้า") : tr("รอผู้ชนะจากคู่ {order}", { order })).join(" · ")}</p> : null}
      </article>
    );
  }

  function cancelEdit() {
    setDraft(formFromMatch(match));
    setError("");
    setSaved(false);
    setEditing(false);
    onEditingChange?.(false);
  }

  async function submitCorrection() {
    if (correcting) return;
    if (!onCorrect || correctionReason.trim().length < 8) return setError("กรุณาระบุเหตุผลการแก้ไขย้อนหลังอย่างน้อย 8 ตัวอักษร");
    setCorrecting(true);
    const result = await onCorrect(match, draft, correctionReason);
    setCorrecting(false);
    if (!result.ok) return setError(result.error ?? "ไม่สามารถแก้ไขย้อนหลังได้");
    setCorrectionOpen(false);
    setSaved(true);
  }

  function updateDraft(patch: Partial<ResultForm>) {
    setError("");
    setSaved(false);
    setDraft((current) => ({ ...current, ...patch }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (draft.status === "finished" && normalScoreDraw) {
      if (draft.penaltyHomeScore === "" || draft.penaltyAwayScore === "") {
        setError("เสมอในเวลาปกติ กรุณากรอกผลการดวลจุดโทษ");
        return;
      }
      if (score(draft.penaltyHomeScore) === score(draft.penaltyAwayScore)) {
        setError("ผลการดวลจุดโทษต้องไม่เสมอกัน");
        return;
      }
    }
    setSaving(true);
    setError("");
    const normalizedDraft = normalScoreDraw
      ? draft
      : { ...draft, penaltyAwayScore: "", penaltyHomeScore: "" };
    const result = await onSave(match, normalizedDraft);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "ไม่สามารถบันทึกผลการแข่งขันได้");
      return;
    }
    setSaved(true);
    setEditing(false);
    onEditingChange?.(false);
  }

  if (match.status === "finished" && !editing) {
    const date = compactMatchDate(match.match_date, tr.locale);
    const penaltyResult = match.penalty_home_score != null && match.penalty_away_score != null
      ? tr("ชนะจุดโทษ {home}-{away}", { home: match.penalty_home_score, away: match.penalty_away_score })
      : null;
    return (
      <article className="min-w-0 rounded-md border border-emerald-200 bg-emerald-50/40 px-2.5 py-2" id={`knockout-match-${match.id}`}>
        <div className="flex min-w-0 items-center gap-2">
          <span aria-label={tr("match.status.finished")} className="size-2 shrink-0 rounded-full bg-emerald-600" title={tr("match.status.finished")} />
          <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
            <div className={`flex min-w-0 items-center gap-1.5 ${winner?.id === home?.id ? "font-black text-[#061426]" : "text-slate-700"}`}><TeamLogo className="!size-7 shrink-0 bg-[#061426]" initials={(home?.short_name || home?.name || tr("ทีม")).slice(0, 3)} logoUrl={home?.logo_url ?? ""} teamName={home?.name ?? tr("ทีมเหย้า")} /><span className="min-w-0 break-words text-sm leading-4">{home?.name ?? tr("ทีมเหย้า")}</span></div>
            <p className="rounded border border-emerald-200 bg-white px-2 py-1 text-center text-lg font-black tabular-nums text-[#061426]">{hasScore ? `${match.home_score}-${match.away_score}` : "-"}</p>
            <div className={`flex min-w-0 items-center justify-end gap-1.5 text-right ${winner?.id === away?.id ? "font-black text-[#061426]" : "text-slate-700"}`}><span className="min-w-0 break-words text-sm leading-4">{away?.name ?? tr("ทีมเยือน")}</span><TeamLogo className="!size-7 shrink-0 bg-[#061426]" initials={(away?.short_name || away?.name || tr("ทีม")).slice(0, 3)} logoUrl={away?.logo_url ?? ""} teamName={away?.name ?? tr("ทีมเยือน")} /></div>
          </div>
          <button aria-label={tr("แก้ไขผลการแข่งขัน")} className="min-h-8 shrink-0 rounded border border-emerald-200 bg-white px-2 py-1 text-xs font-black text-emerald-800" onClick={() => { setSaved(false); setEditing(true); onEditingChange?.(true); }} type="button">{tr("แก้ไข")}</button>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] font-bold leading-4 text-slate-600"><span>{winner ? tr("ผู้ชนะ: {team}", { team: winner.name }) : compactDraw ? tr("เสมอ") : tr("รอผลสกอร์")}</span>{date ? <span>{date}</span> : null}{match.venue ? <span>{match.venue}</span> : null}{penaltyResult ? <span className="text-[#8a6418]">{penaltyResult}</span> : null}{saved ? <span className="text-emerald-800">{tr("บันทึกแล้ว")}</span> : null}</div>
      </article>
    );
  }

  return (
    <form className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4" id={`knockout-match-${match.id}`} onSubmit={save}>
      <div className="grid gap-3 sm:grid-cols-2">
        {[{ side: "home", team: home, value: draft.homeScore }, { side: "away", team: away, value: draft.awayScore }].map(({ side, team, value }) => (
          <label className="flex min-w-0 items-center gap-3 rounded-md border border-slate-200 bg-white p-3 text-sm font-black" key={side}>
            <TeamLogo className="!size-9 shrink-0 bg-[#061426]" initials={(team?.short_name || team?.name || tr("ทีม")).slice(0, 3)} logoUrl={team?.logo_url ?? ""} teamName={team?.name ?? tr("รอผลรอบก่อน")} />
            <span className="min-w-0 flex-1 break-words">{team?.name ?? tr("รอผลรอบก่อน")}</span>
            <input className="min-h-11 w-16 shrink-0 rounded-md border border-slate-200 px-2 text-center" max="999" min="0" onChange={(event) => updateDraft(side === "home" ? { homeScore: event.target.value } : { awayScore: event.target.value })} step="1" type="number" value={value} />
          </label>
        ))}
      </div>
      <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-xs font-black">{tr("วันและเวลา")}<input className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 px-3" onChange={(event) => updateDraft({ matchDate: event.target.value })} type="datetime-local" value={draft.matchDate} /></label>
        <label className="grid min-w-0 gap-1 text-xs font-black">{tr("สนาม")}<input className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 px-3" onChange={(event) => updateDraft({ venue: event.target.value })} value={draft.venue} /></label>
        <label className="grid min-w-0 gap-1 text-xs font-black">{tr("สถานะ")}<select className="min-h-11 w-full rounded-md border border-slate-200 px-3" onChange={(event) => updateDraft({ status: event.target.value as ResultForm["status"] })} value={draft.status}><option value="scheduled">{tr("match.status.scheduled")}</option><option value="finished">{tr("match.status.finished")}</option></select></label>
      </div>
      {(draft.homeScore !== "" || draft.awayScore !== "") && draft.status !== "finished" ? <p className="mt-3 rounded-md border border-[#d8ad45]/35 bg-[#fff7e6] px-3 py-2 text-xs font-bold text-[#8a6418]">{tr("มีสกอร์แล้ว แต่ยังไม่ยืนยันจบการแข่งขัน")}</p> : null}
      {showPenaltyInputs ? <div className="mt-3 grid gap-3 rounded-md border border-[#d8ad45]/35 bg-[#fff7e6] p-3 sm:grid-cols-2"><p className="text-xs font-bold text-[#8a6418] sm:col-span-2">{tr("เสมอในเวลาปกติ กรุณากรอกผลการดวลจุดโทษ")}</p><label className="grid gap-1 text-xs font-black">{tr("จุดโทษ ทีมเหย้า")}<input className="min-h-11 rounded-md border border-slate-200 px-3" max="999" min="0" onChange={(event) => updateDraft({ penaltyHomeScore: event.target.value })} step="1" type="number" value={draft.penaltyHomeScore} /></label><label className="grid gap-1 text-xs font-black">{tr("จุดโทษ ทีมเยือน")}<input className="min-h-11 rounded-md border border-slate-200 px-3" max="999" min="0" onChange={(event) => updateDraft({ penaltyAwayScore: event.target.value })} step="1" type="number" value={draft.penaltyAwayScore} /></label></div> : null}
      {error ? <p className="mt-3 rounded-md border border-[#9b1c1f]/25 bg-[#9b1c1f]/10 px-3 py-2 text-sm font-bold text-[#9b1c1f]">{tr(error)}</p> : null}
      {saved ? <p className="mt-3 rounded-md border border-emerald-700/20 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">{draft.status === "finished" ? tr("บันทึกแล้ว ผู้ชนะจะเข้าสู่รอบถัดไปเมื่อคู่แข่งขันพร้อม") : tr("บันทึกแล้ว")}</p> : null}
      <div className="mt-4 flex flex-wrap justify-end gap-2">{match.status === "finished" && onCorrect ? <button className="min-h-11 rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-black text-amber-900" disabled={saving || correcting} onClick={() => setCorrectionOpen(true)} type="button">{tr("แก้ไขผลย้อนหลัง")}</button> : null}{match.status === "finished" ? <button className="min-h-11 rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-black text-[#061426]" disabled={saving || correcting} onClick={cancelEdit} type="button">{tr("ยกเลิก")}</button> : null}<button className="min-h-11 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] disabled:opacity-60" disabled={saving || correcting} type="submit">{saving ? tr("กำลังบันทึก...") : saved ? tr("บันทึกแล้ว") : tr("บันทึกแมตช์")}</button></div>
      {correctionOpen ? <div aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" onKeyDown={(event) => { if (event.key === "Escape" && !correcting) setCorrectionOpen(false); }} role="dialog"><div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-5 shadow-xl"><h3 className="text-xl font-black text-[#061426]">{tr("ยืนยันการแก้ไขผลย้อนหลัง")}</h3><p className="mt-2 text-sm font-semibold text-slate-600">{correctionPlan ? tr(correctionPlan.message) : null}</p><div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm"><p>{tr("ผู้ชนะเดิม:")} {winner?.name ?? "—"}</p><p>{tr("ผู้ชนะใหม่:")} {proposedWinner ? teamsById.get(proposedWinner)?.name ?? "—" : tr("ยังไม่สมบูรณ์")}</p><p>{tr("จำนวนผลการแข่งขันปลายทางที่จะล้าง: {count}", { count: correctionPlan?.resultsToClear.length ?? 0 })}</p>{correctionPlan?.championAffected ? <p className="mt-1 font-bold text-amber-900">{tr("แชมป์ของดิวิชั่น/รายการนี้จะถูกยกเลิกเพื่อยืนยันใหม่")}</p> : null}</div><label className="mt-4 grid gap-1 text-sm font-black">{tr("เหตุผลการแก้ไข")}<textarea autoFocus className="min-h-24 rounded-md border border-slate-300 p-3" disabled={correcting} onChange={(event) => setCorrectionReason(event.target.value)} value={correctionReason} /></label>{correctionPlan?.winnerChanged ? <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-950">{tr("การแก้ไขนี้จะเปลี่ยนผู้ชนะและล้างผลการแข่งขันปลายทางที่ได้รับผลกระทบ คุณต้องการดำเนินการต่อหรือไม่")}</p> : null}<div className="mt-5 flex flex-wrap justify-end gap-2"><button className="min-h-11 rounded-md border border-slate-300 px-4 py-2 text-sm font-black" disabled={correcting} onClick={() => setCorrectionOpen(false)} type="button">{tr("ยกเลิก")}</button><button className="min-h-11 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] disabled:opacity-60" disabled={correcting || !correctionPlan?.allowed || correctionReason.trim().length < 8} onClick={submitCorrection} type="button">{correcting ? tr("กำลังแก้ไขและปรับสายการแข่งขัน...") : tr("ยืนยันการแก้ไขย้อนหลัง")}</button></div></div></div> : null}
    </form>
  );
}

type Round = Pick<KnockoutRoundView,"nodes"|"roundIndex"|"label">;

function RoundView({rounds, current, field, children}: {
  rounds: Round[]; current?: number | null; field: string; children: React.ReactNode[];
}) {
  const tr = useCopy();
  const { params, anchor } = useCupLocation();
  const requested = params.get(field);
  const selected = rounds.find(r=>r.nodes.some(n=>n.linkedMatchId && anchor === "knockout-match-"+n.linkedMatchId))
    ?? rounds.find(r=>String(r.roundIndex) === requested)
    ?? rounds.find(r=>r.roundIndex === current) ?? rounds.at(-1);
  return <>
    <CupSwitch field={field} label={tr("cc.stage")} selected={String(selected?.roundIndex)}
      options={rounds.map(r=>({ value:String(r.roundIndex), text:knockoutRoundText(r.label,tr) }))}/>
    {rounds.map((r,i)=><RetainedPanel key={r.roundIndex} active={selected === r}>{children[i]}</RetainedPanel>)}
  </>;
}

function PairSources({ nodes, all, teams, groups }: {
  nodes: CompetitionTreeNode[]; all: CompetitionTreeNode[];
  teams: Map<string, {name:string}>; groups: Map<string,string>;
}) {
  const tr = useCopy();
  function label(source: CompetitionTreeSource) {
    if (source.teamId && teams.has(source.teamId)) return teams.get(source.teamId)?.name;
    if (source.type === "bye") return tr("Bye");
    if (source.type === "group_rank" && source.rank && source.groupId && groups.has(source.groupId))
      return tr("cw.seed",{name:groups.get(source.groupId)!,rank:source.rank});
    if (source.type === "best_ranked" && source.bestOrder) return tr("อันดับเพิ่มเติม")+" #"+source.bestOrder;
    const previous = all.find(n=>n.id===source.nodeId);
    return previous ? knockoutRoundText(previous.roundLabel,tr)+" · "+tr("cc.sourceWin",{n:previous.matchOrder}) : tr("cw.pending");
  }
  return <div className="cw-sources">{nodes.map(node=>
    <div key={node.id}><small>{tr("cw.pair",{n:node.matchOrder})}</small>
      <span>{label(node.homeSource)}</span><b>VS</b><span>{label(node.awaySource)}</span>
    </div>)}</div>;
}

function KnockoutRoundMatches({
  current,
  enforceReadiness = false,
  matches,
  matchReadiness,
  onSave,
  onCorrect,
  correctionContext,
  roundComplete,
  roundLabel,
  teamsById,
}: {
  current: boolean;
  enforceReadiness?: boolean;
  matches: CompetitionKnockoutMatchV2[];
  matchReadiness?: Map<string, { readiness: KnockoutNodeReadiness; waitingSources: (number | null)[] }>;
  onSave: (match: CompetitionKnockoutMatchV2, draft: ResultForm) => Promise<{ error?: string; ok: boolean }>;
  onCorrect?: (match: CompetitionKnockoutMatchV2, draft: ResultForm, reason: string) => Promise<{ error?: string; ok: boolean }>;
  correctionContext?: { matches: CompetitionKnockoutMatchV2[]; nodes: CompetitionTreeNode[] };
  roundComplete: boolean;
  roundLabel: string;
  teamsById: Map<string, { id: string; logo_url: string | null; name: string; short_name: string | null }>;
}) {
  const tr = useCopy();
  const [finishedCollapsed, setFinishedCollapsed] = useState(false);
  const [editingMatchId, setEditingMatchId] = useState("");
  const finishedMatches = matches.filter((match) => match.status === "finished");
  const displayedMatches = finishedCollapsed ? matches.filter((match) => match.status !== "finished") : matches;
  const finishedGoals = finishedMatches.reduce((total, match) => total + (match.home_score ?? 0) + (match.away_score ?? 0), 0);
  const hasWaitingMatches = enforceReadiness && matches.some((match) => getKnockoutMatchPresentation(matchReadiness?.get(match.id)?.readiness).state !== "ready");

  return (
    <section className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="flex flex-wrap items-center gap-2"><h3 className="text-xl font-black text-[#061426]">{knockoutRoundText(roundLabel, tr)}</h3>{current ? <span className="rounded-full bg-[#fff7e6] px-2 py-1 text-xs font-black text-[#8a6418]">{tr("รอบปัจจุบัน")}</span> : null}</div><p className="mt-1 text-sm font-semibold text-slate-600">{roundComplete ? tr("จบแล้ว {count} คู่", { count: finishedMatches.length }) : hasWaitingMatches ? tr("รอผู้ชนะจากรอบก่อนหน้าให้ครบก่อนเปิดบันทึกผล") : tr("กำหนดวันเวลา สนาม และบันทึกผลของแต่ละคู่ได้ที่นี่")}</p></div>{finishedMatches.length ? <button className="min-h-10 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm font-black text-[#061426] disabled:opacity-50" disabled={Boolean(editingMatchId)} onClick={() => setFinishedCollapsed((current) => !current)} title={editingMatchId ? tr("ปิดการแก้ไขผลก่อนพับรายการ") : undefined} type="button">{finishedCollapsed ? tr("แสดงผลการแข่งขัน") : tr("พับผลการแข่งขัน")}</button> : null}</div>
      {finishedCollapsed ? <p className="mt-2 text-xs font-bold text-slate-600">{tr("แข่งจบ {count} นัด · รวม {goals} ประตู", { count: finishedMatches.length, goals: finishedGoals })}</p> : null}
      <div className="mt-4 grid gap-3">{displayedMatches.map((match) => {
        const readiness = matchReadiness?.get(match.id);
        const presentation = enforceReadiness ? getKnockoutMatchPresentation(readiness?.readiness) : { editable: true, state: "ready" as const };
        const node = correctionContext?.nodes.find(n=>n.linkedMatchId === match.id);
        return <div key={match.id}>
          {node && <p className="cw-ref">{tr("cw.pair",{n:node.matchOrder})}</p>}
        <KnockoutMatchCard correctionContext={correctionContext} editable={presentation.editable} key={match.id} match={match} onCorrect={onCorrect} onEditingChange={(editing) => setEditingMatchId(editing ? match.id : "")} onSave={onSave} readinessState={presentation.state} teamsById={teamsById} waitingSources={readiness?.waitingSources} /></div>;
      })}</div>
    </section>
  );
}

function councilSourceLabel(source: CompetitionTreeSource, groupsById: Map<string, string>) {
  if (source.type === "best_ranked") return `อันดับเพิ่มเติม #${source.bestOrder ?? "?"}`;
  if (source.type === "manual_team") return "ผู้ดูแลเลือก";
  return `${groupsById.get(source.groupId ?? "") ?? "กลุ่ม"}${source.rank ?? "?"}`;
}

function CouncilPartitionBracket({
  competitionId,
  groupsById,
  partitionKey,
  teamsById,
}: {
  competitionId: string;
  groupsById: Map<string, string>;
  partitionKey: "division_1" | "division_2";
  teamsById: Map<string, { id: string; logo_url: string | null; name: string; short_name: string | null }>;
}) {
  const tr = useCopy();
  const router = useRouter();
  const [state, setState] = useState<CouncilBracketState | null>(null);
  const [draftSources, setDraftSources] = useState<CompetitionTreeSource[]>([]);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState<Notice>("");
  const [pending, startTransition] = useTransition();
  const theme = partitionKey === "division_1"
    ? { accent: "border-blue-200", badge: "border-[#d8ad45]/45 bg-[#fffdf7] text-[#8a6418]", heading: "text-blue-900", surface: "bg-blue-50/30" }
    : { accent: "border-emerald-200", badge: "border-slate-300 bg-slate-50 text-slate-700", heading: "text-emerald-900", surface: "bg-emerald-50/30" };

  useEffect(() => {
    let active = true;
    void getCouncilBracketStateV2(competitionId, partitionKey).then((result) => {
      if (!active) return;
      if (!result.ok || !("nodes" in result)) {
        setError(result.error ?? "ไม่สามารถโหลดสายการแข่งขันได้");
        return;
      }
      setState(result);
      setDraftSources(result.pairingSources);
    });
    return () => { active = false; };
  }, [competitionId, partitionKey]);

  const roundRuntime = useMemo(() => state ? deriveKnockoutRoundRuntime({ matches: state.matches, nodes: state.nodes }) : null, [state]);
  const rounds = useMemo(() => {
    if (!state) return [];
    const matchesById = new Map(state.matches.map((match) => [match.id, match]));
    return (roundRuntime?.rounds ?? []).map(({ complete, nodes, roundIndex }) => {
      const matches = nodes.flatMap((node) => node.linkedMatchId ? [matchesById.get(node.linkedMatchId)].filter((match): match is CouncilBracketMatch => Boolean(match)) : []);
      return { complete, label: nodes[0]?.roundLabel ?? `Round ${roundIndex + 1}`, matches, nodes, roundIndex };
    });
  }, [roundRuntime, state]);
  const currentRound = roundRuntime?.currentRound ?? null;
  const matchReadiness = useMemo(() => {
    if (!state) return new Map<string, { readiness: KnockoutNodeReadiness; waitingSources: (number | null)[] }>();
    const nodesById = new Map(state.nodes.map((node) => [node.id, node]));
    const readinessByMatchId = buildKnockoutMatchReadinessByMatchId({ matches: state.matches, nodes: state.nodes });
    return new Map(state.nodes.flatMap((node) => {
      if (!node.linkedMatchId) return [];
      const readiness = readinessByMatchId.get(node.linkedMatchId);
      if (!readiness) return [];
      const waitingSources = readiness.waitingNodeIds.map((nodeId) => {
        const sourceNode = nodesById.get(nodeId);
        return sourceNode?.matchOrder ?? null;
      });
      return [[node.linkedMatchId, { readiness, waitingSources }] as const];
    }));
  }, [state]);
  const roundReadiness = useMemo(() => new Map((roundRuntime?.rounds ?? []).map((round) => [round.roundIndex, round.playable])), [roundRuntime]);
  const prematureFixtureDrafts = useMemo(() => state ? getPrematureKnockoutFixtureDrafts({ matches: state.matches, nodes: state.nodes }) : { matchIds: [], nodeIds: [] }, [state]);
  function swapSource(currentIndex: number, nextIndex: number) {
    if (currentIndex === nextIndex) return;
    setDraftSources((current) => current.map((source, index) => index === currentIndex ? current[nextIndex] : index === nextIndex ? current[currentIndex] : source));
  }

  function confirmBracket() {
    if (!state) return;
    setError("");
    startTransition(async () => {
      const result = await confirmCouncilBracketV2(competitionId, partitionKey, draftSources);
      if (!result.ok || !("nodes" in result)) return setError(result.error ?? "ไม่สามารถยืนยันการจัดสายได้");
      setState(result);
      setDraftSources(result.pairingSources);
      setEditing(false);
      setMessage("ยืนยันการจัดสายแล้ว พร้อมสร้างโปรแกรมทีละรอบ");
      router.refresh();
    });
  }

  function createFixtures(roundIndex: number, label: string) {
    setError("");
    startTransition(async () => {
      const result = await createCouncilPartitionFixturesV2(competitionId, partitionKey, roundIndex);
      if (!result.ok || !("nodes" in result)) return setError(result.error ?? "ไม่สามารถสร้างโปรแกรมการแข่งขันได้");
      setState(result);
      setMessage({ key: "สร้างโปรแกรม{round}แล้ว", round: label });
      router.refresh();
    });
  }

  function repairPrematureFixtures() {
    if (!state || !prematureFixtureDrafts.nodeIds.length || !window.confirm(tr("จะล้างเฉพาะโปรแกรมรอบถัดไปที่สร้างผิดลำดับและยังไม่มีผลการแข่งขัน โดยไม่กระทบทีมผ่านเข้ารอบหรือผลรอบแบ่งกลุ่ม"))) return;
    setError("");
    startTransition(async () => {
      const result = await repairCouncilPrematureFixtureDraftsV2(competitionId, partitionKey);
      if (!result.ok || !("nodes" in result)) return setError(result.error ?? "ไม่สามารถล้างโปรแกรมร่างได้");
      setState(result);
      setMessage({ key: "ล้างโปรแกรมรอบถัดไปที่สร้างผิดลำดับ {count} คู่แล้ว", values: { count: prematureFixtureDrafts.nodeIds.length } });
      router.refresh();
    });
  }

  async function saveMatch(match: CompetitionKnockoutMatchV2, draft: ResultForm) {
    const result = await saveCouncilPartitionMatchV2({
      awayScore: score(draft.awayScore), competitionId, homeScore: score(draft.homeScore), matchDate: draft.matchDate ? new Date(draft.matchDate).toISOString() : null, matchId: match.id, partitionKey, penaltyAwayScore: score(draft.penaltyAwayScore), penaltyHomeScore: score(draft.penaltyHomeScore), status: draft.status, venue: draft.venue.trim() || null,
    });
    if (!result.ok || !("nodes" in result)) return { error: result.error, ok: false };
    setState(result);
    window.dispatchEvent(new CustomEvent("council-bracket-updated"));
    window.dispatchEvent(new CustomEvent("council-knockout-reset-inspection-changed"));
    router.refresh();
    return { ok: true };
  }

  async function correctMatch(match: CompetitionKnockoutMatchV2, draft: ResultForm, reason: string) {
    const result = await correctCouncilPartitionMatchV2({ awayScore: score(draft.awayScore), competitionId, homeScore: score(draft.homeScore), matchDate: draft.matchDate ? new Date(draft.matchDate).toISOString() : null, matchId: match.id, partitionKey, penaltyAwayScore: score(draft.penaltyAwayScore), penaltyHomeScore: score(draft.penaltyHomeScore), reason, status: draft.status, venue: draft.venue.trim() || null });
    if (!result.ok || !("nodes" in result)) return { error: result.error, ok: false };
    setState(result);
    window.dispatchEvent(new CustomEvent("council-bracket-updated"));
    window.dispatchEvent(new CustomEvent("council-knockout-reset-inspection-changed"));
    router.refresh();
    return { ok: true };
  }

  const firstRoundPairs = useMemo(() => Array.from({ length: Math.floor(draftSources.length / 2) }, (_, index) => [draftSources[index * 2], draftSources[index * 2 + 1]] as const), [draftSources]);
  const label = partitionKey === "division_1" ? "Division 1" : "Division 2";
  return <section className={`mt-3 min-w-0 scroll-mt-28 rounded-md border ${theme.accent} ${theme.surface} p-2 sm:p-3`} id={partitionKey === "division_1" ? "cup-knockout-d1" : "cup-knockout-d2"}>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className={`text-xl font-black ${theme.heading}`}>{label}</h3></div><span className={`rounded-full border px-3 py-1.5 text-xs font-black ${theme.badge}`}>{state?.status === "completed" ? tr("ได้แชมป์แล้ว") : state?.nodes.length ? tr("จัดสายแล้ว") : tr("รอจัดสาย")}</span></div>
    {prematureFixtureDrafts.nodeIds.length ? <button className="mt-3 min-h-10 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-black text-amber-900 disabled:opacity-60" disabled={pending} onClick={repairPrematureFixtures} type="button">{tr("ล้างโปรแกรมรอบถัดไปที่สร้างผิดลำดับ")}</button> : null}
    {error ? <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-800">{tr(error)}</p> : null}
    {message ? <p className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">{noticeText(tr, message)}</p> : null}
    {!state ? <p className="mt-4 text-sm font-bold text-slate-600">{tr("กำลังโหลด...")}</p> : !state.nodes.length ? <><div className="mt-4 flex flex-wrap gap-2"><button className="min-h-10 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-black text-[#061426]" onClick={() => { setDraftSources(state.pairingSources); setEditing(false); }} type="button">{tr("ใช้การจัดสายอัตโนมัติ")}</button><button className="min-h-10 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-black text-[#061426]" onClick={() => setEditing((value) => !value)} type="button">{editing ? tr("ดูตัวอย่างคู่") : tr("แก้ไขคู่ก่อนยืนยัน")}</button></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{firstRoundPairs.map(([home, away], pairIndex) => <article className="min-w-0 rounded-md border border-slate-200 bg-white p-3" key={pairIndex}><p className={`text-xs font-black ${theme.heading}`}>{tr("คู่ที่")} {pairIndex + 1}</p>{[home, away].map((source, side) => <div className="mt-2" key={`${pairIndex}-${side}`}>{editing ? <select className="min-h-10 w-full rounded-md border border-slate-200 px-2 text-sm font-bold" onChange={(event) => swapSource(pairIndex * 2 + side, Number(event.target.value))} value={pairIndex * 2 + side}>{draftSources.map((candidate, candidateIndex) => <option key={`${candidate.teamId}-${candidateIndex}`} value={candidateIndex}>{teamsById.get(candidate.teamId ?? "")?.name ?? "ทีม"} · {councilSourceLabel(candidate, groupsById)}</option>)}</select> : <p className="break-words text-sm font-black text-[#061426]">{teamsById.get(source?.teamId ?? "")?.name ?? "ทีม"} <span className="text-xs text-slate-500">{source ? councilSourceLabel(source, groupsById) : ""}</span></p>}{side === 0 ? <p className="py-1 text-center text-xs font-bold text-slate-400">{tr("พบ")}</p> : null}</div>)}</article>)}</div><button className="mt-4 min-h-11 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] disabled:opacity-60" disabled={pending || draftSources.length !== state.entrantCount} onClick={confirmBracket} type="button">{pending ? tr("กำลังยืนยัน...") : tr("ยืนยันการจัดสาย")}</button></> : <div><RoundView rounds={rounds} current={currentRound?.roundIndex} field={partitionKey}>{rounds.map((round, index) => {
      const previous = rounds[index - 1];
      const current = currentRound?.roundIndex === round.roundIndex;
      if (round.complete || (current && round.matches.length === round.nodes.length) || (!current && round.matches.length > 0)) return <KnockoutRoundMatches correctionContext={{ matches: state.matches, nodes: state.nodes }} current={current} enforceReadiness key={round.roundIndex} matchReadiness={matchReadiness} matches={round.matches as CompetitionKnockoutMatchV2[]} onCorrect={correctMatch} onSave={saveMatch} roundComplete={round.complete} roundLabel={round.label} teamsById={teamsById} />;
      const readyForFixtures = roundReadiness.get(round.roundIndex) ?? false;
      return <section className="rounded-md border border-slate-200 bg-white p-4" key={round.roundIndex}><h4 className="text-lg font-black text-[#061426]">{knockoutRoundText(round.label, tr)}</h4><PairSources nodes={round.nodes} all={state.nodes} groups={groupsById} teams={teamsById}/>{current ? <><p className="mt-1 text-sm font-semibold text-slate-600">{readyForFixtures ? tr("ทีมพร้อมแล้ว กรุณาสร้างโปรแกรมการแข่งขันรอบนี้") : tr("รอผู้ชนะจากรอบก่อนหน้าให้ครบก่อนสร้างโปรแกรม")}</p><button className="mt-3 min-h-10 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] disabled:opacity-60" disabled={pending || !readyForFixtures} onClick={() => createFixtures(round.roundIndex, round.label)} type="button">{pending ? tr("กำลังสร้าง...") : tr("สร้างโปรแกรม: {round}", { round: knockoutRoundText(round.label, tr) })}</button></> : <><p className="mt-1 text-sm font-semibold text-slate-600">{tr("รอผลการแข่งขัน: {round}", { round: previous ? knockoutRoundText(previous.label, tr) : tr("รอบก่อนหน้า") })}</p><p className="mt-1 text-xs font-bold text-slate-500">{tr("จำนวนคู่ที่รอผู้ชนะจากรอบก่อน: {count}", { count: round.nodes.length })}</p></>}</section>;
    })}</RoundView></div>}
  </section>;
}

function CouncilChampions({ competitionId, competitionStatus, teamsById }: { competitionId: string; competitionStatus: string | null; teamsById: Map<string, { id: string; logo_url: string | null; name: string; short_name: string | null }> }) {
  const tr = useCopy();
  const router = useRouter();
  const [division1, setDivision1] = useState<CouncilBracketState | null>(null);
  const [division2, setDivision2] = useState<CouncilBracketState | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    let active = true;
    const load = () => { void Promise.all([getCouncilBracketStateV2(competitionId, "division_1"), getCouncilBracketStateV2(competitionId, "division_2")]).then(([d1, d2]) => { if (!active) return; if (d1.ok && "nodes" in d1) setDivision1(d1); if (d2.ok && "nodes" in d2) setDivision2(d2); }); };
    load();
    window.addEventListener("council-bracket-updated", load);
    return () => { active = false; window.removeEventListener("council-bracket-updated", load); };
  }, [competitionId]);
  const champion = (state: CouncilBracketState | null) => {
    if (!state) return undefined;
    const persistedChampion = state.championTeamId ? teamsById.get(state.championTeamId) : undefined;
    if (persistedChampion) return persistedChampion;
    const finalRound = deriveKnockoutRoundRuntime(state).finalRound;
    const finalMatch = finalRound?.nodes[0]?.linkedMatchId
      ? state.matches.find((match) => match.id === finalRound.nodes[0]?.linkedMatchId)
      : undefined;
    return finalRound?.complete && finalMatch?.winner_team_id
      ? teamsById.get(finalMatch.winner_team_id)
      : undefined;
  };
  const championDate = (state: CouncilBracketState | null) => state?.championAt ? new Intl.DateTimeFormat(tr.locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }).format(new Date(state.championAt)) : "";
  const d1Champion = champion(division1);
  const d2Champion = champion(division2);
  const ready = Boolean(d1Champion && d2Champion);
  function complete() { if (!ready || !window.confirm(tr("ปิดการแข่งขันโดยยืนยันแชมป์ Division 1: {d1} และ Division 2: {d2}?", {d1:d1Champion?.name ?? "",d2:d2Champion?.name ?? ""}))) return; setError(""); startTransition(async () => { const result = await completeCouncilCupCompetitionV2(competitionId); if (!result.ok) return setError(result.error ?? "ไม่สามารถปิดการแข่งขันได้"); router.refresh(); }); }
  return <section className="mt-6 min-w-0 scroll-mt-28 rounded-lg border border-slate-200 bg-white p-4 sm:p-5" id="cup-champion"><h3 className="text-xl font-black text-[#061426]">{tr("Champion")}</h3><div className="mt-4 grid gap-3 sm:grid-cols-2"><article className="rounded-md border border-blue-200 bg-blue-50/30 p-3"><p className="text-xs font-black text-blue-900">{tr("Champion Division 1")}</p><p className="mt-1 text-lg font-black text-[#061426]">{d1Champion?.name ?? tr("รอผลรอบชิงชนะเลิศ")}</p>{d1Champion ? <p className="mt-1 text-xs font-bold text-blue-800">{tr("ได้แชมป์:")} {championDate(division1)}</p> : null}</article><article className="rounded-md border border-emerald-200 bg-emerald-50/30 p-3"><p className="text-xs font-black text-emerald-900">{tr("Champion Division 2")}</p><p className="mt-1 text-lg font-black text-[#061426]">{d2Champion?.name ?? tr("รอผลรอบชิงชนะเลิศ")}</p>{d2Champion ? <p className="mt-1 text-xs font-bold text-emerald-800">{tr("ได้แชมป์:")} {championDate(division2)}</p> : null}</article></div><div className="mt-4 flex flex-wrap gap-2 text-xs font-black"><span className={d1Champion ? "rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-blue-900" : "rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-500"}>{tr("Champion D1")} {d1Champion ? "✓" : tr("รอผล")}</span><span className={d2Champion ? "rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-900" : "rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-500"}>{tr("Champion D2")} {d2Champion ? "✓" : tr("รอผล")}</span></div>{error ? <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-800">{tr(error)}</p> : null}{ready && competitionStatus !== "completed" ? <div className="mt-4 flex flex-wrap items-center gap-3"><span className="rounded-full border border-[#d8ad45]/40 bg-[#fff7e6] px-3 py-1.5 text-sm font-black text-[#8a6418]">{tr("พร้อมปิดการแข่งขัน")}</span><button className="min-h-11 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] disabled:opacity-60" disabled={pending} onClick={complete} type="button">{tr("ตรวจสอบและปิดการแข่งขัน")}</button></div> : null}{competitionStatus === "completed" ? <span className="mt-4 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-black text-emerald-800">{tr("Completed · การแข่งขันเสร็จสิ้น")}</span> : null}</section>;
}

export function AdminCompetitionTreeEngineV2({
  summaryView,
  bracketCapacity,
  competitionId,
  competitionStatus,
  configReady,
  entryMode,
  initialMatches,
  initialSummary,
  nodes,
  qualificationApproved,
  qualificationSnapshot,
  groupNames,
  teams,
  templateKey,
  workflow,
}: AdminCompetitionTreeEngineV2Props) {
  const tr = useCopy();
  const router = useRouter();
  const [generatedSummary, setGeneratedSummary] = useState<CompetitionTreeSummary | null>(null);
  const [currentWorkflow, setCurrentWorkflow] = useState(workflow);
  const [fixtureResult, setFixtureResult] = useState<CompetitionFixturesV2Result | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState<Notice>("");
  const [isPending, startTransition] = useTransition();
  const [knockoutMatches, setKnockoutMatches] = useState(initialMatches);
  const [competitionCompleted, setCompetitionCompleted] = useState(competitionStatus === "completed");
  const isCompetitionCompleted = competitionCompleted || competitionStatus === "completed";
  const [localNodeLinks, setLocalNodeLinks] = useState<Record<string, string>>({});
  const [activeCardId, setActiveCardId] = useState("");
  const qualifiedSources = useMemo<KswQualificationSource[]>(() => {
    const groupsById = new Map(groupNames.map((group) => [group.id, group.name]));
    const teamsById = new Map(teams.map((team) => [team.id, team.name]));
    return qualificationSnapshot.map((source) => ({
      ...source,
      label: source.type === "best_ranked"
        ? `อันดับเพิ่มเติม #${source.bestOrder ?? "?"}`
        : `${groupsById.get(source.groupId ?? "") ?? "กลุ่ม"}${source.rank ?? "?"}`,
      teamName: source.teamId ? teamsById.get(source.teamId) : undefined,
    }));
  }, [groupNames, qualificationSnapshot, teams]);
  const templateValidation = useMemo(
    () => new Map(listKnockoutTemplates().map((template) => [template.key, validateKnockoutTemplateSources(template.key, qualifiedSources)])),
    [qualifiedSources],
  );
  const [selectedTemplate, setSelectedTemplate] = useState<KnockoutTemplateKey | null>(templateKey);
  const [councilState, setCouncilState] = useState<CouncilDivisionState | null>(null);
  const [councilPreflight, setCouncilPreflight] = useState<CouncilTemplatePreflightResult | null>(null);
  const [councilResetInspection, setCouncilResetInspection] = useState<CouncilKnockoutResetInspection | null>(null);
  const [councilExtras, setCouncilExtras] = useState<CouncilDivisionExtraSelections>({ division1: [], division2: [] });
  const [templateSelectionOpen, setTemplateSelectionOpen] = useState(false);
  const [templateConfirmationKey, setTemplateConfirmationKey] = useState<KnockoutTemplateKey | null>(null);
  const selectedTemplateDefinition = selectedTemplate ? getKnockoutTemplate(selectedTemplate) : undefined;
  const defaultPairing = useMemo(
    () => selectedTemplateDefinition ? buildKnockoutTemplatePreview(selectedTemplateDefinition.key, qualifiedSources) : null,
    [qualifiedSources, selectedTemplateDefinition],
  );
  const [draftSources, setDraftSources] = useState<KswQualificationSource[]>(() => (defaultPairing?.sources as KswQualificationSource[] | undefined) ?? []);
  const [editingPairing, setEditingPairing] = useState(false);
  const activeCardRef = useRef("");
  const templateConfirmationButtonRef = useRef<HTMLButtonElement>(null);
  const summary = generatedSummary ?? initialSummary;
  const status = currentWorkflow?.status ?? "draft";
  const teamsById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const visibleKnockoutMatches = useMemo(() => {
    const matchesById = new Map(initialMatches.map((match) => [match.id, match]));
    knockoutMatches.forEach((match) => matchesById.set(match.id, match));
    return Array.from(matchesById.values());
  }, [initialMatches, knockoutMatches]);
  const effectiveNodes = useMemo(
    () => nodes.map((node) => localNodeLinks[node.id] ? { ...node, linkedMatchId: localNodeLinks[node.id] } : node),
    [localNodeLinks, nodes],
  );
  const templateSwitchGuard = getKnockoutTemplateSwitchGuard({
    matches: visibleKnockoutMatches.map((match) => ({ awayScore: match.away_score, homeScore: match.home_score, penaltyAwayScore: match.penalty_away_score, penaltyHomeScore: match.penalty_home_score, status: match.status, winnerTeamId: match.winner_team_id })),
    nodes: effectiveNodes,
    qualificationSnapshot,
  });
  const confirmationTemplate = templateConfirmationKey ? getKnockoutTemplate(templateConfirmationKey) : undefined;

  useEffect(() => {
    if (!templateConfirmationKey) return;
    templateConfirmationButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isPending) setTemplateConfirmationKey(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPending, templateConfirmationKey]);
  const standardRoundEngine = useMemo(() => deriveKnockoutRoundState({
    matches: visibleKnockoutMatches.map((match) => ({
      awayScore: match.away_score,
      homeScore: match.home_score,
      id: match.id,
      penaltyAwayScore: match.penalty_away_score,
      penaltyHomeScore: match.penalty_home_score,
      status: match.status,
      winnerTeamId: match.winner_team_id,
    })),
    nodes: effectiveNodes,
    qualificationSnapshot,
  }), [effectiveNodes, qualificationSnapshot, visibleKnockoutMatches]);
  const knockoutRounds = useMemo<KnockoutRoundView[]>(() => {
    const matchesById = new Map(visibleKnockoutMatches.map((match) => [match.id, match]));
    const grouped = new Map<number, CompetitionTreeNode[]>();
    effectiveNodes.forEach((node) => grouped.set(node.roundIndex, [...(grouped.get(node.roundIndex) ?? []), node]));
    return Array.from(grouped.entries())
      .sort(([roundA], [roundB]) => roundA - roundB)
      .map(([roundIndex, roundNodes]) => {
        const matches = roundNodes.flatMap((node) => node.linkedMatchId ? [matchesById.get(node.linkedMatchId)].filter((match): match is CompetitionKnockoutMatchV2 => Boolean(match)) : []);
        return {
          allMatchesReady: matches.length === roundNodes.length,
          complete: standardRoundEngine.rounds.find((round) => round.roundIndex === roundIndex)?.complete ?? false,
          label: roundNodes[0]?.roundLabel ?? `Round ${roundIndex + 1}`,
          matches,
          nodes: roundNodes,
          roundIndex,
        };
      });
  }, [effectiveNodes, standardRoundEngine.rounds, visibleKnockoutMatches]);
  const currentRoundIndex = standardRoundEngine.currentRound?.roundIndex ?? null;
  const currentRound = knockoutRounds.find((round) => round.roundIndex === currentRoundIndex);
  const statusLabel = status === "fixtures_created" && currentRound
    ? tr(currentRound.allMatchesReady ? "กำลังแข่งขัน{round}" : "พร้อมสร้างโปรแกรม{round}", { round: knockoutRoundText(currentRound.label, tr) })
    : competitionEngineV2StatusLabel(status)[tr.locale === "en" ? "en" : "th"];
  const { anchor, params } = useCupLocation();
  const linked = effectiveNodes.find(n=>n.linkedMatchId && anchor === "knockout-match-"+n.linkedMatchId);
  const division = anchor === "cup-knockout-d2" || linked?.partitionKey === "division_2" ||
    (anchor !== "cup-knockout-d1" && params.get("division") === "division_2") ? "division_2" : "division_1";
  const finalNode = knockoutRounds.at(-1)?.nodes[0];
  const final = visibleKnockoutMatches.find(m=>m.id===finalNode?.linkedMatchId);
  const champion = final?.status === "finished" && final.winner_team_id ? teamsById.get(final.winner_team_id) : undefined;
  const runner = champion && final ? teamsById.get(champion.id === final.home_team_id ? final.away_team_id : final.home_team_id) : null;
  const previewMatches = useMemo(() => {
    if (!configReady || !bracketCapacity || !draftSources.length) return [];
    try {
      const preview = buildCompetitionTree({
        bracketCapacity,
        competitionId,
        entrantCount: draftSources.length,
        entryMode,
        entrants: draftSources,
        idFactory: () => crypto.randomUUID(),
      });
      const firstRound = Math.min(...preview.nodes.map((node) => node.roundIndex));
      return preview.nodes.filter((node) => node.roundIndex === firstRound);
    } catch {
      return [];
    }
  }, [bracketCapacity, competitionId, configReady, draftSources, entryMode]);

  useEffect(() => {
    if (!activeCardId) return;
    const element = document.getElementById(activeCardId);
    if (!element) return;
    const rect = element.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) element.scrollIntoView({ block: "center" });
  }, [activeCardId, knockoutMatches]);

  useEffect(() => {
    if (!configReady || !qualificationApproved || (status !== "reviewed" && status !== "fixtures_created")) return;
    let active = true;
    void previewCompetitionFixturesV2(competitionId).then((result) => {
      if (active) setFixtureResult(result);
    });
    return () => {
      active = false;
    };
  }, [competitionId, configReady, qualificationApproved, status]);

  useEffect(() => {
    if (selectedTemplate !== "council_two_division" || !qualificationApproved) return;
    let active = true;
    void getCouncilDivisionStateV2(competitionId).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setError(result.error ?? "ไม่สามารถโหลดข้อมูลการแบ่งดิวิชั่น");
        return;
      }
      setCouncilState(result.state ?? null);
      setCouncilExtras({ division1: result.state?.recommendedDivision1ExtraTeamIds ?? [], division2: result.state?.recommendedDivision2ExtraTeamIds ?? [] });
    });
    return () => { active = false; };
  }, [competitionId, qualificationApproved, selectedTemplate]);

  useEffect(() => {
    if (selectedTemplate !== "council_two_division") return;
    let active = true;
    void getCouncilTemplatePreflightV2(competitionId).then((result) => {
      if (active) setCouncilPreflight(result);
    });
    return () => { active = false; };
  }, [competitionId, selectedTemplate]);

  useEffect(() => {
    if (selectedTemplate !== "council_two_division" || !qualificationApproved) return;
    let active = true;
    const loadInspection = () => {
      void inspectCouncilKnockoutRuntimeResetV2(competitionId).then((result) => {
        if (active) setCouncilResetInspection(result.ok && result.inspection ? result.inspection : null);
      });
    };
    loadInspection();
    window.addEventListener("council-knockout-reset-inspection-changed", loadInspection);
    return () => { active = false; window.removeEventListener("council-knockout-reset-inspection-changed", loadInspection); };
  }, [competitionId, qualificationApproved, selectedTemplate]);

  function generateTree() {
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await generateCompetitionTreeV2(competitionId, draftSources);
      if (!result.ok) {
        setError(result.error ?? "ไม่สามารถสร้างโครงสร้างการแข่งขันได้");
        return;
      }
      setGeneratedSummary(result.summary ?? null);
      setCurrentWorkflow((current) => current ? { ...current, hasValidTree: true, warning: null } : current);
      setMessage(initialSummary ? "โครงสร้างการแข่งขันถูกต้องและไม่มีการเปลี่ยนแปลง" : "บันทึกโครงสร้างการแข่งขันแล้ว ยังไม่ได้สร้างโปรแกรมแข่งขัน");
      router.refresh();
    });
  }

  function chooseTemplate(templateKey: KnockoutTemplateKey) {
    const template = getKnockoutTemplate(templateKey);
    if (!template?.enabled) return;
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await selectCompetitionKnockoutTemplateV2(competitionId, templateKey);
      if (!result.ok) {
        setError(result.error ?? "ไม่สามารถเลือกรูปแบบการแข่งขันได้");
        return;
      }
      setSelectedTemplate(templateKey);
      setCouncilState(null);
      setCouncilPreflight(null);
      setCouncilExtras({ division1: [], division2: [] });
      setTemplateSelectionOpen(false);
      setDraftSources(buildKnockoutTemplatePreview(template.key, qualifiedSources).sources as KswQualificationSource[]);
      setEditingPairing(false);
      setTemplateConfirmationKey(null);
      setMessage({ key: "เลือก {name} แล้ว", values: { name: template.name } });
      router.refresh();
    });
  }

  function requestTemplateChange(templateKey: KnockoutTemplateKey) {
    if (templateKey === selectedTemplate || isPending) return;
    if (!templateSwitchGuard.allowed) {
      setError(templateSwitchGuard.message);
      return;
    }
    setError("");
    setTemplateConfirmationKey(templateKey);
  }

  function saveCouncilDraft() {
    setError("");
    startTransition(async () => {
      const result = await saveCouncilDivisionDraftV2(competitionId, councilExtras);
      if (!result.ok) return setError(result.error ?? "ไม่สามารถบันทึกร่างการแบ่งดิวิชั่น");
      setCouncilState(result.state ?? null);
      setMessage("บันทึกร่างการแบ่งดิวิชั่นแล้ว");
      router.refresh();
    });
  }

  function approveCouncilDivisions() {
    setError("");
    startTransition(async () => {
      const result = await approveCouncilDivisionsV2(competitionId, councilExtras);
      if (!result.ok) return setError(result.error ?? "ไม่สามารถยืนยันการแบ่งดิวิชั่น");
      setCouncilState(result.state ?? null);
      setMessage("อนุมัติการแบ่งดิวิชั่นแล้ว พร้อมจัดสายแยกในขั้นถัดไป");
      router.refresh();
    });
  }

  function reopenCouncilDivisions() {
    if (!window.confirm(tr("ระบบจะล้างสายและโปรแกรมน็อกเอาต์ที่ยังไม่มีผล เพื่อเปิดให้แก้ไข Division โดยไม่ลบผลรอบแบ่งกลุ่ม"))) return;
    setError("");
    startTransition(async () => {
      const result = await reopenCouncilDivisionsV2(competitionId);
      if (!result.ok) return setError(result.error ?? "ไม่สามารถเปิดการแบ่งดิวิชั่นเพื่อแก้ไข");
      setCouncilState(result.state ?? null);
      setCouncilExtras({ division1: result.state?.recommendedDivision1ExtraTeamIds ?? [], division2: result.state?.recommendedDivision2ExtraTeamIds ?? [] });
      setMessage("เปิดการแบ่งดิวิชั่นเพื่อแก้ไขแล้ว");
      window.dispatchEvent(new CustomEvent("council-knockout-reset-inspection-changed"));
      router.refresh();
    });
  }

  function resetCouncilKnockout() {
    if (!window.confirm(tr("ล้างสายและโปรแกรมน็อกเอาต์ที่ยังไม่มีผล? ทีมผ่านเข้ารอบและผลรอบแบ่งกลุ่มจะไม่ถูกลบ"))) return;
    setError("");
    startTransition(async () => {
      const result = await resetCouncilKnockoutRuntimeV2(competitionId);
      if (!result.ok) return setError(result.error ?? "ไม่สามารถล้างข้อมูลน็อกเอาต์");
      setMessage("ล้างสายและโปรแกรมน็อกเอาต์แล้ว พร้อมจัดสายใหม่");
      window.dispatchEvent(new CustomEvent("council-bracket-updated"));
      window.dispatchEvent(new CustomEvent("council-knockout-reset-inspection-changed"));
      router.refresh();
    });
  }

  function openTemplateSelection() {
    if (!templateSwitchGuard.allowed) {
      setError(templateSwitchGuard.message);
      return;
    }
    if (!window.confirm(tr("การเปลี่ยนรูปแบบจะล้างโครงสร้างและการจัดสายรอบน็อกเอาต์ที่ยืนยันไว้ แต่จะไม่ลบทีมผ่านเข้ารอบหรือผลรอบแบ่งกลุ่ม"))) return;
    setError("");
    setMessage("");
    setTemplateSelectionOpen(true);
  }

  function sourceKey(source: CompetitionTreeSource) {
    return `${source.type}:${source.teamId ?? ""}:${source.groupId ?? ""}:${source.rank ?? ""}:${source.bestOrder ?? ""}`;
  }

  function selectSource(currentSourceKey: string, replacementSourceKey: string) {
    const currentIndex = draftSources.findIndex((source) => sourceKey(source) === currentSourceKey);
    const replacementIndex = draftSources.findIndex((source) => sourceKey(source) === replacementSourceKey);
    if (currentIndex < 0 || replacementIndex < 0 || currentIndex === replacementIndex) return;
    setDraftSources((current) => current.map((source, index) => index === currentIndex ? current[replacementIndex] : index === replacementIndex ? current[currentIndex] : source));
  }

  function reviewTree() {
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await reviewCompetitionTreeV2(competitionId);
      if (!result.ok) {
        setError(result.error ?? "ไม่สามารถตรวจสอบโครงสร้างการแข่งขันได้");
        return;
      }
      setCurrentWorkflow(result.workflow ?? currentWorkflow);
      setMessage("ยืนยันโครงสร้างการแข่งขันแล้ว พร้อมสำหรับการสร้างโปรแกรมในขั้นถัดไป");
      router.refresh();
    });
  }

  function reopenTree() {
    if (!window.confirm(tr("กลับไปแก้ไขโครงสร้างการแข่งขัน? การดำเนินการนี้จะไม่ลบ configuration หรือ tree ที่บันทึกไว้"))) return;
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await reopenCompetitionTreeV2(competitionId, "REOPEN");
      if (!result.ok) {
        setError(result.error ?? "ไม่สามารถกลับไปแก้ไขโครงสร้างการแข่งขันได้");
        return;
      }
      setCurrentWorkflow(result.workflow ?? currentWorkflow);
      setMessage("กลับสู่สถานะกำลังตั้งค่าแล้ว โครงสร้างเดิมยังคงอยู่");
      router.refresh();
    });
  }

  function createFixtures(roundIndex: number, roundLabel: string) {
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await createCompetitionFixturesV2(competitionId, roundIndex);
      setFixtureResult(result);
      if (!result.ok) {
        setError(result.error ?? result.errors[0] ?? "Could not create knockout fixtures.");
        return;
      }
      if (!result.matches || !result.roundMatches || !result.linkedNodes || result.roundMatches.length !== result.linkedNodes.length) {
        setError("สร้างโปรแกรมแล้ว แต่ไม่สามารถโหลดคู่แข่งขันของรอบนี้ได้");
        return;
      }
      setKnockoutMatches(result.matches);
      setLocalNodeLinks((current) => ({
        ...current,
        ...Object.fromEntries(result.linkedNodes!.map((link) => [link.nodeId, link.matchId])),
      }));
      setCurrentWorkflow((current) => current ? { ...current, hasLinkedMatches: result.linkedCount > 0, status: result.status ?? current.status } : current);
      setMessage({ key: result.createdCount ? "สร้างโปรแกรม{round} {count} คู่แล้ว" : "โปรแกรม{round} ถูกสร้างไว้แล้ว", round: roundLabel, values: { count: result.createdCount ?? 0 } });
      router.refresh();
    });
  }

  async function saveMatch(match: CompetitionKnockoutMatchV2, form: ResultForm) {
    const cardId = `knockout-match-${match.id}`;
    activeCardRef.current = cardId;
    setActiveCardId(cardId);
    const result = await saveCompetitionKnockoutMatchV2({
      awayScore: score(form.awayScore),
      competitionId,
      homeScore: score(form.homeScore),
      matchDate: form.matchDate ? new Date(`${form.matchDate}:00+07:00`).toISOString() : null,
      matchId: match.id,
      penaltyAwayScore: score(form.penaltyAwayScore),
      penaltyHomeScore: score(form.penaltyHomeScore),
      status: form.status,
      venue: form.venue.trim() || null,
    });
    if (!result.ok || !result.matches) return { error: result.error ?? "ไม่สามารถบันทึกผลการแข่งขันได้", ok: false };
    setKnockoutMatches(result.matches);
    router.refresh();
    return { ok: true };
  }

  async function correctMatch(match: CompetitionKnockoutMatchV2, form: ResultForm, reason: string) {
    const result = await correctCompetitionKnockoutMatchV2({ awayScore: score(form.awayScore), competitionId, homeScore: score(form.homeScore), matchDate: form.matchDate ? new Date(`${form.matchDate}:00+07:00`).toISOString() : null, matchId: match.id, penaltyAwayScore: score(form.penaltyAwayScore), penaltyHomeScore: score(form.penaltyHomeScore), reason, status: form.status, venue: form.venue.trim() || null });
    if (!result.ok || !result.matches) return { error: result.error ?? "ไม่สามารถแก้ไขย้อนหลังได้", ok: false };
    setKnockoutMatches(result.matches);
    router.refresh();
    return { ok: true };
  }

  function completeCompetition() {
    if (!champion) return;
    if (!window.confirm(tr("ตรวจสอบผลแล้วปิดการแข่งขัน โดยประกาศ {champion} เป็นแชมป์?", {champion:champion.name}))) return;
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await completeCupCompetitionV2(competitionId);
      if (!result.ok) {
        setError(result.error ?? "ไม่สามารถปิดการแข่งขันได้");
        return;
      }
      setCompetitionCompleted(true);
      setMessage({ key: "ปิดการแข่งขันแล้ว · แชมป์: {team}", values: { team: champion.name } });
      router.refresh();
    });
  }

  if (selectedTemplate === "council_two_division" && qualificationApproved && (!templateSelectionOpen || summaryView)) {
    const groupsById = new Map(groupNames.map((group) => [group.id, group.name]));
    return (
      <section className="cw-sheet" id="cup-knockout">
        <div hidden={summaryView}>
          <h2>{tr("cc.knockout")} · Council Cup</h2>
          <details className="cc-fold" open={councilState?.approvalStatus !== "approved" || anchor === "cup-division-approval" || undefined}>
            <summary>{tr("cw.setupDivision")}</summary>
            <button className="cw-save" onClick={openTemplateSelection} type="button">{tr("เปลี่ยนรูปแบบการแข่งขัน")}</button>
          <CouncilDivisionApproval canReopenDivisions={councilResetInspection?.canReopenDivisions === true} error={error} extras={councilExtras} onApprove={approveCouncilDivisions} onExtrasChange={setCouncilExtras} onReopen={reopenCouncilDivisions} onResetRuntime={resetCouncilKnockout} onSaveDraft={saveCouncilDraft} pending={isPending} resetInspection={councilResetInspection} state={councilState} />
          </details>
          {councilState?.approvalStatus === "approved" && <>
            <CupSwitch label={tr("cw.division")} field="division" selected={division}
              options={[{value:"division_1",text:"Division 1"},{value:"division_2",text:"Division 2"}]}/>
            {(["division_1","division_2"] as const).map(key=>
              <RetainedPanel key={key} active={key === division}>
                <CouncilPartitionBracket competitionId={competitionId} groupsById={groupsById} partitionKey={key} teamsById={teamsById}/>
              </RetainedPanel>)}
          </>}
        </div>
        {summaryView && (councilState?.approvalStatus === "approved"
          ? <CouncilChampions competitionId={competitionId} competitionStatus={competitionStatus} teamsById={teamsById}/>
          : <p>{error ? tr(error) : tr("รอผล")}</p>)}
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-7xl scroll-mt-28 px-4 pb-10 sm:px-6 lg:px-10" id="cup-knockout">
      <article className="min-w-0 rounded-lg border border-slate-200 bg-white p-5 shadow-xl shadow-slate-900/10">
        <div hidden={summaryView}>
        <div className="mb-4 h-0.5 w-12 rounded-full bg-[#d8ad45]" />
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-2xl font-black text-[#061426]">{tr("จัดการแข่งขันรอบน็อกเอาต์")}</h2>
            <p className="mt-1 text-sm font-semibold text-slate-600">
              {tr("Knockout Competition Management")}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {selectedTemplate === "ksw_standard" ? <button className="min-h-10 rounded-md border border-[#d8ad45] bg-white px-3 py-2 text-sm font-black text-[#8a6418]" onClick={openTemplateSelection} type="button">{tr("เปลี่ยนรูปแบบการแข่งขัน")}</button> : null}
            </div>
          </div>
          <span className="inline-flex w-fit shrink-0 rounded-full bg-[#fff7e6] px-3 py-2 text-sm font-black text-[#8a6418]">
            {statusLabel}
          </span>
        </div>

        {!qualificationApproved ? (
          <p className="mt-4 rounded-md border border-[#8a6418]/25 bg-[#fff7e6] px-3 py-2 text-sm font-bold text-[#8a6418]">
            {tr("รอตรวจสอบและยืนยันทีมผ่านเข้ารอบก่อนตั้งค่ารอบน็อกเอาต์")}
          </p>
        ) : !configReady ? (
          <p className="mt-4 rounded-md border border-[#8a6418]/25 bg-[#fff7e6] px-3 py-2 text-sm font-bold text-[#8a6418]">
            {tr("ยังไม่ได้ตั้งค่ารอบน็อกเอาต์")}
          </p>
        ) : null}

        {summary ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Stat label={tr("ทีมเข้ารอบ")} value={summary.entrantCount} />
            <Stat label={tr("จำนวนรอบ")} value={summary.roundCount} />
            <Stat label={tr("ความจุสาย")} value={bracketCapacity ?? "—"} />
          </div>
        ) : (
          <p className="mt-5 rounded-md border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-600">
            {tr("ยังไม่ได้สร้างโครงสร้างการแข่งขัน")}
          </p>
        )}

        {currentWorkflow?.warning ? (
          <p className="mt-4 rounded-md border border-[#8a6418]/25 bg-[#fff7e6] px-3 py-2 text-sm font-bold text-[#8a6418]">{tr(currentWorkflow.warning)}</p>
        ) : null}

        {configReady && (!summary || templateSelectionOpen) ? (
          <>
            <section className="mt-5 min-w-0 rounded-md border border-slate-200 bg-white p-4">
              <div>
                <h3 className="font-black text-[#061426]">{tr("เลือกรูปแบบการแข่งขันรอบน็อกเอาต์")}</h3>
                <p className="mt-1 text-sm font-semibold text-slate-600">{tr("เลือกรูปแบบก่อนตรวจสอบตัวอย่างและยืนยันการจัดสาย")}</p>
              </div>
              <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
                {listKnockoutTemplates().map((template) => {
                  const selected = selectedTemplate === template.key;
                  const validation = templateValidation.get(template.key);
                  const selectable = template.enabled;
                  const className = `min-w-0 rounded-md border p-4 text-left ${selectable ? "transition hover:border-[#d8ad45] disabled:cursor-wait disabled:opacity-60" : "border-dashed opacity-75"} ${selected ? "border-[#d8ad45] bg-[#fffdf7] ring-1 ring-[#d8ad45]/30" : "border-slate-200 bg-white"}`;
                  const statusLabel = selected ? "เลือกแล้ว" : template.statusLabel;
                  const content = <><div className="flex flex-wrap items-start justify-between gap-2"><span className="text-base font-black text-[#061426]">{tr(template.name)}</span><span className={`rounded-full border px-2 py-1 text-[11px] font-black ${selectable ? "border-[#d8ad45]/40 bg-white text-[#8a6418]" : "border-slate-200 bg-white text-slate-600"}`}>{tr(statusLabel)}</span></div><p className="mt-2 text-sm font-semibold text-slate-600">{tr(template.description)}</p>{!validation?.valid ? <p className="mt-2 text-xs font-bold leading-5 text-slate-500">{tr("เลือกได้ทันที · สร้างสายเมื่อ")} {validation?.errors[0] && tr(validation.errors[0])}</p> : null}<div className="mt-3 flex flex-wrap gap-1.5">{template.featureBullets.map((feature) => <span className="rounded-full border border-slate-200 bg-white px-2 py-1 text-xs font-black text-slate-600" key={feature}>{tr(feature)}</span>)}</div><TemplateMiniDiagram diagram={template.diagram} /></>;
                  return selectable ? <button aria-pressed={selected} className={className} disabled={isPending || selected} key={template.key} onClick={() => requestTemplateChange(template.key)} type="button">{content}</button> : <article className={className} data-disabled="true" key={template.key}>{content}</article>;
                })}
              </div>
              {confirmationTemplate ? <div aria-modal="true" aria-labelledby="template-change-title" className="fixed inset-0 z-50 flex items-end bg-slate-950/45 p-3 sm:items-center sm:justify-center" onKeyDown={(event) => {
                if (event.key !== "Tab") return;
                const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not([disabled])"));
                const first = buttons[0];
                const last = buttons.at(-1);
                if (!first || !last) return;
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault();
                  last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault();
                  first.focus();
                }
              }} role="dialog">
                <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-5 shadow-xl" role="document">
                  <div className="flex items-start gap-3">
                    <ArrowLeftRight aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[#8a6418]" />
                    <div className="min-w-0"><h4 className="text-lg font-black text-[#061426]" id="template-change-title">{tr("ยืนยันการเปลี่ยนรูปแบบการแข่งขัน")}</h4><p className="mt-2 text-sm font-semibold leading-6 text-slate-700">{tr("คุณต้องการเปลี่ยนรูปแบบการแข่งขันเป็น “")}{confirmationTemplate.name}{tr("” ใช่หรือไม่")}</p></div>
                  </div>
                  {templateSwitchGuard.reasonCode === "allowed_confirmed_draft" ? <div className="mt-4 flex gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-3 text-sm font-semibold leading-6 text-amber-950"><TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-800" />{tr("การเปลี่ยนรูปแบบจะล้างโครงสร้างและการจัดสายรอบน็อกเอาต์ที่ยืนยันไว้ แต่จะไม่ลบทีมผ่านเข้ารอบหรือผลการแข่งขันรอบแบ่งกลุ่ม")}</div> : null}
                  <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-black text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#061426] disabled:cursor-not-allowed disabled:opacity-60" disabled={isPending} onClick={() => setTemplateConfirmationKey(null)} type="button"><X aria-hidden="true" className="size-4 shrink-0" />{tr("ยกเลิก")}</button><button className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d8ad45] disabled:cursor-not-allowed disabled:opacity-60" disabled={isPending} onClick={() => chooseTemplate(confirmationTemplate.key)} ref={templateConfirmationButtonRef} type="button"><Check aria-hidden="true" className="size-4 shrink-0" />{isPending ? tr("กำลังเปลี่ยนรูปแบบ...") : tr("ยืนยันการเปลี่ยนรูปแบบ")}</button></div>
                </div>
              </div> : null}
            </section>
            {selectedTemplate === "council_two_division" && qualificationApproved ? <><CouncilDivisionApproval canReopenDivisions={councilResetInspection?.canReopenDivisions === true} error={error} extras={councilExtras} onApprove={approveCouncilDivisions} onExtrasChange={setCouncilExtras} onReopen={reopenCouncilDivisions} onResetRuntime={resetCouncilKnockout} onSaveDraft={saveCouncilDraft} pending={isPending} resetInspection={councilResetInspection} state={councilState} />{councilPreflight && !councilPreflight.ok ? <section className="mt-5 min-w-0 rounded-md border border-[#8a6418]/25 bg-[#fff7e6] p-4"><p className="font-black text-[#8a6418]">{tr(councilPreflight.message)}</p>{councilPreflight.missingRequirements.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-semibold text-slate-700">{councilPreflight.missingRequirements.map((requirement) => <li key={requirement}>{divisionCopy(tr, requirement)}</li>)}</ul> : null}</section> : null}</> : selectedTemplate === "council_two_division" ? <section className="mt-5 min-w-0 rounded-md border border-[#d8ad45]/40 bg-[#fffdf7] p-4"><h3 className="font-black text-[#061426]">{tr("เลือกคัพสภา – สองดิวิชั่นแล้ว")}</h3><p className="mt-1 text-sm font-semibold text-slate-600">{tr("ยังสร้างโครงสร้างการแข่งขันไม่ได้จนกว่าข้อมูลด้านล่างจะพร้อม")}</p>{councilPreflight ? councilPreflight.ok ? <p className="mt-3 text-sm font-bold text-emerald-800">{tr(councilPreflight.message)}</p> : <div className="mt-3 rounded-md border border-[#8a6418]/25 bg-white px-3 py-3 text-sm font-semibold text-slate-700"><p className="font-black text-[#8a6418]">{tr(councilPreflight.message)}</p>{councilPreflight.missingRequirements.length ? <ul className="mt-2 list-disc space-y-1 pl-5">{councilPreflight.missingRequirements.map((requirement) => <li key={requirement}>{divisionCopy(tr, requirement)}</li>)}</ul> : null}</div> : <p className="mt-3 text-sm font-semibold text-slate-600">{tr("กำลังตรวจสอบความพร้อมของข้อมูล")}</p>}</section> : selectedTemplate === "ksw_standard" && selectedTemplateDefinition && defaultPairing ? <section className="mt-5 min-w-0 rounded-md border border-[#d8ad45]/40 bg-[#fffdf7] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="font-black text-[#061426]">{tr("ตัวอย่างการจัดสาย:")} {tr(selectedTemplateDefinition.name)}</h3><p className="mt-1 text-sm font-semibold text-slate-600">{tr(selectedTemplateDefinition.description)}</p></div>
              <div className="flex flex-wrap gap-2"><button className="min-h-10 rounded-md border border-[#d8ad45] bg-white px-3 py-2 text-sm font-black text-[#8a6418]" onClick={() => setDraftSources(defaultPairing.sources)} type="button">{tr("ใช้การจัดสายอัตโนมัติ")}</button><button className="min-h-10 rounded-md border border-[#d8ad45] bg-white px-3 py-2 text-sm font-black text-[#8a6418]" onClick={() => setEditingPairing((current) => !current)} type="button">{editingPairing ? tr("ดูตัวอย่างคู่") : tr("แก้ไขคู่ก่อนยืนยัน")}</button></div>
            </div>
            <TemplateMiniDiagram diagram={selectedTemplateDefinition.diagram} />
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {previewMatches.map((match, index) => (
                <div className="min-w-0 rounded-md border border-slate-200 bg-white p-3" key={`${match.roundIndex}-${match.matchOrder}`}>
                  <p className="text-xs font-black text-[#8a6418]">{tr("คู่ที่")} {index + 1}</p>
                  {editingPairing ? <div className="mt-2 grid gap-2">{([match.homeSource, match.awaySource] as CompetitionTreeSource[]).map((source, side) => source.type === "bye" ? <p className="rounded border border-slate-200 bg-slate-50 px-2 py-2 text-sm font-bold" key={`${side}-bye`}>{tr("Bye")}</p> : <select aria-label={tr("{side} คู่ที่ {order}", { side: tr(side === 0 ? "ทีมเหย้า" : "ทีมเยือน"), order: index + 1 })} className="min-h-10 min-w-0 rounded border border-slate-200 px-2 text-sm font-bold" key={side} onChange={(event) => selectSource(sourceKey(source), event.target.value)} value={sourceKey(source)}>{draftSources.map((candidate) => <option key={sourceKey(candidate)} value={sourceKey(candidate)}>{selectedTemplateDefinition.sourceLabel(candidate)}{candidate.teamName ? ` - ${candidate.teamName}` : ""}</option>)}</select>)}<span className="-order-1 text-center text-xs font-black text-slate-500">{tr("พบ")}</span></div> : <><p className="mt-2 break-words text-sm font-black text-[#061426]">{selectedTemplateDefinition.sourceLabel(match.homeSource)}{match.homeSource.teamId ? ` - ${teamsById.get(match.homeSource.teamId)?.name ?? tr("รอผล")}` : ""} {tr("พบ")} {match.awaySource.type === "bye" ? tr("Bye") : `${selectedTemplateDefinition.sourceLabel(match.awaySource)}${match.awaySource.teamId ? ` - ${teamsById.get(match.awaySource.teamId)?.name ?? "รอผล"}` : ""}`}</p><p className="mt-1 text-xs font-semibold text-slate-600">{tr(selectedTemplateDefinition.pairExplanation(match.homeSource, match.awaySource))}</p></>}
                </div>
              ))}
            </div>
            </section> : null}
          </>
        ) : null}

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {selectedTemplate === "ksw_standard" && canGenerateTree(status) ? (
            <button
              className="min-h-11 rounded-md bg-[#061426] px-5 py-3 text-sm font-black text-[#f4d58a] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!configReady || !qualificationApproved || isPending}
              onClick={generateTree}
              type="button"
            >
              {isPending ? tr("กำลังสร้าง...") : summary ? tr("ตรวจสอบโครงสร้างการแข่งขัน") : tr("ยืนยันการจัดสาย")}
            </button>
          ) : null}
          {selectedTemplate === "ksw_standard" && canReviewTree(status) && currentWorkflow?.hasValidTree ? (
            <button
              className="min-h-11 rounded-md border border-[#d8ad45] bg-[#fff7e6] px-5 py-3 text-sm font-black text-[#8a6418] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!qualificationApproved || isPending}
              onClick={reviewTree}
              type="button"
            >
              {tr("ยืนยันโครงสร้างการแข่งขัน")}
            </button>
          ) : null}
          {selectedTemplate === "ksw_standard" && status === "reviewed" ? (
            <button
              className="min-h-11 rounded-md border border-slate-300 bg-white px-5 py-3 text-sm font-black text-[#061426] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!qualificationApproved || isPending}
              onClick={reopenTree}
              type="button"
            >
              {tr("กลับไปแก้ไขโครงสร้าง")}
            </button>
          ) : null}
        </div>

        {fixtureResult?.errors.length ? <p className="mt-4 rounded-md border border-[#9b1c1f]/25 bg-[#9b1c1f]/10 px-3 py-2 text-sm font-bold text-[#9b1c1f]">{fixtureResult.errors.map((message) => fixtureErrorText(tr, message)).join(" ")}</p> : null}

        {error ? <p className="mt-4 rounded-md border border-[#9b1c1f]/25 bg-[#9b1c1f]/10 px-3 py-2 text-sm font-bold text-[#9b1c1f]">{tr(error)}</p> : null}
        {message ? <p className="mt-4 rounded-md border border-emerald-700/20 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">{noticeText(tr, message)}</p> : null}

        </div>
        {summaryView && error && <p role="alert">{tr(error)}</p>}
        <div hidden={summaryView}>
        {knockoutRounds.length ? (
          <div className="mt-6 grid gap-5">
            <RoundView rounds={knockoutRounds} current={currentRoundIndex} field="round">
            {knockoutRounds.map((round, index) => {
              const current = round.roundIndex === currentRoundIndex;
              const previousRound = knockoutRounds[index - 1];
              if (round.complete || (current && round.allMatchesReady)) {
                return <KnockoutRoundMatches correctionContext={{ matches: visibleKnockoutMatches, nodes: effectiveNodes }} current={current} key={`${round.roundIndex}-${round.complete ? "complete" : "active"}`} matches={round.matches} onCorrect={correctMatch} onSave={saveMatch} roundComplete={round.complete} roundLabel={round.label} teamsById={teamsById} />;
              }
              return (
                <section className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4" key={round.roundIndex}>
                  <h3 className="text-xl font-black text-[#061426]">{knockoutRoundText(round.label, tr)}</h3>
                  <PairSources nodes={round.nodes} all={effectiveNodes} teams={teamsById} groups={new Map(groupNames.map(g=>[g.id,g.name]))}/>
                  {current ? <><p className="mt-2 text-sm font-bold text-slate-600">{tr("ทีมในรอบนี้พร้อมแล้ว กรุณาสร้างโปรแกรมการแข่งขัน")}</p><button className="mt-3 min-h-11 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] disabled:cursor-not-allowed disabled:opacity-60" disabled={isPending} onClick={() => createFixtures(round.roundIndex, round.label)} type="button">{isPending ? tr("กำลังสร้าง...") : tr("สร้างโปรแกรม: {round}", { round: knockoutRoundText(round.label, tr) })}</button></> : <><p className="mt-2 text-sm font-bold text-slate-600">{tr("รอผลการแข่งขัน: {round}", { round: previousRound ? knockoutRoundText(previousRound.label, tr) : tr("รอบก่อนหน้า") })}</p><p className="mt-1 text-xs font-semibold text-slate-500">{tr("จำนวนคู่ที่รอผู้ชนะจากรอบก่อน: {count}", { count: round.nodes.length })}</p></>}
                </section>
              );
            })}
            </RoundView>
          </div>
        ) : summary ? (
          <p className="mt-5 rounded-md border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-600">{tr("เมื่อทีมผ่านเข้ารอบพร้อม ระบบจะแสดงคู่แข่งขันในส่วนนี้")}</p>
        ) : null}
        </div>
        <section hidden={!summaryView} className="mt-6 scroll-mt-28 rounded-lg border border-[#d8ad45]/35 bg-[#fff7e6] p-4" id="cup-champion">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-[#8a6418]">{tr("Champion")}</p>
          <p className="mt-1 text-xl font-black text-[#061426]">{champion?.name ?? tr("รอผลการแข่งขันรอบชิงชนะเลิศ")}</p>
          {runner && <p>{tr("cw.place2")} · {runner.name}</p>}
          {champion && !isCompetitionCompleted ? <div className="mt-3 flex flex-wrap items-center gap-3"><span className="rounded-full border border-[#d8ad45]/40 bg-white px-3 py-1.5 text-sm font-black text-[#8a6418]">{tr("พร้อมปิดการแข่งขัน")}</span><button className="min-h-11 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] disabled:opacity-60" disabled={isPending} onClick={completeCompetition} type="button">{tr("ตรวจสอบและปิดการแข่งขัน")}</button></div> : null}
          {isCompetitionCompleted ? <span className="mt-3 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-black text-emerald-800">{tr("การแข่งขันเสร็จสิ้น")}</span> : null}
        </section>
      </article>
    </section>
  );
}
