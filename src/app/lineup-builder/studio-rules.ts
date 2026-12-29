import { initialStudio, updatePlan, type StudioState } from "./tactical-plan";

// LCFC circular of 15 Dec 2569, General division, clauses 2.7–2.8.
// These checks concern a proposed XI only. They don't track match events.
export const profiles = {
  general: { year: null },
  cup28: { year: 2570 },
} as const;
export type Profile = keyof typeof profiles;
export const bands = [
  { id: 1, start: 0, label: "≤29", color: "White", limit: 1, minimum: false, rolling: false },
  { id: 2, start: 30, label: "30–34", color: "Blue", limit: 1, minimum: false, rolling: false },
  { id: 3, start: 35, label: "35–39", color: "Yellow", limit: 2, minimum: false, rolling: false },
  { id: 4, start: 40, label: "40–44", color: "Red", limit: 2, minimum: false, rolling: true },
  { id: 5, start: 45, label: "45–49", color: "Green", limit: 2, minimum: false, rolling: true },
  { id: 6, start: 50, label: "50+", color: "No band", limit: 2, minimum: true, rolling: true },
] as const;
export type Band = typeof bands[number]["id"];
export type RosterBands = ReadonlyMap<string, Band | null>;
export function naturalBand(age: number | null): Band | null {
  if (age === null || !Number.isInteger(age) || age < 0) return null;
  return bands.findLast(band => age >= band.start)?.id ?? null;
}
export function canCover(natural: Band | null, target: Band) {
  return natural !== null && target >= 1 && target <= natural && Number.isInteger(target);
}

export type Board = StudioState & { overrides: ReadonlyMap<string, Band> };
export const initialBoard: Board = { ...initialStudio, overrides: new Map() };
type PlanAction = Parameters<typeof updatePlan>[1];
export type Placement = { type: "place"; slot: number; id: string; natural: Band | null; band: Band | null };
export type BoardAction = PlanAction | Placement;

// Only store deviations from the natural band. Formation and Undo preserve the
// same outfield identities. Leaving the outfield retires a choice in either mode.
export function updateBoard(board: Board, action: BoardAction): Board {
  let plan: StudioState;
  if (action.type === "place") {
    const { id, slot, natural, band } = action;
    const unassigned = slot === 0 || natural === null;
    if (!id || (unassigned ? band !== null : band === null || !canCover(natural, band))) return board;
    const current = board.current.selectedPlayers[slot] === id;
    plan = current ? board : updatePlan(board, { type: "pick", slot, id });
    if (!current && plan === board) return board;
  } else {
    plan = updatePlan(board, action);
    if (plan === board) return board;
  }

  const selected = plan.current.selectedPlayers;
  if (action.type !== "place" && (selected === board.current.selectedPlayers || !board.overrides.size)) {
    return { ...plan, overrides: board.overrides };
  }
  const outfield = new Set(Object.values(selected));
  outfield.delete(selected[0]);
  const overrides = new Map(board.overrides);
  for (const id of overrides.keys()) if (!outfield.has(id)) overrides.delete(id);
  if (action.type === "place") {
    const { id, band, natural } = action;
    if (band !== null && band !== natural) overrides.set(id, band);
    else overrides.delete(id);
  }
  return { ...plan, overrides };
}

export function assignedBand(board: Board, roster: RosterBands, id: string) {
  if (id === board.current.selectedPlayers[0]) return null;
  const natural = roster.get(id) ?? null;
  const band = board.overrides.get(id) ?? natural;
  return band !== null && canCover(natural, band) ? band : null;
}

export function checkQuotas(board: Board, roster: RosterBands) {
  const selected = board.current.selectedPlayers;
  const keeper = Boolean(selected[0] && roster.has(selected[0]));
  const outfield = new Set(Object.values(selected));
  outfield.delete(selected[0]);
  const counts = new Map<Band, number>();
  let unknown = 0;
  for (const id of outfield) {
    const band = assignedBand(board, roster, id);
    if (band === null) unknown++;
    else counts.set(band, (counts.get(band) ?? 0) + 1);
  }
  const totals = bands.map(band => {
    const count = counts.get(band.id) ?? 0;
    const difference = band.minimum ? band.limit - count : count - band.limit;
    return { ...band, count, violation: Math.max(0, difference) };
  });
  const missing = 10 - outfield.size;
  const met = keeper && missing === 0 && !unknown && totals.every(row => !row.violation);
  return { totals, unknown, keeper, missing, met };
}
export type Quotas = ReturnType<typeof checkQuotas>;
