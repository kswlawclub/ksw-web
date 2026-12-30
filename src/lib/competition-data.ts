import { getSupabase, getSupabaseConfig } from "@/lib/supabase";
import { loadPublicCompetitionParticipants } from "@/lib/competition-participants";
import { normalizeCompetitionType, supportsLeagueStandings } from "@/lib/competition-format";
import { calculateStandardLeagueStandings } from "@/lib/league-template/standings";
import type { PublicCupV2Data } from "@/lib/public-cup-v2-types";

export type Row = Record<string, unknown>;

export type PublicCompetitionDetailData = {
  competition: Row;
  matches: Row[];
  publicCupV2?: PublicCupV2Data | null;
  scheduledMatches: Row[];
  snapshots: Row[];
  sponsors: Row[];
  standardLeague?: { championAt: string | null; championTeamId: string | null; totalGoals: number } | null;
  standings: Row[];
  teams: Row[];
};

export const competitionColumns =
  "id, name, season, slug, short_description, description, cover_image_url, edition_number, start_date, end_date, location, location_maps_url, display_order, competition_type, season_status, is_active, is_featured, is_published, created_at";
export const standingsColumns =
  "team_id, league_id, team_name, short_name, logo_url, is_ksw, played, won, drawn, lost, goals_for, goals_against, goal_difference, points";
export const matchColumns =
  "id, league_id, group_id, competition_stage, fixture_source, knockout_partition_key, matchweek, scheduled_matchweek, league_fixture_version, league_fixture_key, match_date, home_team_id, away_team_id, home_score, away_score, penalty_home_score, penalty_away_score, venue, status, match_type";
export const snapshotColumns =
  "snapshot_id, league_id, team_id, position, played, won, drawn, lost, goals_for, goals_against, goal_difference, points, matchday, created_at";
export const sponsorColumns = "id, name, logo_url, website_url, tier, sort_order, is_active";
const teamColumns = "id, name, short_name, logo_url, is_ksw";

export const legacySeasonSlug = "thai-lawyers-league-season-6";

export function text(row: Row | undefined, keys: string[], fallback = "") {
  if (!row) return fallback;

  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value;
    if (typeof value === "number") return String(value);
  }

  return fallback;
}

export function number(row: Row | undefined, keys: string[]) {
  if (!row) return 0;

  for (const key of keys) {
    const value = row[key];
    if (typeof value === "number") return value;
    if (typeof value === "string" && value.trim() && !Number.isNaN(Number(value))) {
      return Number(value);
    }
  }

  return 0;
}

export function matchTime(match: Row) {
  const value = text(match, ["match_date", "date", "kickoff_at"], "");
  const time = value ? new Date(value).getTime() : Number.NaN;
  return Number.isNaN(time) ? 0 : time;
}

export function sortStandings(rows: Row[]) {
  return [...rows].sort((a, b) => {
    const pointsDiff = number(b, ["points", "pts"]) - number(a, ["points", "pts"]);
    if (pointsDiff) return pointsDiff;

    const goalDiff = number(b, ["goal_difference", "gd"]) - number(a, ["goal_difference", "gd"]);
    if (goalDiff) return goalDiff;

    const goalsForDiff = number(b, ["goals_for", "gf"]) - number(a, ["goals_for", "gf"]);
    if (goalsForDiff) return goalsForDiff;

    return text(a, ["team_name", "name", "team"]).localeCompare(text(b, ["team_name", "name", "team"]));
  });
}

function teamById(teams: Row[]) {
  return new Map(
    teams.map((team) => [
      text(team, ["id"], ""),
      {
        isKsw: team.is_ksw === true,
        name: text(team, ["name", "short_name"], "Team unavailable"),
        shortName: text(team, ["short_name"], ""),
        logoUrl: text(team, ["logo_url"], ""),
      },
    ]),
  );
}

export function withMatchTeams(matches: Row[], teams: Row[]): Row[] {
  const teamsById = teamById(teams);

  return matches.map((match) => {
    const homeTeam = teamsById.get(text(match, ["home_team_id"], ""));
    const awayTeam = teamsById.get(text(match, ["away_team_id"], ""));
    const homeScore = match.home_score;
    const awayScore = match.away_score;
    const hasScore = typeof homeScore === "number" && typeof awayScore === "number";

    return {
      ...match,
      away_team_logo_url: awayTeam?.logoUrl ?? "",
      away_team_is_ksw: awayTeam?.isKsw === true,
      away_team_name: awayTeam?.name ?? "Away team unavailable",
      away_team_short_name: awayTeam?.shortName ?? "",
      home_team_logo_url: homeTeam?.logoUrl ?? "",
      home_team_is_ksw: homeTeam?.isKsw === true,
      home_team_name: homeTeam?.name ?? "Home team unavailable",
      home_team_short_name: homeTeam?.shortName ?? "",
      score: hasScore ? `${homeScore} - ${awayScore}` : "VS",
    };
  });
}

function matchTeamIds(matches: Row[]) {
  return Array.from(
    new Set(
      matches
        .flatMap((match) => [text(match, ["home_team_id"], ""), text(match, ["away_team_id"], "")])
        .filter(Boolean),
    ),
  );
}

async function runSupabaseQuery<T>(source: string, query: PromiseLike<{ data: T[] | null; error: unknown }>, required = false) {
  try {
    const result = await query;
    if (required && result.error) throw result.error;
    if (result.error) console.error("Supabase competition query failed", source, result.error);
    return result.data ?? [];
  } catch (error) {
    console.error("Supabase competition query failed", source, error, getSupabaseConfig().diagnostics);
    if (required) throw error;
    return [];
  }
}

async function loadMatchTeamLookup(
  supabase: NonNullable<ReturnType<typeof getSupabase>>,
  matches: Row[],
  participants: Row[],
) {
  const known = new Set(participants.map((team) => team.id));
  const teamIds = matchTeamIds(matches).filter((id) => !known.has(id));

  if (teamIds.length === 0) {
    return participants;
  }

  const missing = await runSupabaseQuery(
    "competition_match_team_lookup",
    supabase.from("teams").select(teamColumns).in("id", teamIds),
  );
  return [...participants, ...missing];
}

export async function loadCompetitionBySlug(slug: string, publishedOnly = true) {
  const supabase = getSupabase();
  if (!supabase) return undefined;

  let query = supabase.from("leagues").select(competitionColumns).eq("slug", slug);
  if (publishedOnly) {
    query = query.eq("is_published", true);
  }

  const rows = await runSupabaseQuery("competition_by_slug", query.order("created_at", { ascending: false }).limit(1));
  return rows[0];
}

export async function loadLegacySeasonCompetition() {
  const supabase = getSupabase();
  if (!supabase) return undefined;

  const bySlug = await loadCompetitionBySlug(legacySeasonSlug);
  if (bySlug) return bySlug;

  const byName = await runSupabaseQuery(
    "legacy_competition_by_name",
    supabase
      .from("leagues")
      .select(competitionColumns)
      .eq("name", "Thai Lawyers League Season 6")
      .eq("competition_type", "league")
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .limit(1),
  );
  if (byName[0]) return byName[0];

  const bySeason = await runSupabaseQuery(
    "legacy_competition_by_season",
    supabase
      .from("leagues")
      .select(competitionColumns)
      .eq("season", "Season 6")
      .eq("competition_type", "league")
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .limit(1),
  );

  return bySeason[0];
}

export async function loadCompetitionSponsors() {
  const supabase = getSupabase();
  if (!supabase) return [];
  return runSupabaseQuery(
    "competition_sponsors",
    supabase.from("sponsors").select(sponsorColumns).order("sort_order", { ascending: true, nullsFirst: false }),
  );
}

export async function loadCompetitionDetailData(
  competition: Row,
  leagueConfig: Promise<Row | null> = Promise.resolve(null),
  sponsorRead = loadCompetitionSponsors(),
): Promise<PublicCompetitionDetailData> {
  const supabase = getSupabase();
  const leagueId = text(competition, ["id"]);
  if (!supabase || !leagueId) throw new Error("Competition unavailable");
  const loadStandings = supportsLeagueStandings(normalizeCompetitionType(competition.competition_type));
  const readTable = () => runSupabaseQuery(
    "competition_standings",
    supabase.from("league_standings_view").select(standingsColumns).eq("league_id", leagueId),
    true,
  );
  // Overlap the legacy season's public view with the config check. Config always decides scoring.
  const standingsRead = !loadStandings ? [] : competition.slug === legacySeasonSlug
    ? readTable()
    : leagueConfig.then(config => config?.template_key === "standard_league" ? [] : readTable());
  const [standardConfig, standings, finishedMatches, scheduledMatches, snapshots, teams, sponsors] = await Promise.all([
    leagueConfig,
    standingsRead,
    runSupabaseQuery(
      "competition_finished_matches",
      supabase
        .from("matches")
        .select(matchColumns)
        .eq("league_id", leagueId)
        .in("status", ["finished", "completed"])
        .order("match_date", { ascending: false }),
      true,
    ),
    runSupabaseQuery(
      "competition_scheduled_matches",
      supabase
        .from("matches")
        .select(matchColumns)
        .eq("league_id", leagueId)
        .eq("status", "scheduled")
        .order("match_date", { ascending: true }),
      true,
    ),
    loadStandings
      ? runSupabaseQuery(
          "competition_snapshots",
          supabase
            .from("league_standings_snapshots")
            .select(snapshotColumns)
            .eq("league_id", leagueId)
            .order("created_at", { ascending: false })
            .limit(100),
        )
      : Promise.resolve([] as Row[]),
    loadPublicCompetitionParticipants(supabase, leagueId, true),
    sponsorRead,
  ]);
  const isStandardLeague = standardConfig?.template_key === "standard_league";
  const matchTeamLookup = await loadMatchTeamLookup(supabase, [...finishedMatches, ...scheduledMatches], teams);
  const standardMatches = [...finishedMatches, ...scheduledMatches].map((match) => ({
    ...match,
    effective_matchweek: typeof match.scheduled_matchweek === "number" ? match.scheduled_matchweek : match.matchweek,
  }));
  const standardStandings = isStandardLeague ? calculateStandardLeagueStandings({
    config: { drawPoints: number(standardConfig, ["draw_points"]), lossPoints: number(standardConfig, ["loss_points"]), winPoints: number(standardConfig, ["win_points"]) || 3 },
    matches: standardMatches.map((match) => ({ awayScore: typeof match.away_score === "number" ? match.away_score : null, awayTeamId: text(match, ["away_team_id"], ""), fixtureKey: text(match, ["league_fixture_key"], "") || null, homeScore: typeof match.home_score === "number" ? match.home_score : null, homeTeamId: text(match, ["home_team_id"], ""), status: text(match, ["status"], "") })),
    teams: teams.map((team) => ({ id: text(team, ["id"], ""), name: text(team, ["name"], "") })),
  }).rows.map((row, index) => ({ drawn: row.draws, goal_difference: row.goalDifference, goals_against: row.goalsAgainst, goals_for: row.goalsFor, lost: row.losses, played: row.played, points: row.points, position: index + 1, team_id: row.teamId, team_name: row.teamName, won: row.wins })) : standings;

  return {
    competition,
    matches: withMatchTeams(standardMatches.filter((match) => ["finished", "completed"].includes(text(match, ["status"], ""))), matchTeamLookup),
    scheduledMatches: withMatchTeams(standardMatches.filter((match) => match.status === "scheduled"), matchTeamLookup),
    snapshots,
    sponsors,
    standings: standardStandings,
    standardLeague: isStandardLeague ? { championAt: text(standardConfig, ["champion_at"], "") || null, championTeamId: text(standardConfig, ["champion_team_id"], "") || null, totalGoals: standardMatches.reduce((sum, match) => sum + number(match, ["home_score"]) + number(match, ["away_score"]), 0) } : null,
    teams,
  };
}

export async function loadPublishedCompetitions() {
  const supabase = getSupabase();
  if (!supabase) return [];

  return runSupabaseQuery(
    "published_competitions",
    supabase
      .from("leagues")
      .select(competitionColumns)
      .eq("is_published", true)
      .order("created_at", { ascending: false }),
  );
}
