// Each pair is [football role, KSW tactical number], left to right from our goal.
// Tactical numbers describe this shape, never a player's shirt or identity.
const formations = {
  "4-4-2": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["LM", 11], ["CM", 6], ["CM", 8], ["RM", 7]], [["ST", 10], ["ST", 9]]],
  "4-4-1-1": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["LM", 11], ["CM", 6], ["CM", 8], ["RM", 7]], [["SS", 10]], [["ST", 9]]],
  "4-3-3": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["CM", 10], ["CM", 6], ["CM", 8]], [["LW", 11], ["ST", 9], ["RW", 7]]],
  "4-2-3-1": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["DM", 6], ["DM", 8]], [["LW", 11], ["AM", 10], ["RW", 7]], [["ST", 9]]],
  "4-1-4-1": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["DM", 6]], [["LM", 11], ["CM", 10], ["CM", 8], ["RM", 7]], [["ST", 9]]],
  "4-5-1": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["LM", 11], ["CM", 10], ["CM", 6], ["CM", 8], ["RM", 7]], [["ST", 9]]],
  "4-3-1-2": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["CM", 8], ["CM", 6], ["CM", 7]], [["AM", 10]], [["ST", 11], ["ST", 9]]],
  "4-3-2-1": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["CM", 11], ["CM", 6], ["CM", 8]], [["AM", 10], ["AM", 7]], [["ST", 9]]],
  "4-2-2-2": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["DM", 6], ["DM", 8]], [["AM", 10], ["AM", 7]], [["ST", 11], ["ST", 9]]],
  "4-1-2-1-2": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["DM", 6]], [["CM", 8], ["CM", 7]], [["AM", 10]], [["ST", 11], ["ST", 9]]],
  "4-2-4": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["CM", 6], ["CM", 8]], [["LW", 11], ["ST", 10], ["ST", 9], ["RW", 7]]],
  "3-5-2": [[["GK", 1]], [["CB", 5], ["CB", 6], ["CB", 4]], [["LWB", 3], ["CM", 10], ["CM", 8], ["CM", 7], ["RWB", 2]], [["ST", 11], ["ST", 9]]],
  "3-4-3": [[["GK", 1]], [["CB", 5], ["CB", 6], ["CB", 4]], [["LM", 3], ["CM", 10], ["CM", 8], ["RM", 2]], [["LW", 11], ["ST", 9], ["RW", 7]]],
  "3-4-2-1": [[["GK", 1]], [["CB", 5], ["CB", 6], ["CB", 4]], [["LWB", 3], ["CM", 11], ["CM", 8], ["RWB", 2]], [["AM", 10], ["AM", 7]], [["ST", 9]]],
  "3-4-1-2": [[["GK", 1]], [["CB", 5], ["CB", 6], ["CB", 4]], [["LWB", 3], ["CM", 8], ["CM", 7], ["RWB", 2]], [["AM", 10]], [["ST", 11], ["ST", 9]]],
  "3-3-3-1": [[["GK", 1]], [["CB", 5], ["CB", 6], ["CB", 4]], [["DM", 3], ["CM", 8], ["DM", 2]], [["LW", 11], ["AM", 10], ["RW", 7]], [["ST", 9]]],
  "3-2-4-1": [[["GK", 1]], [["CB", 5], ["CB", 6], ["CB", 4]], [["DM", 3], ["DM", 2]], [["LW", 11], ["AM", 10], ["AM", 8], ["RW", 7]], [["ST", 9]]],
  "5-3-2": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 6], ["CB", 4], ["RB", 2]], [["CM", 10], ["CM", 8], ["CM", 7]], [["ST", 11], ["ST", 9]]],
  "5-4-1": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 6], ["CB", 4], ["RB", 2]], [["LM", 11], ["CM", 10], ["CM", 8], ["RM", 7]], [["ST", 9]]],
  "5-2-3": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 6], ["CB", 4], ["RB", 2]], [["CM", 10], ["CM", 8]], [["LW", 11], ["ST", 9], ["RW", 7]]],
  "5-2-1-2": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 6], ["CB", 4], ["RB", 2]], [["CM", 8], ["CM", 7]], [["AM", 10]], [["ST", 11], ["ST", 9]]],
  "5-1-3-1": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 6], ["CB", 4], ["RB", 2]], [["DM", 8]], [["LW", 11], ["AM", 10], ["RW", 7]], [["ST", 9]]],
  "4-1-3-2": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["DM", 6]], [["LM", 11], ["CM", 8], ["RM", 7]], [["ST", 10], ["ST", 9]]],
  "4-2-1-3": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["DM", 6], ["DM", 8]], [["AM", 10]], [["LW", 11], ["ST", 9], ["RW", 7]]],
  "4-3-3 False 9": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["CM", 10], ["CM", 6], ["CM", 8]], [["LW", 11], ["CF", 9], ["RW", 7]]],
  "4-3-3 Holding": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["DM", 6], ["CM", 10], ["CM", 8]], [["LW", 11], ["ST", 9], ["RW", 7]]],
  "4-3-3 Attack": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["CM", 6], ["CM", 8], ["AM", 10]], [["LW", 11], ["ST", 9], ["RW", 7]]],
  "4-4-2 Diamond": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["DM", 6]], [["CM", 8], ["CM", 7]], [["AM", 10]], [["ST", 11], ["ST", 9]]],
  "4-4-2 Flat": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["LM", 11], ["CM", 6], ["CM", 8], ["RM", 7]], [["ST", 10], ["ST", 9]]],
  "4-2-3-1 Wide": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["DM", 6], ["DM", 8]], [["LW", 11], ["AM", 10], ["RW", 7]], [["ST", 9]]],
  "4-2-3-1 Narrow": [[["GK", 1]], [["LB", 3], ["CB", 5], ["CB", 4], ["RB", 2]], [["DM", 6], ["DM", 8]], [["AM", 11], ["AM", 10], ["AM", 7]], [["ST", 9]]],
  "3-5-1-1": [[["GK", 1]], [["CB", 5], ["CB", 6], ["CB", 4]], [["LWB", 3], ["CM", 11], ["CM", 8], ["CM", 7], ["RWB", 2]], [["SS", 10]], [["ST", 9]]],
  "3-6-1": [[["GK", 1]], [["CB", 5], ["CB", 6], ["CB", 4]], [["LWB", 3], ["DM", 8], ["CM", 11], ["AM", 10], ["CM", 7], ["RWB", 2]], [["ST", 9]]],
} as const;

export type Formation = keyof typeof formations;
export const formationOptions = Object.keys(formations) as Formation[];
export type Role = typeof formations[Formation][number][number][0];
type Row = readonly (readonly [Role, number])[];
type Point = { x: number; y: number };
type Slot = Point & { label: Role; number: number; side: number };
type Selection = Record<number, string>;

const rowYByCount: Record<number, number[]> = {
  4: [90, 71, 48, 22],
  5: [90, 73, 56, 39, 20],
  6: [90, 74, 61, 48, 35, 19],
};

function rowXs(count: number) {
  if (count === 1) return [50];
  if (count === 2) return [39, 61];
  if (count === 3) return [28, 50, 72];
  if (count === 4) return [18, 39, 61, 82];
  if (count === 5) return [13, 31, 50, 69, 87];
  return [10, 26, 42, 58, 74, 90];
}

export function formationLines(name: Formation) {
  return formations[name].length;
}

export function formationPositions(name: Formation): Slot[] {
  const rows: readonly Row[] = formations[name];
  const yValues = rowYByCount[rows.length];
  return rows.flatMap((row, rowIndex) => {
    const xs = rowXs(row.length);
    return row.map(([label, number], index) => ({
      label, number, side: Math.sign(xs[index] - 50), x: xs[index], y: yValues[rowIndex],
    }));
  });
}

const family: Record<Role, string> = {
  GK: "goal", CB: "central defence",
  LB: "left", LWB: "left", LM: "left", LW: "left",
  RB: "right", RWB: "right", RM: "right", RW: "right",
  DM: "middle", CM: "middle", AM: "middle",
  SS: "forward", ST: "forward", CF: "forward",
};

const line: Record<Role, number> = {
  GK: 0, LB: 1, CB: 1, RB: 1, LWB: 2, DM: 2, RWB: 2,
  LM: 3, CM: 3, RM: 3, LW: 5, AM: 4, RW: 5, SS: 4, CF: 5, ST: 5,
};

function affinity(from: Slot, to: Slot) {
  const sameRole = from.label === to.label;
  const related = family[from.label] === family[to.label];
  const crossing = from.side * to.side < 0;
  const stable = !crossing && related && from.number === to.number;
  // Discourage jumping directly from attack to defence (or vice versa),
  // even when it would let another player retain a nominally exact role.
  const depth = Math.abs(line[from.label] - line[to.label]);
  const shift = 175 * depth ** 2 + (depth >= 3 ? 16_000 : 0);
  const role = sameRole ? 12_000 : related ? 2400 : 0;
  const side = crossing ? -14_000 : sameRole && from.side === to.side ? 1800 : 0;
  const continuity = sameRole ? 2000 : depth <= 1 ? 1550 : 240;
  return role + side + (stable ? continuity : 0) - shift - ((from.x - to.x) ** 2 + (from.y - to.y) ** 2) / 2;
}

function remap(from: Formation, to: Formation, players: Selection) {
  const source = formationPositions(from);
  const targets = formationPositions(to).slice(1);
  const assigned: Selection = {};
  if (players[0]) assigned[0] = players[0]; // GK stays GK, including an empty goal.
  const occupied = source.map((_, i) => i).filter(i => i !== 0 && players[i]);
  const scores = occupied.map(i => targets.map(slot => affinity(source[i], slot)));

  // Optimize the whole XI rather than letting the first player take a better
  // match from another. A mask represents used outfield slots (at most 1024).
  const best = new Map<number, { score: number; target: number }>();
  function solve(i: number, mask: number): number {
    if (i === occupied.length) return 0;
    const known = best.get(mask);
    if (known) return known.score;
    let score = -Infinity;
    let target = -1;
    for (let j = 0; j < targets.length; j++) {
      if (mask & (1 << j)) continue;
      const total = scores[i][j] + solve(i + 1, mask | (1 << j));
      // Keep the first equal optimum in fixed formation order.
      if (total > score) {
        score = total;
        target = j;
      }
    }
    best.set(mask, { score, target });
    return score;
  }

  solve(0, 0);
  let mask = 0;
  for (const index of occupied) {
    const { target } = best.get(mask)!;
    assigned[target + 1] = players[index];
    mask |= 1 << target;
  }
  return assigned;
}

export type Plan = {
  formation: Formation;
  selectedPlayers: Selection;
  customPositions: Record<number, Point>;
};
export type StudioState = { current: Plan; previous: Plan | null };
type Action =
  | { type: "formation"; formation: Formation }
  | { type: "undo" | "reset" | "clear" }
  | { type: "move"; slot: number; point: Point }
  | { type: "pick"; slot: number; id: string }
  | { type: "remove"; slot: number }
  | { type: "swap"; slot: number; from: number; id: string };

export const initialStudio: StudioState = {
  current: { formation: "4-3-3", selectedPlayers: {}, customPositions: {} },
  previous: null,
};

function validSlot(slot: number) {
  return Number.isInteger(slot) && slot >= 0 && slot < 11;
}

// Only formation changes keep one previous plan. Explicit edits retire it;
// opponent, display controls and transient picker state are not part of a plan.
export function updatePlan(state: StudioState, action: Action): StudioState {
  const { current, previous } = state;
  const { formation, selectedPlayers, customPositions } = current;
  if ("slot" in action && !validSlot(action.slot)) return state;
  switch (action.type) {
    case "formation":
      if (action.formation === formation) return state;
      return {
        previous: current,
        current: {
          formation: action.formation,
          selectedPlayers: remap(formation, action.formation, selectedPlayers),
          customPositions: {},
        },
      };
    case "undo":
      return previous ? { current: previous, previous: null } : state;
    case "reset":
      return { current: { ...current, customPositions: {} }, previous: null };
    case "move":
      return {
        current: { ...current, customPositions: { ...customPositions, [action.slot]: action.point } },
        previous: null,
      };
    case "clear":
      return { current: { ...current, selectedPlayers: {} }, previous: null };
    case "pick": {
      if (!action.id || Object.values(selectedPlayers).includes(action.id)) return state;
      const next = { ...selectedPlayers, [action.slot]: action.id };
      return { current: { ...current, selectedPlayers: next }, previous: null };
    }
    case "remove": {
      if (!selectedPlayers[action.slot]) return state;
      const next = { ...selectedPlayers };
      delete next[action.slot];
      return { current: { ...current, selectedPlayers: next }, previous: null };
    }
    case "swap": {
      const { from, slot, id } = action;
      if (from === slot || !validSlot(from) || !id || selectedPlayers[from] !== id) return state;
      const next = { ...selectedPlayers, [slot]: id };
      if (selectedPlayers[slot]) next[from] = selectedPlayers[slot];
      else delete next[from];
      return { current: { ...current, selectedPlayers: next }, previous: null };
    }
  }
}
