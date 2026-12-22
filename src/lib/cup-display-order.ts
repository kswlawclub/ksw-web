const natural = new Intl.Collator("th", { numeric: true, sensitivity: "base" });

export function displayGroups<T extends { name: string }>(groups: readonly T[]) {
  return [...groups].sort((a, b) => natural.compare(a.name, b.name));
}

type OptionSource = {
  day: string;
  venue: string;
  kind: "group" | "title" | "bronze" | "final";
  group?: string;
  round?: number;
  stage: string;
};

// Sort only the menu. The draw index is a seed, and the fixture list follows kickoff order.
export function cupOptions(groups: { id: string; name: string }[], slots: OptionSource[]) {
  const byGroup = new Map<string, string>();
  const rounds = new Map<string, OptionSource>();
  for (const slot of slots) {
    if (slot.kind === "group") {
      if (slot.group) byGroup.set(slot.group, slot.stage);
    } else {
      const key = slot.kind === "bronze" ? "bronze" : String(slot.round ?? slot.kind);
      rounds.set(key, slot);
    }
  }
  const rank = (s: OptionSource) => s.kind === "final" ? 2 : s.kind === "bronze" ? 1 : 0;
  const knockout = [...rounds].sort(([,a], [,b]) =>
    rank(a) - rank(b) || (a.round ?? 0) - (b.round ?? 0));
  const stages = displayGroups(groups).flatMap(g => byGroup.get(g.id) ?? []);
  return {
    days: [...new Set(slots.map(s => s.day))].sort(),
    venues: [...new Set(slots.map(s => s.venue))].sort(natural.compare),
    stages: [...new Set([...stages, ...knockout.map(([,s]) => s.stage)])],
    rounds: knockout.map(([value, s]) => ({ value, text: s.stage })),
  };
}
