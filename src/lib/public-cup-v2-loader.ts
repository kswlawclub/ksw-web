import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  detectPublicCupV2Template,
  mapPublicCupV2Data,
  publicCupTeam,
  type PublicCupV2Data,
} from "@/lib/public-cup-v2-types";

type Row = Record<string, unknown>;

function text(row: Row | undefined, key: string) {
  const value = row?.[key];
  return typeof value === "string" && value.trim() ? value : "";
}

function isPublished(competition: Row) {
  return competition.is_published === true;
}

function logReadFailure(source: string, competitionId: string, error: { code?: string; message?: string } | null) {
  if (!error) return;
  console.error("public cup v2 loader failed", { code: error.code, competitionId, message: error.message, source });
}

export const publicCupConfigColumns = "competition_id, entrant_count, bracket_capacity, status, template_key, qualification_status, organizer_revision";

// Only a successful read can identify a legacy Cup (null). Undefined means unavailable.
export async function publishedCup(competition: Row, knownConfig?: Row | null) {
  const competitionId = text(competition, "id");
  const competitionType = text(competition, "competition_type");
  if (!competitionId || competitionType !== "cup" || !isPublished(competition)) return undefined;

  const supabase = getSupabaseAdmin();
  if (!supabase) return undefined;

  const configResult = knownConfig !== undefined && (!knownConfig || knownConfig.competition_id === competitionId)
    ? { data: knownConfig, error: null }
    : await supabase
    .from("competition_knockout_configs")
    .select(publicCupConfigColumns)
    .eq("competition_id", competitionId)
    .maybeSingle();
  if (configResult.error || (configResult.data && configResult.data.competition_id !== competitionId)) {
    logReadFailure("competition_knockout_configs", competitionId, configResult.error);
    return undefined;
  }

  const templateKey = detectPublicCupV2Template({
    competitionType,
    isPublished: true,
    templateKey: text(configResult.data as Row | undefined, "template_key") || null,
  });
  if (templateKey === "legacy_cup") return null;

  const scheduled = templateKey === "ksw_standard" && Boolean(configResult.data?.organizer_revision);
  return { supabase, competitionId, competitionSlug: text(competition, "slug"), templateKey, scheduled, config: configResult.data as Row };
}

type PublishedCup = NonNullable<Awaited<ReturnType<typeof publishedCup>>>;

async function readOrganizer({ supabase, competitionId, competitionSlug, scheduled, config }: PublishedCup) {
  if (!scheduled) return null;
  const { data, error } = await supabase.rpc("standard_cup_state", { p_id: competitionId });
  const state = data as PublicCupV2Data["organizer"];
  if (error || state?.id !== competitionId || !state.revision || state.revision !== config.organizer_revision ||
      !Array.isArray(state.slots) || !state.slots.length || !Array.isArray(state.snapshot) ||
      !Array.isArray(state.groups) || !state.groups.length || !Array.isArray(state.teams) || !state.teams.length) {
    logReadFailure("organizer slots", competitionId, error);
    return null;
  }
  return { ...state, competitionSlug };
}

async function readCupTeams({ supabase, competitionId, scheduled }: PublishedCup, ids: string[]) {
  if (!ids.length) return [];
  const teams = supabase.from("teams");
  const { data, error } = scheduled
    ? await teams.select("id, name, short_name, logo_url, is_ksw").in("id", ids)
    : await teams.select("id, name, short_name, logo_url").in("id", ids);
  if (error) {
    logReadFailure("cup teams", competitionId, error);
    return null;
  }
  return (data ?? []) as Row[];
}

// Home needs the registered draw and its fixtures, not the bracket/partition graph.
export async function loadHomeOrganizer(competition: Row) {
  const cup = await publishedCup(competition);
  return cup?.scheduled ? readOrganizerSummary(cup) : null;
}

// Read badges in parallel with the current draw. Only the RPC determines membership and scores.
export async function readOrganizerSummary(cup: PublishedCup) {
  if (!cup.scheduled) return null;
  const [state, joined] = await Promise.all([
    readOrganizer(cup),
    cup.supabase.from("competition_teams")
      .select("team_id, teams(id, name, short_name, logo_url, is_ksw)")
      .eq("competition_id", cup.competitionId).eq("is_active", true),
  ]);
  if (!state) return null;
  if (state.completed) return { state, badges: [] };
  const byId = new Map<string, Row>();
  if (!joined.error) {
    for (const row of (joined.data ?? []) as unknown as Row[]) {
      const team = (Array.isArray(row.teams) ? row.teams[0] : row.teams) as Row | null;
      if (team && team.id === row.team_id) byId.set(text(team, "id"), team);
    }
  }
  const ids = state.teams.map(t => t.team_id);
  const missing = ids.filter(id => !byId.has(id));
  for (const team of await readCupTeams(cup, missing) ?? []) byId.set(text(team, "id"), team);
  return { state, badges: ids.flatMap(id => {
    const team = byId.get(id);
    return team ? [publicCupTeam(team)] : [];
  }) };
}

export async function loadPublicCupV2Data(competition: Row, knownConfig?: Row | null, archiveNames?: ReadonlyMap<string, string>): Promise<PublicCupV2Data | null> {
  const cup = await publishedCup(competition, knownConfig);
  return cup ? readCupGraph(cup, archiveNames) : null;
}

export async function readCupGraph(cup: PublishedCup, archiveNames?: ReadonlyMap<string, string>): Promise<PublicCupV2Data | null> {
  const { supabase, competitionId, templateKey, scheduled, config } = cup;
  const [nodesResult, partitionsResult, groupsResult, participantsResult, organizer] = await Promise.all([
    supabase
      .from("competition_bracket_nodes")
      .select("id, partition_key, round_index, round_label, match_order, bracket_position, linked_match_id, home_source_type, home_source_group_id, home_source_rank, home_source_team_id, home_source_node_id, home_source_best_order, away_source_type, away_source_group_id, away_source_rank, away_source_team_id, away_source_node_id, away_source_best_order")
      .eq("competition_id", competitionId)
      .order("partition_key")
      .order("round_index")
      .order("match_order"),
    supabase
      .from("competition_knockout_partitions")
      .select("partition_key, partition_label, entrant_count, bracket_capacity, champion_team_id, champion_at, status")
      .eq("competition_id", competitionId)
      .order("partition_key"),
    supabase
      .from("competition_groups")
      .select("id, name, label")
      .eq("competition_id", competitionId)
      .order("sort_order"),
    // The organizer RPC already returns the active registrations for this competition.
    scheduled ? null : supabase
      .from("competition_teams")
      .select("team_id")
      .eq("competition_id", competitionId)
      .eq("is_active", true),
    readOrganizer(cup),
  ]);
  if (scheduled && !organizer) return null;
  const firstError = nodesResult.error ?? partitionsResult.error ?? groupsResult.error ?? participantsResult?.error;
  if (firstError) {
    logReadFailure("competition engine v2 graph", competitionId, firstError);
    return null;
  }

  const nodes = (nodesResult.data ?? []) as Row[];
  const partitions = (partitionsResult.data ?? []) as Row[];
  const groups = (groupsResult.data ?? []) as Row[];
  const linkedMatchIds = nodes.map((node) => text(node, "linked_match_id")).filter(Boolean);
  const matchesResult = linkedMatchIds.length
    ? await supabase
        .from("matches")
        .select("id, home_team_id, away_team_id, home_score, away_score, penalty_home_score, penalty_away_score, winner_team_id, match_date, venue, status")
        .in("id", linkedMatchIds)
    : { data: [] as Row[], error: null };
  if (matchesResult.error) {
    logReadFailure("linked knockout matches", competitionId, matchesResult.error);
    return null;
  }

  const teamIds = new Set(organizer?.teams.map(t => t.team_id) ?? []);
  ((participantsResult?.data ?? []) as Row[]).forEach((participant) => teamIds.add(text(participant, "team_id")));
  nodes.forEach((node) => {
    teamIds.add(text(node, "home_source_team_id"));
    teamIds.add(text(node, "away_source_team_id"));
  });
  partitions.forEach((partition) => teamIds.add(text(partition, "champion_team_id")));
  ((matchesResult.data ?? []) as Row[]).forEach((match) => {
    teamIds.add(text(match, "home_team_id"));
    teamIds.add(text(match, "away_team_id"));
    teamIds.add(text(match, "winner_team_id"));
  });
  const resolvedTeamIds = Array.from(teamIds).filter(Boolean);
  // Chronicle only displays names. Keep the full lookup for historical opponents
  // outside its active roster, and for detail pages which also render badges.
  const teams = archiveNames && resolvedTeamIds.every(id => archiveNames.get(id))
    ? resolvedTeamIds.map(id => ({ id, name: archiveNames.get(id) }))
    : await readCupTeams(cup, resolvedTeamIds);
  if (!teams) return null;

  const projected = mapPublicCupV2Data({
    config,
    groups,
    linkedMatches: (matchesResult.data ?? []) as Row[],
    nodes,
    partitions,
    teams,
    templateKey,
  });
  return organizer ? { ...projected, organizer } : projected;
}
