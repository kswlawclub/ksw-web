export type Answer = "join" | "decline";
export type Activity = {
  id: string; version: number; status: "draft" | "open" | "closed";
  kind: "ordinary" | "formal"; title: string; venue: string; note: string;
  starts_at: string; cutoff: string; reference_be: number | null; as_of: string;
  mine: { choice: Answer; version: number } | null;
  joined: number; declined?: number; unanswered?: number; review?: number;
  groups: { band: number | null; names: string[] }[];
};

export const activityUrl = (id: string) => "https://kswlawyersclub.com/member/activities/" + id;
export const bangkok = (value: string, en = false) => new Intl.DateTimeFormat(en ? "en-GB" : "th-TH", {
  timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
}).format(new Date(value));

export function dateInput(value: string) {
  return new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0,16);
}

export function parseBangkok(raw: string) {
  if (!/^20\d{2}-\d\d-\d\dT\d\d:\d\d$/.test(raw)) return null;
  const date = raw + ":00+07:00";
  return Number.isFinite(Date.parse(date)) && dateInput(date) === raw ? date : null;
}

export function bandLabel(band: number | null, en = false) {
  if (!band) return en ? "Needs review" : "รอตรวจสอบรุ่นอายุ";
  return (band === 50 ? "50+" : band + "–" + (band + 4)) + (en ? " years" : " ปี");
}

export function lineSummary(a: Activity) {
  const entries = a.groups.map(g =>
    (a.kind === "formal" ? bandLabel(g.band) + " (" + g.names.length + "): " : "") + g.names.join(" · "));
  return [a.title, bangkok(a.starts_at), "เข้าร่วม " + a.joined + " คน", ...entries,
    "ข้อมูล ณ " + bangkok(a.as_of) + " น. (ไทย)", "ดูข้อมูลล่าสุด " + activityUrl(a.id)].join("\n");
}
