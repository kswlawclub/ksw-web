import type { CupCompetitionWorkflowStep } from "./cup-competition-workflow";

export const panels = ["teams", "group-stage", "program", "qualification", "knockout", "champion"] as const;
export type CupPanel = typeof panels[number];

export function panelForAnchor(anchor: string): CupPanel | undefined {
  if (anchor === "groups-summary") return "group-stage";
  if (anchor.startsWith("group-match-") || anchor === "matches-summary") return "program";
  if (/^(cup-division-approval|cup-knockout-d[12]|knockout-match-)/.test(anchor)) return "knockout";
  return panels.find((key) => anchor === "cup-" + key);
}

// Fold setup + play and podium + close without marking either pair complete early.
export function panelStates(steps: CupCompetitionWorkflowStep[]) {
  const state = (...ids: CupCompetitionWorkflowStep["id"][]) => {
    const ordered = steps.filter((s) => ids.includes(s.id));
    return ordered.find((s) => s.state !== "complete")?.state ?? "complete";
  };
  return {
    teams: state("teams"),
    "group-stage": state("groups"),
    program: state("group_matches"),
    qualification: state("qualification"),
    knockout: state("knockout_setup", "knockout_matches"),
    champion: state("champion", "completed"),
  };
}

const byName = new Intl.Collator("th", { numeric: true, sensitivity: "base" });

export function selectTeams<T extends { id: string; name: string; short_name: string | null; is_ksw: boolean }>(
  teams: T[], assignments: Map<string, string | null>, groupOrder: string[],
  { search, group, ksw, sort }: { search: string; group: string; ksw: boolean; sort: string },
) {
  const needle = search.trim().toLowerCase();
  const order = new Map(groupOrder.map((id, index) => [id, index]));
  const position = (id: string) => order.get(assignments.get(id) ?? "") ?? order.size;
  return teams.filter((t) =>
    (!ksw || t.is_ksw) &&
    (!group || (assignments.get(t.id) || "none") === group) &&
    [t.name, t.short_name].some((name) => name?.toLowerCase().includes(needle))
  ).sort((a, b) => (sort === "name" ? 0 : position(a.id) - position(b.id))
    || byName.compare(a.name, b.name) || a.id.localeCompare(b.id));
}

export function standingMark(results: number, row: { qualifies: boolean; tie_unresolved: boolean }, approved: boolean) {
  if (!results) return null;
  if (approved) return "confirmed";
  if (row.tie_unresolved) return "tie";
  return row.qualifies ? "candidate" : null;
}
