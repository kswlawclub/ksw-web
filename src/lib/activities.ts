export type Answer = "join" | "decline";
export type Activity = {
  id: string; version: number; status: "draft" | "open" | "closed";
  kind: "ordinary" | "formal"; title: string; venue: string; note: string;
  starts_at: string; cutoff: string; reference_be: number | null; as_of: string;
  ends_at: string | null; map_url: string | null;
  canceled_at: string | null; edited_at: string | null;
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

export type RosterEntry = {
  name: string; choice: Answer | null; active: boolean; eligible: boolean;
};

export function partitionRoster(entries: RosterEntry[]) {
  const sections: Record<Answer | "waiting" | "unavailable" | "history", RosterEntry[]> =
    {join:[], decline:[], waiting:[], unavailable:[], history:[]};
  for (const row of entries) {
    const group = !row.active ? "history" : row.choice ?? (row.eligible ? "waiting" : "unavailable");
    sections[group].push(row);
  }
  return sections;
}

export function eventTime(event: Activity, en = false) {
  const start = bangkok(event.starts_at,en);
  return event.ends_at ? start + " – " + bangkok(event.ends_at,en) : start;
}

export const privateText = /@|https?:\/\/|(?:[0-9๐-๙][ ().+-]*){9}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i;

export function mapSearch(venue: string) {
  return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(venue.trim());
}

const coordinatePair = /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/;
const mapKeys = new Set(["api","query","q","query_place_id","cid","ll","z","hl","entry","g_ep",
  "g_st","g_il","utm_source","utm_medium","utm_campaign","share","daddr","ftid","data","s"]);

// Keep the pasted share URL intact. Never fetch/expand a pin on the server.
export function mapPin(raw: string): string | null {
  if (raw.split("?").length>2 || /[?&]($|&)|%40/i.test(raw) || !raw.startsWith("https://") || raw.length>1024 || /[\s\\#]|%2[5ef]|%5c|\/\.{1,2}(?:[/?]|$)/i.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (url.username || url.password || raw.split(/[/?]/)[2]!==url.hostname) return null;
    const decoded = decodeURIComponent(raw.slice(8));
    if (/[\p{Cc}\p{Cf}]|:\/{2}|(?:javascript|mailto|tel|data):|@(?!-?\d+\.\d+,)/iu.test(decoded)) return null;
    if (url.search && !/^\?(?:[a-z_]+=[^&?]+)(?:&[a-z_]+=[^&?]+)*$/.test(url.search)) return null;
    for (const [key,value] of url.searchParams) {
      if (!mapKeys.has(key) || !value || url.searchParams.getAll(key).length!==1) return null;
      if (!["cid","ftid","query_place_id","data","g_ep"].includes(key) && privateText.test(value)
          && !coordinatePair.test(value)) return null;
    }
    if (url.host==="maps.app.goo.gl") return /^\/[\w-]+\/?$/.test(url.pathname) ? raw : null;
    if (url.host==="goo.gl") return /^\/maps\/[\w-]+\/?$/.test(url.pathname) ? raw : null;
    if (!["google.com","www.google.com","maps.google.com"].includes(url.host)) return null;
    const label = decodeURIComponent(url.pathname.split("/")[3] ?? "");
    if (/^\/maps\/(?:place|search)\//.test(url.pathname) && privateText.test(label) &&
        !coordinatePair.test(label)) return null;
    if (/^\/maps\/(?:(?:place|search)\/.+|@[-0-9.,a-z]+(?:\/.*)?)$/.test(url.pathname)) return raw;
    if (!/^\/maps(?:\/search)?\/?$/.test(url.pathname) && !(url.host==="maps.google.com" && url.pathname==="/")) return null;
    return ["q","query","cid","ll","daddr","ftid"].some(key=>url.searchParams.has(key)) ? raw : null;
  } catch { return null; }
}

function shareHeading(a: Activity) {
  const title = privateText.test(a.title) ? "กิจกรรมชมรม KSW" : a.title;
  const status = a.canceled_at ? "ยกเลิกกิจกรรมแล้ว" : a.status==="closed" ? "ปิดรับแล้ว" :
    a.edited_at ? "อัปเดตรายละเอียด" : "กิจกรรม KSW";
  return [status, title, "", eventTime(a)+" น. (ไทย)",
    a.venue && !privateText.test(a.venue) ? a.venue : null,
    a.map_url && mapPin(a.map_url)].filter(line=>line!=null).join("\n");
}

export function lineInvitation(a: Activity) {
  const label = a.canceled_at || a.status==="closed" ? "ดูรายละเอียด" : "ดูรายละเอียดและตอบรับ";
  return [shareHeading(a), "", label, activityUrl(a.id)].join("\n");
}

export function lineSummary(a: Activity) {
  let index=0;
  const entries = a.groups.map(g=>[
    ...(a.kind==="formal" ? [bandLabel(g.band)+" ("+g.names.length+")"] : []),
    ...g.names.map(name=>++index+". "+name),
  ].join("\n"));
  const total = (a.canceled_at ? "ตอบรับก่อนยกเลิก " : "เข้าร่วม ") + a.joined + " คน";
  return [shareHeading(a),total,...entries,
    "ข้อมูล ณ "+bangkok(a.as_of)+" น. (ไทย)\n"+activityUrl(a.id)].join("\n\n");
}
