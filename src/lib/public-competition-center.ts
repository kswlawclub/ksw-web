import { knockoutRoundText } from "@/i18n/knockout-round";
import type { translator } from "@/i18n/locale";
import type { PublicCupV2Team } from "./public-cup-v2-types";
import { officialStandings, played, type CupState } from "./standard-cup-operations";
import { displayGroups } from "./cup-display-order";
import { groupCode } from "./standard-cup-schedule";

export type CenterTeam = {
  id: string;
  group: string;
  name: string;
  short: string;
  logo: string;
  ksw: boolean;
};

// Only active registrations in this exact organizer draw can supply a club identity.
export function organizerRoster(state: CupState, badges: PublicCupV2Team[]): CenterTeam[] {
  const metadata = new Map(badges.map(t => [t.id, t]));
  return state.teams.map(t => {
    const badge = metadata.get(t.team_id);
    return {
      id: t.team_id, group: t.group_id, name: t.name,
      short: badge?.shortName ?? "", logo: badge?.logoUrl ?? "", ksw: badge?.isKsw === true,
    };
  });
}

// Send public display fields only, never the RPC object, snapshot or revision.
export function projectCenter(
  state: CupState,
  badges: PublicCupV2Team[],
  tr: ReturnType<typeof translator>,
  standings = officialStandings(state),
  now = Date.now(),
) {
  const teams = organizerRoster(state, badges);
  const groups = displayGroups(state.groups).map(g => {
    const standing = standings.find(s => s.group_id === g.id);
    const rows = (standing?.rows ?? []).map(r => ({
      id: r.team_id, rank: r.decision ? null : r.position, decision: r.decision, played: r.played, won: r.won, drawn: r.drawn, lost: r.lost,
      gd: r.goal_difference, points: r.points, approved: r.qualifies, tied: r.tie_unresolved,
    }));
    const count = standing?.finished_matches ?? 0;
    const status = !count ? tr("ยังไม่เริ่ม") : rows.some(r => r.approved) ? tr("ยืนยันผู้เข้ารอบแล้ว")
      : standing?.is_complete && rows.some(r => r.tied) ? tr("รอตัดสินอันดับ")
      : tr("อันดับชั่วคราว");
    return { id: g.id, name: g.name, rows, status, count, total: standing?.total_required_matches ?? 0 };
  });
  const source = (key: string) => {
    if (key.startsWith("@")) {
      const group = state.groups.find((_, i) => groupCode(i) === key[1]);
      return tr("อันดับ {rank} กลุ่ม {group}", { rank: key.slice(2), group: group?.name ?? key[1] });
    }
    return tr(key.startsWith("L") ? "ผู้แพ้คู่ {ref}" : "ผู้ชนะคู่ {ref}", { ref: key.slice(1) });
  };
  // Organizer timing is validated as a Bangkok wall time with an explicit +07:00 offset.
  const slots = state.slots.map(s => {
    const m = s.match;
    const result = m && played(s) ? {
      scores: [m.home_score, m.away_score],
      penalties: s.kind !== "group" && m.home_score === m.away_score &&
        m.penalty_home_score != null && m.penalty_away_score != null
        ? [m.penalty_home_score, m.penalty_away_score] : null,
      winner: m.winner_team_id,
    } : null;
    const group = groups.find(g => g.id === s.groupId);
    return {
      ref: s.ref, day: s.start.slice(0, 10), start: Date.parse(s.start),
      time: s.start.slice(11, 16), end: s.end.slice(11, 16), venue: s.venue,
      stage: group ? tr("กลุ่ม {group}", { group: group.name })
        : s.kind === "bronze" ? tr("ชิงอันดับ 3") : knockoutRoundText(s.node!.roundLabel, tr),
      group: s.groupId, kind: s.kind, round: s.node?.roundIndex,
      // The organizer tree walks W references from the title root, not kickoff order.
      order: s.node?.matchOrder ?? 0,
      sources: s.kind === "group" ? [] : [source(s.home), source(s.away)],
      ids: m ? [m.home_team_id, m.away_team_id] : [], result,
    };
  }).sort((a, b) => a.start - b.start || a.ref - b.ref);
  const today = new Date(now + 7 * 3600000).toISOString().slice(0, 10);
  const day = slots.find(s => s.day === today || (s.day > today && !s.result))?.day ?? slots.at(-1)?.day;
  return { id: state.id, teams, groups, slots, day, now };
}

export type CenterData = ReturnType<typeof projectCenter>;
export type CenterSlot = CenterData["slots"][number];
export type CenterGroup = CenterData["groups"][number];
