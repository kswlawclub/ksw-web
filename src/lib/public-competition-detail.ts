import "server-only";

import {
  loadCompetitionDetailData, loadCompetitionSponsors, text, type PublicCompetitionDetailData, type Row,
} from "@/lib/competition-data";
import { loadPublicCompetitionParticipants } from "@/lib/competition-participants";
import { generalCupSlug } from "@/lib/cup-group-standings";
import { loadPublicCompetitionGroupData, type PublicCompetitionGroupData } from "@/lib/public-competition-group-loader";
import { publishedCup, readCupGraph, readOrganizerSummary } from "@/lib/public-cup-v2-loader";
import { getSupabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export type PublishedDetail = PublicCompetitionDetailData & {
  currentOrganizer?: NonNullable<Awaited<ReturnType<typeof readOrganizerSummary>>>;
  publicCupGroupData?: PublicCompetitionGroupData;
};

// Call only with the published row selected by the public client, never a URL parameter.
async function leagueRules(competition: Row) {
  const id = text(competition, ["id"]);
  if (!id || competition.is_published !== true || competition.competition_type !== "league") return null;
  const admin = getSupabaseAdmin();
  if (!admin) throw new Error("League configuration unavailable");
  const { data, error } = await admin.from("competition_league_configs")
    .select("competition_id, template_key, win_points, draw_points, loss_points, champion_team_id, champion_at")
    .eq("competition_id", id).maybeSingle();
  if (error || (data && data.competition_id !== id)) throw error ?? new Error("Invalid league configuration");
  return data as Row | null;
}

export async function loadPublishedDetail(competition: Row): Promise<PublishedDetail | null> {
  const id = text(competition, ["id"]);
  if (!id || competition.is_published !== true) return null;
  try {
    if (competition.competition_type !== "cup") {
      return await loadCompetitionDetailData(competition, leagueRules(competition));
    }

    const sponsors = loadCompetitionSponsors();
    const readLegacy = async () => {
      const [detail, groups] = await Promise.all([
        loadCompetitionDetailData(competition, Promise.resolve(null), sponsors),
        loadPublicCompetitionGroupData(competition),
      ]);
      return groups.status === "ready" ? { ...detail, publicCupGroupData: groups } : null;
    };
    // A scheduling hint only. Keep legacy/Council reads concurrent with template detection.
    // Never select a template, a result or a qualification rule by the route.
    const early = competition.slug === generalCupSlug ? null : readLegacy().catch(() => null);
    const cup = await publishedCup(competition);
    if (cup === undefined) return null;
    if (!cup?.scheduled) {
      const [detail, publicCupV2] = await Promise.all([early ?? readLegacy(), cup && readCupGraph(cup)]);
      return detail && (!cup || publicCupV2) ? { ...detail, publicCupV2 } : null;
    }

    const status = text(competition, ["season_status"]).toLowerCase();
    const base = { competition, matches: [], scheduledMatches: [], snapshots: [], standings: [] };
    if (status === "completed") {
      const db = getSupabase();
      if (!db) return null;
      // Completed stories still use linked knockout results and participant display order.
      const [graph, teams] = await Promise.all([
        readCupGraph(cup), loadPublicCompetitionParticipants(db, id, true),
      ]);
      if (!graph?.organizer?.completed) return null;
      return { ...base, teams, publicCupV2: graph, sponsors: await sponsors };
    }

    if (!["upcoming", "active", "in_progress"].includes(status)) return null;
    const currentOrganizer = await readOrganizerSummary(cup);
    if (!currentOrganizer || currentOrganizer.state.completed) return null;
    return { ...base, teams: [], currentOrganizer, sponsors: await sponsors };
  } catch (error) {
    console.error("Public competition detail unavailable", { code: (error as { code?: string })?.code });
    return null;
  }
}
