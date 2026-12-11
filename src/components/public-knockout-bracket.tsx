import { use } from "react";
import { getCopy } from "@/i18n/public-server";
import { TeamLogo } from "@/components/team-logo";
import { CalendarDays, ChevronDown, GitBranch, MapPin, Trophy } from "lucide-react";
import {
  groupPublicCupV2Rounds,
  isPublicCupKswMatch,
  publicCupV2ScoreLabel,
  publicCupV2SourcePresentation,
  publicCupV2SourceLabel,
} from "@/lib/public-cup-v2-bracket";
import type { PublicCupV2Data, PublicCupV2Node, PublicCupV2Team } from "@/lib/public-cup-v2-types";
import { derivePublicCouncilTopologyRounds } from "@/lib/public-council-cup-presentation";

type BracketTheme = "division_1" | "division_2" | "main";

const themes: Record<BracketTheme, { accent: string; badge: string; champion: string; eyebrow: string }> = {
  division_1: {
    accent: "border-[#d8ad45]/30",
    badge: "bg-[#fff4dc] text-[#8a6418]",
    champion: "bg-[#f7f9fc]",
    eyebrow: "text-[#8a6418]",
  },
  division_2: {
    accent: "border-emerald-800/25",
    badge: "bg-emerald-50 text-emerald-800",
    champion: "bg-[#f4faf6]",
    eyebrow: "text-emerald-800",
  },
  main: {
    accent: "border-[#d8ad45]/30",
    badge: "bg-[#fff4dc] text-[#8a6418]",
    champion: "bg-[#fff9ea]",
    eyebrow: "text-[#8a6418]",
  },
};

function teamInitials(team: PublicCupV2Team | null, fallback: string) {
  const name = team?.shortName || team?.name || fallback;
  return name.split(/\s+/).map((part) => part[0]).join("").slice(0, 3).toUpperCase();
}

function formatDateTime(value: string | null, locale: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    hour: "2-digit",
    hour12: false,
    minute: "2-digit",
    month: "short",
    timeZone: "Asia/Bangkok",
    year: "numeric",
  }).format(date);
}

function MatchTeamRow({ align, fallbackName, team, winner }: { align: "left" | "right"; fallbackName?: string; team: PublicCupV2Team | null; winner: boolean }) {
  const tr = use(getCopy());
  const name = team?.name || fallbackName || tr("รอผู้ชนะจากคู่ก่อนหน้า");
  return (
    <div className={`flex min-w-0 items-center gap-2 ${align === "right" ? "justify-end text-right" : ""}`}>
      {align === "right" ? <p className={`min-w-0 max-w-full break-words whitespace-normal [overflow-wrap:anywhere] text-sm leading-5 ${winner ? "font-black text-emerald-700" : "font-bold text-[#061426]"}`}>{name}</p> : null}
      <TeamLogo className="!size-7 shrink-0" initials={teamInitials(team, "?")} logoUrl={team?.logoUrl ?? ""} teamName={name} />
      {align === "left" ? <p className={`min-w-0 max-w-full break-words whitespace-normal [overflow-wrap:anywhere] text-sm leading-5 ${winner ? "font-black text-emerald-700" : "font-bold text-[#061426]"}`}>{name}</p> : null}
    </div>
  );
}

function PublicKnockoutMatchCard({ chronicle = false, compact, liveCenter = false, node, placeholder = false, sourceLabels }: { chronicle?: boolean; compact: boolean; liveCenter?: boolean; node: PublicCupV2Node; placeholder?: boolean; sourceLabels?: { away: string; home: string } }) {
  const tr = use(getCopy());
  const match = node.linkedMatch;
  const home = match?.homeTeam ?? node.homeSource.team;
  const away = match?.awayTeam ?? node.awaySource.team;
  const finished = match ? ["finished", "completed"].includes(match.status) : false;
  const homeWinner = match?.winner?.id === home?.id;
  const awayWinner = match?.winner?.id === away?.id;
  const waitingForTeam = !match && (!node.homeSource.team || !node.awaySource.team);
  const isKswMatch = isPublicCupKswMatch(node);
  const isLive = match?.status === "active";

  return (
    <article className={`min-w-0 border ${placeholder ? `rounded-lg border-dashed border-slate-300 bg-slate-50 shadow-none ${compact ? "p-2.5" : "p-3"}` : chronicle ? "rounded-md px-3 py-3 shadow-none" : `rounded-lg shadow-sm ${compact ? "p-2.5" : "p-3"}`} ${placeholder ? "" : liveCenter && finished ? "border-emerald-200 bg-emerald-50/40" : liveCenter && isLive ? "border-[#d8ad45]/70 bg-[#fffaf0] shadow-[#d8ad45]/15" : isKswMatch ? "border-[#d8ad45]/80 bg-[#fffaf0] shadow-[#d8ad45]/15" : "border-slate-200 bg-white"}`}>
      {isKswMatch ? <span className={`mb-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.12em] text-[#8a6418] ${chronicle ? "bg-[#fff7df]" : "bg-[#fff0c8]"}`}>{tr("KSW Match")}</span> : null}
      {liveCenter && match ? <div className="mb-2 flex justify-end"><span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.12em] ${finished ? "bg-emerald-100 text-emerald-800" : isLive ? "bg-[#fff0c8] text-[#8a6418]" : "bg-slate-100 text-slate-600"}`}>{finished ? tr("FT") : isLive ? tr("LIVE") : tr("Scheduled")}</span></div> : null}
      <div className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center ${chronicle ? "gap-3" : "gap-2"}`}>
        <MatchTeamRow align="left" fallbackName={sourceLabels?.home} team={home} winner={homeWinner} />
        <span className="whitespace-nowrap rounded-md bg-[#061426] px-2.5 py-1 text-xs font-black text-white">
          {publicCupV2ScoreLabel(node, tr("จุดโทษ"))}
        </span>
        <MatchTeamRow align="right" fallbackName={sourceLabels?.away} team={away} winner={awayWinner} />
      </div>
      {waitingForTeam || placeholder ? <p className="mt-1.5 text-xs font-bold text-slate-500">{sourceLabels?.home ?? publicCupV2SourceLabel(node.homeSource, tr)} · {sourceLabels?.away ?? publicCupV2SourceLabel(node.awaySource, tr)}</p> : null}
      {match ? (
        <div className={`flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500 ${chronicle ? "mt-2 border-t border-slate-100 pt-2" : "mt-1.5"}`}>
          <span className="flex min-w-0 items-center gap-1.5">{chronicle ? <CalendarDays aria-hidden="true" className="size-3.5 shrink-0" /> : null}{formatDateTime(match.matchDate, tr.locale) || tr("รอกำหนดวันและเวลา")}{match.venue ? <><span aria-hidden="true">·</span>{chronicle ? <MapPin aria-hidden="true" className="size-3.5 shrink-0" /> : null}{match.venue}</> : null}</span>
          <span className={finished ? "font-black text-emerald-700" : "font-black text-[#8a6418]"}>{finished ? tr("จบการแข่งขัน") : tr("รอแข่งขัน")}</span>
        </div>
      ) : placeholder ? <div className="mt-2 flex justify-end"><span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-black text-slate-600">{node.homeSource.team && node.awaySource.team ? tr("รอประกาศโปรแกรม") : tr("รอผลการแข่งขัน")}</span></div> : null}
      {match?.winner ? <p className="mt-1.5 flex items-center gap-1.5 text-xs font-black text-emerald-700">{chronicle || liveCenter ? <Trophy aria-hidden="true" className="size-3.5 shrink-0" /> : null}{tr("ผู้ชนะ:")} {match.winner.name}</p> : null}
    </article>
  );
}

function partitionStatusLabel(status: string) {
  if (status === "completed") return "แข่งขันครบแล้ว";
  if (status === "active" || status === "fixtures_created") return "กำลังแข่งขัน";
  if (status === "reviewed") return "ยืนยันสายแล้ว";
  return "รอจัดสาย";
}

function localizedRoundLabel(label: string, localized: boolean) {
  if (!localized) return label;
  const normalized = label.toLowerCase();
  if (normalized.includes("quarter")) return "รอบก่อนรองชนะเลิศ";
  if (normalized.includes("semi")) return "รอบรองชนะเลิศ";
  if (normalized.includes("final")) return "รอบชิงชนะเลิศ";
  if (normalized.includes("group")) return "รอบแบ่งกลุ่ม";
  if (normalized.includes("round")) return "รอบน็อกเอาต์ก่อนหน้า";
  return label;
}

function isFinishedMatch(match: PublicCupV2Node["linkedMatch"]) {
  return Boolean(match && ["finished", "completed"].includes(match.status));
}

export function PublicKnockoutBracket({
  championLabel = "Champion",
  compact = false,
  data,
  eyebrow = "KSW Standard",
  localized = false,
  openAllRounds = false,
  partitionKey = "main",
  roundOrder = "ascending",
  sectionId = "knockout-bracket",
  seasonCompleted,
  theme = "main",
  title = "สายการแข่งขันรอบน็อกเอาต์",
}: {
  championLabel?: string;
  compact?: boolean;
  data: PublicCupV2Data;
  eyebrow?: string;
  localized?: boolean;
  openAllRounds?: boolean;
  partitionKey?: string;
  roundOrder?: "ascending" | "descending";
  sectionId?: string;
  seasonCompleted: boolean;
  theme?: BracketTheme;
  title?: string;
}) {
  const tr = use(getCopy());
  const resolvedRounds = groupPublicCupV2Rounds(data.nodes, partitionKey);
  const resolvedByIndex = new Map(resolvedRounds.map((round) => [round.roundIndex, round]));
  const topologyRounds = Array.from(new Map(data.nodes.filter((node) => node.partitionKey === partitionKey).map((node) => [node.roundIndex, [] as PublicCupV2Node[]])).entries())
    .map(([roundIndex]) => {
      const nodes = data.nodes.filter((node) => node.partitionKey === partitionKey && node.roundIndex === roundIndex).sort((left, right) => left.matchOrder - right.matchOrder);
      const resolved = resolvedByIndex.get(roundIndex);
      const finishedCount = nodes.filter((node) => isFinishedMatch(node.linkedMatch)).length;
      return { completed: nodes.length > 0 && finishedCount === nodes.length, current: resolved?.current ?? false, finishedCount, nodes, roundIndex, roundLabel: nodes[0]?.roundLabel ?? `Round ${roundIndex + 1}` };
    })
    .sort((left, right) => left.roundIndex - right.roundIndex);
  const rounds = seasonCompleted ? resolvedRounds : topologyRounds;
  if (!rounds.length) return null;
  const partition = data.partitions.find((entry) => entry.key === partitionKey);
  const champion = partition?.champion ?? null;
  const palette = themes[theme];
  const displayedRounds = roundOrder === "descending" ? [...rounds].reverse() : rounds;

  return (
    <section className={`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-10 ${compact ? "pb-8" : "pb-10"}`} id={sectionId}>
      <div className={`bg-white ${compact ? "rounded-xl border shadow-sm shadow-slate-900/10" : "border-y shadow-xl shadow-slate-900/10"} ${palette.accent}`}>
        <div className={`flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 sm:px-6 ${compact ? "py-3" : "py-5"}`}>
          <div>
            <p className={`text-xs font-black uppercase tracking-[0.18em] ${palette.eyebrow}`}>{eyebrow}</p>
            <h2 className="mt-1 text-2xl font-black text-[#061426]">{title}</h2>
          </div>
          <span className={`rounded-full px-3 py-1.5 text-xs font-black ${seasonCompleted ? "bg-emerald-50 text-emerald-700" : palette.badge}`}>{seasonCompleted ? tr("จบการแข่งขัน") : tr(partitionStatusLabel(partition?.status ?? "draft"))}</span>
        </div>
        {champion ? (
          <div className={`border-b border-slate-200 px-4 sm:px-6 ${palette.champion} ${compact ? "py-3" : "py-4"}`}>
            <p className={`text-xs font-black ${palette.eyebrow}`}>{championLabel}</p>
            <div className="mt-2 flex min-w-0 items-center gap-3">
              <TeamLogo className="!size-10" initials={teamInitials(champion, "?")} logoUrl={champion.logoUrl ?? ""} teamName={champion.name} />
              <p className="min-w-0 text-wrap text-xl font-black text-[#061426]">{champion.name}</p>
            </div>
          </div>
        ) : null}
        <div className={`grid bg-slate-100/80 ${compact ? "gap-2 p-2.5 sm:p-3" : "gap-4 p-4 sm:p-6"}`}>
          {displayedRounds.map((round) => (
            <details className="overflow-hidden rounded-lg border border-slate-200 bg-white" key={round.roundIndex} open={openAllRounds || round.current}>
              <summary className={`cursor-pointer list-none hover:bg-[#fffaf0] ${compact ? "px-3 py-2.5" : "px-4 py-3"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-black text-[#061426]">{tr(localizedRoundLabel(round.roundLabel, localized))}</h3>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-black ${round.completed ? "bg-emerald-50 text-emerald-700" : round.current ? "bg-[#fff4dc] text-[#8a6418]" : "bg-slate-100 text-slate-600"}`}>
                    {round.completed ? tr("จบแล้ว {done}/{total} คู่", { done: round.finishedCount, total: round.nodes.length }) : round.current ? tr("กำลังแข่งขัน") : tr("รอผลรอบก่อน")}
                  </span>
                </div>
              </summary>
              <div className={`grid gap-2 border-t border-slate-100 ${compact ? "p-2.5" : "p-3"}`}>
                {round.nodes.map((node) => <PublicKnockoutMatchCard compact={compact} key={node.id} node={node} />)}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function CouncilDivisionBracket({ data, localized, partitionKey, seasonCompleted, theme, title }: {
  data: PublicCupV2Data;
  localized: boolean;
  partitionKey: "division_1" | "division_2";
  seasonCompleted: boolean;
  theme: Extract<BracketTheme, "division_1" | "division_2">;
  title: string;
}) {
  const tr = use(getCopy());
  const resolvedRounds = groupPublicCupV2Rounds(data.nodes, partitionKey);
  const rounds = seasonCompleted ? resolvedRounds : derivePublicCouncilTopologyRounds(data, partitionKey);
  const partition = data.partitions.find((entry) => entry.key === partitionKey);
  const champion = partition?.champion ?? null;
  const palette = themes[theme];
  const waitingMessage = partition?.status === "reviewed"
    ? "ยังไม่มีโปรแกรมรอบน็อกเอาต์"
    : "รอจัดสายการแข่งขัน";

  return (
    <section className="min-w-0" id={partitionKey === "division_1" ? "knockout-division-1" : "knockout-division-2"}>
      <div className={`overflow-hidden rounded-xl border bg-white shadow-sm shadow-slate-900/10 ${palette.accent}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <div>
            <p className={`flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] ${palette.eyebrow}`}><GitBranch aria-hidden="true" className="size-4 shrink-0" />{tr("คัพสภาทนายความ")}</p>
            <h2 className="mt-1 text-2xl font-black text-[#061426]">{title}</h2>
          </div>
          <span className={`rounded-full px-3 py-1.5 text-xs font-black ${seasonCompleted ? "bg-emerald-50 text-emerald-700" : palette.badge}`}>{seasonCompleted ? tr("จบการแข่งขัน") : tr(partitionStatusLabel(partition?.status ?? "draft"))}</span>
        </div>
        {seasonCompleted && champion ? (
          <div className={`border-b border-slate-200 px-4 py-3 sm:px-5 ${palette.champion}`}>
            <p className={`text-xs font-black ${palette.eyebrow}`}>{tr("แชมป์")} {title}</p>
            <div className="mt-2 flex min-w-0 items-center gap-3">
              <TeamLogo className="!size-10" initials={teamInitials(champion, "?")} logoUrl={champion.logoUrl ?? ""} teamName={champion.name} />
              <p className="min-w-0 text-wrap text-xl font-black text-[#061426]">{champion.name}</p>
            </div>
          </div>
        ) : null}
        {rounds.length ? <div className="grid gap-2.5 bg-slate-100/80 p-2.5 sm:p-3">
          {rounds.map((round) => (
            <details className="group overflow-hidden rounded-md border border-slate-200 bg-white" key={round.roundIndex} open>
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-[#fffaf0]">
                <div className="flex min-w-0 items-center gap-2">
                  <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
                  <h3 className="min-w-0 text-base font-black text-[#061426]">{tr(localizedRoundLabel(round.roundLabel, localized))}</h3>
                </div>
                <span className="text-xs font-bold text-slate-500">{seasonCompleted || round.completed ? tr("จบแล้ว {done}/{total} คู่", { done: round.finishedCount, total: round.nodes.length }) : round.current ? tr("กำลังแข่งขัน") : tr("รอผลรอบก่อน")}</span>
              </summary>
              <div className="grid gap-2 border-t border-slate-100 bg-[#fffdf8] p-3">
                {round.nodes.map((node) => <PublicKnockoutMatchCard chronicle compact key={node.id} node={node} placeholder={!seasonCompleted && !node.linkedMatch} sourceLabels={{ away: publicCupV2SourcePresentation(node.awaySource, data.nodes, tr), home: publicCupV2SourcePresentation(node.homeSource, data.nodes, tr) }} />)}
              </div>
            </details>
          ))}
        </div> : <div className="bg-slate-50 px-4 py-5 text-sm font-semibold text-slate-600 sm:px-5">{tr(waitingMessage)}</div>}
      </div>
    </section>
  );
}

export function PublicCouncilCupBrackets({ compact = false, data, localized = false, seasonCompleted, showOverview = true }: { compact?: boolean; data: PublicCupV2Data; localized?: boolean; seasonCompleted: boolean; showOverview?: boolean }) {
  const tr = use(getCopy());
  const division1 = data.partitions.find((partition) => partition.key === "division_1");
  const division2 = data.partitions.find((partition) => partition.key === "division_2");
  const hasDivision1 = Boolean(division1) || data.nodes.some((node) => node.partitionKey === "division_1");
  const hasDivision2 = Boolean(division2) || data.nodes.some((node) => node.partitionKey === "division_2");
  if (!hasDivision1 && !hasDivision2) return null;
  const completedWithTwoChampions = seasonCompleted && Boolean(division1?.champion && division2?.champion);

  return (
    <>
      {showOverview ? <section className="mx-auto w-full max-w-7xl px-4 pb-4 sm:px-6 lg:px-10" id="knockout-bracket">
        <div className="border-y border-slate-200 bg-white px-4 py-5 shadow-xl shadow-slate-900/10 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">{tr("Council Cup")}</p>
              <h2 className="mt-1 text-2xl font-black text-[#061426]">{tr("สายการแข่งขันสองดิวิชั่น")}</h2>
            </div>
            {completedWithTwoChampions ? <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-black text-emerald-700">{tr("จบการแข่งขัน · 2 Champions")}</span> : null}
          </div>
        </div>
      </section> : null}
      <div className={`mx-auto grid w-full max-w-7xl gap-4 px-4 ${compact ? "pb-8" : "pb-10"} sm:px-6 xl:grid-cols-2 xl:gap-5 lg:px-10`}>
        {hasDivision1 ? <CouncilDivisionBracket data={data} localized={localized} partitionKey="division_1" seasonCompleted={seasonCompleted} theme="division_1" title={tr("Division 1")} /> : null}
        {hasDivision2 ? <CouncilDivisionBracket data={data} localized={localized} partitionKey="division_2" seasonCompleted={seasonCompleted} theme="division_2" title={tr("Division 2")} /> : null}
      </div>
    </>
  );
}
