// LCFC circular of 15 Dec 2569, General division, clauses 2.7–2.8.
// Limits are a reference for the coach. Counts describe actual ages only.
export const profiles = {
  general: { year: null, label: "General" },
  league: { year: null, label: "League" },
  cup28: { year: 2570, label: "Cup 28" },
} as const;
export type Profile = keyof typeof profiles;
export const bands = [
  { id: 1, start: 0, label: "≤29", color: "White", limit: 1, minimum: false },
  { id: 2, start: 30, label: "30–34", color: "Blue", limit: 1, minimum: false },
  { id: 3, start: 35, label: "35–39", color: "Yellow", limit: 2, minimum: false },
  { id: 4, start: 40, label: "40–44", color: "Red", limit: 2, minimum: false },
  { id: 5, start: 45, label: "45–49", color: "Green", limit: 2, minimum: false },
  { id: 6, start: 50, label: "50+", color: "No band", limit: 2, minimum: true },
] as const;
// Original Studio palette. League groups describe ages only.
export const leagueBands = [
  { id: "league-u35", start: 0, label: "<35", color: "Red" },
  { id: "league-35", start: 35, label: "35–39", color: "Yellow" },
  { id: "league-40", start: 40, label: "40–44", color: "White" },
  { id: "league-45", start: 45, label: "45–49", color: "Blue" },
  { id: "league-50", start: 50, label: "50+", color: "Gold" },
] as const;
type Palette = typeof bands | typeof leagueBands;
type Band = Palette[number]["id"];

export function naturalBand(age: number | null, palette: Palette = bands): Band | null {
  if (age === null || !Number.isInteger(age) || age < 0) return null;
  return palette.findLast(band => age >= band.start)?.id ?? null;
}

export function countAgeBands(selected: Readonly<Record<number, string>>, roster: ReadonlyMap<string, Band | null>, palette: Palette = bands) {
  const outfield = new Set(Object.values(selected));
  outfield.delete(selected[0]); // Slot zero is the goalkeeper in every formation.
  const counts = new Map<Band, number>();
  let unknown = 0;
  for (const id of outfield) {
    const band = roster.get(id);
    if (band == null) unknown++;
    else counts.set(band, (counts.get(band) ?? 0) + 1);
  }
  return { totals: palette.map(band => ({ ...band, count: counts.get(band.id) ?? 0 })), unknown };
}
