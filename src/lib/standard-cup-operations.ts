import { calculateCupQualification, type CupQualificationEntry } from "@/lib/cup-qualification";
import { deriveKnockoutRoundState } from "@/lib/knockout-round-engine";
import {
  check, drawMap, groupCode, prepareSchedule, timing, validateTiming,
  type Draw, type ScheduleEdit, type Slot,
} from "@/lib/standard-cup-schedule";

export type Result = {
  id: string;
  home_team_id: string;
  away_team_id: string;
  home_score: number | null;
  away_score: number | null;
  status: string;
  penalty_home_score: number | null;
  penalty_away_score: number | null;
  winner_team_id: string | null;
};
export type Fixture = Slot & { match: Result | null };
export type CupState = Draw & {
  competitionSlug?: string;
  revision: number;
  slots: Fixture[];
  snapshot: CupQualificationEntry[];
  completed: boolean;
};
export type Change = {
  type: "score" | "approve" | "complete";
  score?: { ref: number; home: number; away: number; ph?: number; pa?: number };
  choices?: Record<string, string>;
  reason?: string;
  confirm?: boolean;
};
export const played = (s: Fixture) =>
  !!s.match &&
  ["finished", "completed"].includes(s.match.status) &&
  s.match.home_score != null &&
  s.match.away_score != null;

export function qualification(state: CupState) {
  const matches = state.slots.flatMap((s) =>
    s.groupId && s.match
      ? [
          {
            ...s.match,
            group_id: s.groupId,
            competition_stage: "group",
            status: played(s) ? "finished" : s.match.status,
          },
        ]
      : [],
  );
  const q = calculateCupQualification({
    competitionSlug: state.competitionSlug,
    groups: state.groups,
    teams: state.teams,
    matches,
    settings: { extraRankEnabled: false, extraRank: null, extraQualifierCount: 0 },
  });
  const ready = q.standings.length > 0 && q.standings.every((g) => q.groupComplete.get(g.group_id));
  const ties = q.standings.flatMap((g) =>
    g.rows
      .filter((row) => row.position <= g.qualifiers_count && row.tie_unresolved)
      .map((row) => ({
        decision: row.decision,
        key: g.group_id + ":" + row.position,
        label: g.group_name + " / " + row.position,
        options: g.rows
          .filter((t) => t.tie_group === row.tie_group)
          .map((t) => ({ id: t.team_id, name: t.team_name })),
      })),
  );
  return { ready, ties, entries: q.confirmed, preview: q.preview, standings: q.standings };
}

function scoreMatch(slot: Fixture, score: NonNullable<Change["score"]>): Result {
  check(slot.match, "คู่แข่งขันยังไม่พร้อม");
  const { home, away, ph, pa } = score;
  const valid = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 999;
  check(valid(home) && valid(away), "กรอกคะแนนจำนวนเต็ม 0–999");
  const shootout = slot.kind !== "group" && home === away;
  if (shootout) check(valid(ph) && valid(pa) && ph !== pa, "ต้องมีผลจุดโทษที่ไม่เสมอ");
  else check(ph == null && pa == null, "คู่นี้ไม่ใช้จุดโทษ");
  const homeWon = shootout ? ph! > pa! : home > away;
  return {
    ...slot.match,
    status: "finished",
    home_score: home,
    away_score: away,
    penalty_home_score: shootout ? ph! : null,
    penalty_away_score: shootout ? pa! : null,
    winner_team_id: slot.kind === "group" ? null : homeWon ? slot.match.home_team_id : slot.match.away_team_id,
  };
}

export function cupProgress(slots: Fixture[]) {
  const final = slots.find((s) => s.kind === "final");
  const bronze = slots.find((s) => s.kind === "bronze");
  const finished = slots.filter(played).length;
  const champion = final && played(final) ? final.match?.winner_team_id : null;
  const third = bronze && played(bronze) ? bronze.match?.winner_team_id : null;
  return {
    total: slots.length,
    finished,
    champion,
    third,
    canComplete: Boolean(champion && (!bronze || third) && finished === slots.length),
  };
}

// A correction and any necessary reapproval are one transaction. Never clear a result.
export function proposeChange(state: CupState, change: Change) {
  const { slots, snapshot } = state;
  check(slots.length && ["approve", "score", "complete"].includes(change.type), "ตรวจรายการ");
  if (change.type === "complete") {
    check(!state.completed && cupProgress(slots).canComplete, "ยังมีคู่ที่แข่งไม่ครบ");
    return {
      complete: true,
      bindings: [],
      affected: [],
      ties: [],
      blocked: [],
      needsApproval: false,
      correction: false,
    };
  }
  const target = change.type === "score" ? slots.find((s) => s.ref === change.score?.ref) : undefined;
  check(change.type !== "score" || (target?.match && change.score), "ไม่พบคู่แข่งขัน");
  const correction = !!target && played(target);
  check(!state.completed || correction, "รายการจบแล้ว");
  const result = target ? scoreMatch(target, change.score!) : null;
  if (correction && target?.match && result) {
    const before = target.match;
    check(
      before.home_score !== result.home_score ||
        before.away_score !== result.away_score ||
        before.penalty_home_score !== result.penalty_home_score ||
        before.penalty_away_score !== result.penalty_away_score,
      "ผลการแข่งขันไม่เปลี่ยนแปลง",
    );
  }
  const next = slots.map((s) => (s === target ? { ...s, match: result } : s));
  const needsApproval = change.type === "approve" || (target?.kind === "group" && snapshot.length > 0);
  const q = needsApproval ? qualification({ ...state, slots: next }) : null;
  if (q) check(q.ready, "ผลกลุ่มยังไม่ครบ");
  const ties = q?.ties ?? [];
  const undecided = ties.filter((t) => !t.options.some((o) => o.id === change.choices?.[t.key]));
  const approved = q
    ? q.preview.map((e) => {
        const key = e.groupId + ":" + e.rank;
        const tie = ties.find((t) => t.key === key);
        if (!tie) return e;
        const team = tie.options.find((t) => t.id === change.choices?.[key]);
        return { ...e, temporary: !team, teamId: team?.id ?? "", teamName: team?.name ?? "" };
      })
    : snapshot;
  const missing = undecided.length > 0;
  const duplicate = !missing && new Set(approved.map((e) => e.teamId)).size !== approved.length;
  const bindings: { ref: number; home: string; away: string }[] = [];
  const affected = new Set<number>();
  const blocked: number[] = [];

  const nodes = next.flatMap((s) => (s.node ? [{ ...s.node, linkedMatchId: s.match?.id }] : []));
  const results = next.flatMap((s) =>
    s.match ? [{ id: s.match.id, status: s.match.status, winnerTeamId: s.match.winner_team_id }] : [],
  );
  const runtime = deriveKnockoutRoundState({
    nodes,
    matches: results,
    qualificationSnapshot: approved.map((e) => ({
      type: e.type,
      groupId: e.groupId,
      rank: e.rank,
      teamId: e.teamId,
    })),
  });
  const byRef = new Map(next.map((s) => [s.ref, s]));
  function side(key: string) {
    if (key.startsWith("@")) {
      const groupId = state.groups.find((_, i) => groupCode(i) === key[1])?.id;
      return approved.find((e) => e.groupId === groupId && e.rank === Number(key.slice(2)))?.teamId;
    }

    const source = byRef.get(Number(key.slice(1)));
    if (!source?.match || !played(source)) return;
    const m = source.match;
    if (key.startsWith("W")) return m.winner_team_id;
    return m.winner_team_id === m.home_team_id ? m.away_team_id : m.home_team_id;
  }
  for (const s of next) {
    if (s.kind === "group" || duplicate || missing) continue;
    if (!s.match && s.node && runtime.currentRound?.roundIndex !== s.node.roundIndex) continue;
    const home = side(s.home),
      away = side(s.away);
    if (!home || !away || (s.match?.home_team_id === home && s.match.away_team_id === away)) continue;
    check(home !== away, "คู่แข่งขันซ้ำ");
    if (s.match) affected.add(s.ref);
    if (played(s)) blocked.push(s.ref);
    bindings.push({ ref: s.ref, home, away });
  }
  // Preview both winner and loser descendants, even if they are still pending.
  let size = -1;
  while (affected.size !== size) {
    size = affected.size;
    for (const s of next)
      if ([s.home, s.away].some((k) => /^[WL]/.test(k) && affected.has(Number(k.slice(1))))) affected.add(s.ref);
  }
  return {
    complete: false,
    correction,
    needsApproval,
    ties,
    missing,
    duplicate,
    approved: q ? approved : undefined,
    result,
    bindings,
    blocked,
    affected: [...affected],
  };
}

export type Amendment = { type: "reschedule"; edits: ScheduleEdit[]; reason: string; confirm: boolean };

export function canReschedule({ match }: Fixture) {
  return !match || (match.status === "scheduled" && match.home_score == null && match.away_score == null &&
    match.penalty_home_score == null && match.penalty_away_score == null && match.winner_team_id == null);
}

export function confirmedChange(state: CupState, change: Change | Amendment) {
  const reason = typeof change.reason === "string" ? change.reason.trim() : "";
  if (change.type === "reschedule") {
    const { edits } = change;
    check(!state.completed && state.revision && change.confirm === true, "ตรวจรายการ");
    check(reason.length >= 3 && reason.length <= 500, "ระบุเหตุผลการเลื่อนนัด");
    check(Array.isArray(edits) && edits.length && edits.length <= state.slots.length, "ตรวจตารางแข่งขัน");
    const byRef = new Map(state.slots.map((slot) => [slot.ref, slot]));
    const seen = new Set<number>();
    const amendments = edits.map((edit) => {
      const slot = byRef.get(edit?.ref);
      check(slot && canReschedule(slot), "เลื่อนได้เฉพาะคู่ที่ยังไม่แข่ง");
      check(!seen.has(slot.ref), "เลขคู่ซ้ำ");
      seen.add(slot.ref);
      const after = timing(edit, "ตรวจวัน เวลา และสนาม คู่ " + slot.ref);
      check(slot.start !== after.start || slot.end !== after.end || slot.venue !== after.venue,
        "กำหนดการไม่เปลี่ยนแปลง คู่ " + slot.ref);
      byRef.set(slot.ref, { ...slot, ...after });
      return { ref: slot.ref, ...after };
    });
    // Validate the final timetable, not intermediate states during a coordinated swap.
    validateTiming([...byRef.values()]);
    return { amendments, reason };
  }
  const p = proposeChange(state, change);
  check(!p.duplicate, "ผู้ผ่านเข้ารอบซ้ำ");
  check(!p.missing, "ต้องมีคำตัดสินอันดับที่เสมอ");
  check(!p.blocked.length, "เปลี่ยนทีมไม่ได้ มีผลการแข่งขันแล้ว: " + p.blocked.join(", "));
  if (p.correction || p.ties.length || (p.needsApproval && state.snapshot.length))
    check(reason.length >= 3 && reason.length <= 500, "ระบุเหตุผลหรือคำตัดสินผู้จัด");
  if (p.correction || p.needsApproval || p.complete)
    check(change.confirm === true, "ตรวจและยืนยันผลกระทบก่อนบันทึก");
  return {
    complete: p.complete,
    score: p.result ?? undefined,
    bindings: p.bindings,
    approved: p.approved,
    reason,
    affected: p.affected,
  };
}

export function prepareOpening(
  state: CupState,
  raw: string,
  bronze: boolean,
  order: string[],
  idFactory: () => string,
) {
  check(!state.revision && !state.completed && !state.slots.length && !state.snapshot.length, "มีโปรแกรมอยู่แล้ว");
  const teams = drawMap(state);
  check(
    Array.isArray(order) && order.length === teams.length && new Set(order).size === teams.length,
    "ตรวจลำดับจับสลาก",
  );
  const arranged = order.map((id, i) => {
    const team = teams.find((t) => t.team_id === id && t.group_id === teams[i].group_id);
    check(team, "ทีมไม่ตรงกลุ่ม");
    return team;
  });
  const draw = { ...state, teams: arranged };
  const slots = prepareSchedule(draw, raw, bronze, idFactory);
  const byCode = new Map(drawMap(draw).map((t) => [t.code, t.team_id]));
  const bindings = slots
    .filter((s) => s.kind === "group")
    .map((s) => ({ ref: s.ref, home: byCode.get(s.home)!, away: byCode.get(s.away)! }));
  return { slots, bindings };
}

export function openingPayload(
  state: CupState,
  raw: string,
  bronze: boolean,
  order: string[],
  factory: () => string,
) {
  const { id, teams, groups, revision, completed } = state;
  return {
    ...prepareOpening(state, raw, bronze, order, factory),
    draw: { id, teams, groups, revision, completed },
  };
}

export function officialStandings(state: CupState, q = qualification(state)) {
  return q.standings.map((g) => {
    const seeds = state.snapshot.filter((e) => e.groupId === g.group_id).sort((a, b) => a.rank - b.rank);
    if (!seeds.length) return { ...g, rows: g.rows.map((r) => ({ ...r, qualifies: false })) };
    const rank = new Map(seeds.map((e) => [e.teamId, e.rank]));
    const rows = [...g.rows]
      .sort((a, b) => (rank.get(a.team_id) ?? Infinity) - (rank.get(b.team_id) ?? Infinity))
      .map((r, i) => {
        const approved = rank.has(r.team_id);
        // After the organizer fills the seeds, a sole remaining team has a known place.
        const pending = r.tie_unresolved && !approved && (!r.decision ||
          g.rows.filter(other => other.tie_group === r.tie_group && !rank.has(other.team_id)).length > 1);
        return {
          ...r, position: i + 1, qualifies: approved, tie_unresolved: pending,
          decision: pending ? r.decision : undefined,
        };
      });
    return { ...g, rows };
  });
}

export function organizerSummary(state: CupState) {
  const progress = cupProgress(state.slots);
  const name = (id?: string | null) => state.teams.find((t) => t.team_id === id)?.name ?? null;
  const final = state.slots.find((s) => s.kind === "final")?.match;
  const podium = state.completed && progress.canComplete && final;
  return {
    matchCount: progress.total,
    completedMatchCount: progress.finished,
    champion: podium ? name(progress.champion) : null,
    runnerUp: podium
      ? name(final.home_team_id === progress.champion ? final.away_team_id : final.home_team_id)
      : null,
    thirdPlace: podium ? name(progress.third) : null,
  };
}
