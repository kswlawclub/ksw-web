import {
  buildCompetitionTree,
  type CompetitionTreeNode,
  type CompetitionTreeSource,
} from "@/lib/competition-tree";

export type Draw = {
  id: string;
  groups: { id: string; name: string; qualifiers_count: number }[];
  teams: { team_id: string; group_id: string; name: string }[];
};
export type Slot = {
  ref: number;
  start: string;
  end: string;
  venue: string;
  home: string;
  away: string;
  groupId?: string;
  node?: CompetitionTreeNode;
  kind: "group" | "title" | "final" | "bronze";
};
export class CupError extends Error {}
export function check(value: unknown, message: string): asserts value {
  if (!value) throw new CupError(message);
}

// L and W are reserved for loser and winner references.
export const groupCode = (index: number) => "ABCDEFGHIJKMNOPQRSTU"[index];

export function drawMap(draw: Draw) {
  return draw.groups.flatMap((group, i) =>
    draw.teams
      .filter((team) => team.group_id === group.id)
      .map((team, n) => ({ ...team, code: groupCode(i) + (n + 1) })),
  );
}

export type ScheduleEdit = { ref: number; date: string; from: string; to: string; venue: string };

export function timing({ date, from, to, venue }: Omit<ScheduleEdit, "ref">, error: string) {
  check(
    [date, from, to, venue].every((v) => typeof v === "string") &&
      !date.startsWith("0000") &&
      /^\d{4}-\d\d-\d\d$/.test(date) &&
      [from, to].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) &&
      from < to,
    error,
  );
  const start = date + "T" + from + ":00+07:00";
  const end = date + "T" + to + ":00+07:00";
  check(
    Number.isFinite(Date.parse(start)) && new Date(Date.parse(start) + 7 * 3600000).toISOString().startsWith(date),
    error,
  );
  venue = venue.trim().replace(/\s+/g, " ");
  check(venue && venue.length <= 160, error);
  return { start, end, venue };
}

// Every round waits for the preceding round in V2. The bronze and final share a stage.
export function validateTiming(slots: Slot[]) {
  const venues = new Map<string, string>();
  const busy = new Map<string, string>();
  const roundEnd = new Map<number, string>();
  const finalRound = slots.find((s) => s.kind === "final")!.node!.roundIndex;
  const stage = (s: Slot) => s.kind === "group" ? -1 : s.node?.roundIndex ?? finalRound;
  for (const s of [...slots].sort((a, b) => a.start.localeCompare(b.start))) {
    const venue = s.venue.toLowerCase();
    check((venues.get(venue) ?? "") <= s.start, "เวลาสนามซ้อนกัน คู่ " + s.ref);
    venues.set(venue, s.end);
    if (s.kind === "group") {
      for (const code of [s.home, s.away]) {
        check((busy.get(code) ?? "") <= s.start, "เวลาแข่งทีมซ้อนกัน คู่ " + s.ref);
        busy.set(code, s.end);
      }
    }
    const round = stage(s);
    if ((roundEnd.get(round) ?? "") < s.end) roundEnd.set(round, s.end);
  }
  for (const s of slots) {
    check((roundEnd.get(stage(s) - 1) ?? "") <= s.start, "ตรวจคู่ต้นทางหรือเวลา คู่ " + s.ref);
  }
}

function parseLine(line: string, index: number): Slot {
  const [ref, date, from, to, home, away, ...field] = line.trim().split(/\s+/);
  const error = "ตรวจรูปแบบบรรทัด " + (index + 1);
  check(/^[1-9]\d{0,7}$/.test(ref) && home && away && home !== away, error);
  const times = timing({ date, from, to, venue: field.join(" ") }, error);
  const kind =
    home.startsWith("L") && away.startsWith("L")
      ? "bronze"
      : home.startsWith("@") || home.startsWith("W")
        ? "title"
        : "group";
  return { ref: Number(ref), ...times, home, away, kind };
}

// Draw positions are not seeds. @A1 means the approved first rank, never draw A1.
export function prepareSchedule(draw: Draw, raw: string, bronze: boolean, idFactory: () => string) {
  check(typeof raw === "string" && raw.length <= 100000 && typeof bronze === "boolean", "ตรวจตารางแข่งขัน");
  const slots = raw.trim().split(/\r?\n/).map(parseLine);
  const teams = new Map(drawMap(draw).map((t) => [t.code, t]));
  check(
    draw.groups.length > 0 &&
      draw.groups.length <= 20 &&
      teams.size === draw.teams.length &&
      new Set(draw.teams.map((t) => t.team_id)).size === teams.size,
    "ตรวจทีมและกลุ่มให้ครบ",
  );
  const byRef = new Map(slots.map((s) => [s.ref, s]));
  check(byRef.size === slots.length, "เลขคู่ซ้ำ");
  const seeds = new Map<string, CompetitionTreeSource>();
  let expected = 0;
  draw.groups.forEach((g, i) => {
    const size = draw.teams.filter((t) => t.group_id === g.id).length;
    check(size >= 2 && g.qualifiers_count >= 1 && g.qualifiers_count <= size, "ตรวจจำนวนทีมและโควตากลุ่ม");
    expected += (size * (size - 1)) / 2;
    for (let rank = 1; rank <= g.qualifiers_count; rank++) {
      seeds.set("@" + groupCode(i) + rank, { type: "group_rank", groupId: g.id, rank });
    }
  });
  const count = seeds.size;
  check(
    [2, 4, 8, 16, 32, 64].includes(count) && (!bronze || count >= 4),
    "ใช้สายเต็ม 2/4/8/16/32/64 ทีม ชิงที่สามต้องมีรอบรองฯ",
  );
  const pairs = new Set<string>();
  for (const s of slots) {
    if (s.kind !== "group") continue;
    const h = teams.get(s.home),
      a = teams.get(s.away);
    check(h && a && h.group_id === a.group_id, "ตรวจรหัสจับสลาก คู่ " + s.ref);
    s.groupId = h.group_id;
    const pair = [s.home, s.away].sort().join(":");
    check(!pairs.has(pair), "คู่กลุ่มซ้ำ " + s.ref);
    pairs.add(pair);
  }
  check(pairs.size === expected, "โปรแกรมรอบกลุ่มไม่ครบ");
  const title = slots.filter((s) => s.kind === "title");
  const placement = slots.filter((s) => s.kind === "bronze");
  check(title.length === count - 1 && placement.length === Number(bronze), "ตรวจจำนวนคู่น็อกเอาต์และชิงที่สาม");
  const used = new Set(title.flatMap((s) => [s.home, s.away]));
  const final = title.find((s) => !used.has("W" + s.ref));
  check(final, "ไม่พบคู่ชิง");
  const levels: Slot[][] = [];
  const entrants: CompetitionTreeSource[] = [];
  const visited = new Set<number>();
  // Walk the organizer references, not kickoff order, to seed the existing V2 builder.
  function visit(slot: Slot, level: number) {
    check(!visited.has(slot.ref) && slot.kind === "title", "สายซ้ำหรืออ้างอิงผิด คู่ " + slot.ref);
    visited.add(slot.ref);
    (levels[level] ??= []).push(slot);
    for (const key of [slot.home, slot.away]) {
      if (level === 0) {
        const seed = seeds.get(key);
        check(seed, "ตรวจอันดับ เวลา หรือสิทธิ์ซ้ำ คู่ " + slot.ref);
        entrants.push(seed);
        seeds.delete(key);
      } else {
        const child = byRef.get(Number(key.slice(1)));
        check(
          child && key === "W" + child.ref,
          "ตรวจคู่ต้นทางหรือเวลา คู่ " + slot.ref,
        );
        visit(child, level - 1);
      }
    }
    if (!level) check(entrants.at(-1)?.groupId !== entrants.at(-2)?.groupId, "ทีมจากกลุ่มเดียวกันพบกันรอบแรก");
  }
  visit(final, Math.log2(count) - 1);
  final.kind = "final";
  if (bronze) {
    const b = placement[0];
    const semis = levels.at(-2)!;
    check(
      [b.home, b.away].every((key) => semis.some((s) => key === "L" + s.ref)),
      "ชิงที่สามต้องใช้ผู้แพ้รอบรองฯ ทั้งสองคู่",
    );
  }
  const { nodes } = buildCompetitionTree({
    competitionId: draw.id,
    bracketCapacity: count,
    entrantCount: count,
    entrants,
    entryMode: "bye",
    idFactory,
  });
  nodes.forEach((n) => {
    levels[n.roundIndex][n.matchOrder - 1].node = n;
  });
  validateTiming(slots);
  return slots;
}
