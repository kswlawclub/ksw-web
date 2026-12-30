import { calculateCupGroupStandings, generalCupSlug, type CupGroupRow, type CupGroupStandingRow } from "@/lib/cup-group-standings";

export type CupQualificationSettings = {
  extraQualifierCount: number;
  extraRank: number | null;
  extraRankEnabled: boolean;
};

export type CupQualificationEntry = {
  bestOrder: number | null;
  groupId: string;
  label: string;
  rank: number;
  teamId: string;
  teamName: string;
  temporary: boolean;
  type: "best_ranked" | "group_rank";
};

function text(row: CupGroupRow, key: string) {
  return typeof row[key] === "string" ? row[key] as string : "";
}

function compareCrossGroup(a: CupGroupStandingRow, b: CupGroupStandingRow, uneven: boolean) {
  const aPlayed = Math.max(a.played, 1);
  const bPlayed = Math.max(b.played, 1);
  const values = uneven
    ? [b.points / bPlayed - a.points / aPlayed, b.goal_difference / bPlayed - a.goal_difference / aPlayed, b.goals_for / bPlayed - a.goals_for / aPlayed, b.won / bPlayed - a.won / aPlayed]
    : [b.points - a.points, b.goal_difference - a.goal_difference, b.goals_for - a.goals_for, b.won - a.won];
  const difference = values.find((value) => value !== 0);
  if (difference !== undefined) return difference;
  return a.team_name.localeCompare(b.team_name) || a.team_id.localeCompare(b.team_id);
}

export function calculateCupQualification({
  competitionSlug,
  groups,
  matches,
  settings,
  teams,
}: {
  competitionSlug?: string;
  groups: CupGroupRow[];
  matches: CupGroupRow[];
  settings: CupQualificationSettings;
  teams: CupGroupRow[];
}) {
  const general = competitionSlug === generalCupSlug;
  const standings = calculateCupGroupStandings({ competitionSlug, groups, matches, teams });
  const completion = new Map(standings.map((standing) => {
    if (general) return [standing.group_id, standing.is_complete];
    const fixtures = matches.filter((match) => text(match, "competition_stage") === "group" && text(match, "group_id") === standing.group_id);
    const complete = fixtures.length === standing.total_required_matches && fixtures.every((match) => text(match, "status") === "finished" && typeof match.home_score === "number" && typeof match.away_score === "number");
    return [standing.group_id, complete];
  }));
  const seeds = standings.flatMap(group => completion.get(group.group_id)
    ? group.rows.slice(0, group.qualifiers_count).map(row => ({
        bestOrder: null, groupId: group.group_id, label: group.group_name + row.position, rank: row.position,
        // Keep the seed available for a guarded decision without nominating a team.
        teamId: row.decision ? "" : row.team_id, teamName: row.decision ? "" : row.team_name,
        temporary: !!row.decision, type: "group_rank" as const,
      }))
    : []);
  const extraCandidates = !general && settings.extraRankEnabled && settings.extraRank
    ? standings.flatMap((standing) => standing.rows.filter((row) => row.position === settings.extraRank).map((row) => ({ groupId: standing.group_id, row })))
    : [];
  const allExtraGroupsComplete = extraCandidates.length > 0 && extraCandidates.every((candidate) => completion.get(candidate.groupId));
  const uneven = new Set(standings.map((standing) => standing.team_count)).size > 1;
  const bestRanked = extraCandidates.sort((a, b) => compareCrossGroup(a.row, b.row, uneven)).slice(0, settings.extraQualifierCount).map((candidate, index) => ({ bestOrder: index + 1, groupId: candidate.groupId, label: `อันดับ ${settings.extraRank} ดีที่สุด #${index + 1}`, rank: settings.extraRank!, teamId: candidate.row.team_id, teamName: candidate.row.team_name, temporary: !allExtraGroupsComplete, type: "best_ranked" as const }));
  return {
    confirmed: [...seeds.filter(seed => !seed.temporary), ...(allExtraGroupsComplete ? bestRanked : [])],
    groupComplete: completion,
    preview: [...seeds, ...bestRanked],
    standings,
    unevenGroups: uneven,
  };
}
