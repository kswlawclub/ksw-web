import "server-only";

import { loadPublicCompetitionParticipants } from "./competition-participants";
import { loadPublishedCompetitions, matchTime, text, withMatchTeams } from "./competition-data";
import { isHomeFinishedFixture } from "./home-competition-contract";
import { selectHomeCompetition, type HomeRow } from "./home-competition-data";
import { loadHomeOrganizer } from "./public-cup-v2-loader";
import { organizerRoster } from "./public-competition-center";
import { getSupabase } from "./supabase";
import { announcementEligible, bangkokDay } from "./competition-announcement";

export function selectHomeEvents(rows: HomeRow[], now: number) {
  const eligible = rows.filter(c => c.is_published === true && text(c, ["slug"]) && text(c, ["id"]) &&
    ["active", "upcoming", "in_progress"].includes(text(c, ["season_status"])))
    .map(c => c.season_status === "in_progress" ? { ...c, season_status: "active" } : c)
    .sort((a,b) => String(a.id).localeCompare(String(b.id)));
  // The existing priority selector compares UTC calendar dates. Use the Bangkok day.
  const select = (events: HomeRow[]) => selectHomeCompetition(events, now + 7 * 3600000).primaryCompetition;
  return { spotlight: select(eligible), announcement: select(eligible.filter(c => announcementEligible(c, now))) };
}

type Summary = { completed?: boolean; matches: HomeRow[]; counts?: { teams: number; groups: number; slots: number } };

async function readSummary(event: HomeRow): Promise<Summary> {
  const cup = await loadHomeOrganizer(event);
  if (cup) {
    const { state, badges } = cup;
    if (state.completed) return { completed: true, matches: [] };
    const roster = organizerRoster(state, badges);
    const teams = roster.map(t => ({ id:t.id, name:t.name, short_name:t.short, logo_url:t.logo, is_ksw:t.ksw }));
    const ids = new Set(teams.map(t => t.id));
    const fixtures = state.slots.flatMap(s => {
      const m = s.match;
      if (!m || !ids.has(m.home_team_id) || !ids.has(m.away_team_id)) return [];
      const group = state.groups.find(g => g.id === s.groupId);
      return [{ ...m, match_date:s.start, venue:s.venue, group:group?.name, ref:s.ref }];
    }).sort((a,b) => a.match_date.localeCompare(b.match_date) || a.ref - b.ref);
    return {
      matches: withMatchTeams(fixtures, teams),
      counts: { teams:ids.size, groups:state.groups.length, slots:state.slots.length },
    };
  }
  const db = getSupabase();
  if (!db) return { matches: [] };
  const id = text(event, ["id"]);
  const [teams, { data }] = await Promise.all([
    loadPublicCompetitionParticipants(db, id),
    db.from("matches").select("home_team_id,away_team_id,match_date,status,home_score,away_score,penalty_home_score,penalty_away_score,venue")
      .eq("league_id", id).in("status", ["scheduled", "finished", "completed"]).order("match_date"),
  ]);
  const ids = new Set(teams.map(t => t.id));
  return { matches: withMatchTeams((data ?? []).filter(m => ids.has(m.home_team_id) && ids.has(m.away_team_id)), teams) };
}

export function clubFixture(matches: HomeRow[], now: number) {
  const club = matches.filter(m => m.home_team_is_ksw || m.away_team_is_ksw);
  const next = club.find(m => m.status === "scheduled" && matchTime(m) >= now);
  return next ?? club.findLast(m => isHomeFinishedFixture(text(m, ["status"])) &&
    typeof m.home_score === "number" && typeof m.away_score === "number");
}

export async function homeCompetition() {
  const now = Date.now();
  const { spotlight, announcement } = selectHomeEvents(await loadPublishedCompetitions(), now);
  if (!spotlight) return null;
  const [summary, other] = await Promise.all([
    readSummary(spotlight),
    announcement && announcement !== spotlight ? loadHomeOrganizer(announcement) : null,
  ]);
  const counts = other ? {
    teams: other.state.teams.length, groups: other.state.groups.length, slots: other.state.slots.length,
  } : announcement === spotlight ? summary.counts : undefined;
  const ended = announcement === spotlight ? summary.completed : other?.state.completed;
  return { spotlight, day: bangkokDay(now), match: clubFixture(summary.matches, now), announcement: ended ? null : announcement, counts };
}
