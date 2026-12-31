import type { ClubMember } from "@/lib/club-members";

export type SortOption = "youngest" | "oldest" | "birthDate" | "nickname" | "shirtNo" | "recent";

export const sortOptions: { label: string; value: SortOption }[] = [
  { label: "Youngest First", value: "youngest" },
  { label: "Oldest First", value: "oldest" },
  { label: "Birth Date", value: "birthDate" },
  { label: "Nickname A-Z", value: "nickname" },
  { label: "Shirt No.", value: "shirtNo" },
  { label: "Recently Added", value: "recent" },
];

type DateInput = number | string | null;
const bangkok = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok", calendar: "gregory", day: "numeric", month: "numeric", year: "numeric",
});
const lastDay = (year:number, month:number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

export function untilBangkokMidnight(now:Date) {
  // Bangkok has a fixed UTC+7 offset.
  const day=86400000;
  return day-((now.getTime()+7*3600000)%day);
}

export function bangkokDate(now: Date) {
  const {year,month,day} = Object.fromEntries(bangkok.formatToParts(now).map(p => [p.type, Number(p.value)]));
  return {year, month, day};
}

export function registerDay(now: Date) {
  const {year,month,day} = bangkokDate(now);
  return [year,month,day].map(n=>String(n).padStart(2,"0")).join("-");
}

export function memberAges(yearBE:DateInput, month:DateInput, day:DateInput, now = new Date()) {
  const parts = bangkokDate(now);
  const y = Number(yearBE) - 543, m = Number(month), d = Number(day);
  const annual = Number.isInteger(y) && y >= 2400-543 && y <= parts.year ? parts.year-y : null;
  const annualAges = {annual, nextAnnual:annual===null?null:annual+1, nextYear:parts.year+1};
  const absent = {...annualAges, birthday:null};
  if (annual === null || !Number.isInteger(m) || m < 1 || m > 12 ||
      !Number.isInteger(d) || d < 1 || d > lastDay(y,m)) return absent;
  const today = Date.UTC(parts.year,parts.month-1,parts.day);
  if (Date.UTC(y,m-1,d) > today) return absent;
  // Every anniversary uses the original day, clamped to the target month's last date.
  const anchor = (months:number) => Date.UTC(y,m-1+months,Math.min(d,lastDay(y,m+months)));
  let months = annual*12 + parts.month-m;
  if (anchor(months)>today) months--;
  return {...annualAges,birthday:{years:Math.floor(months/12),months:months%12,days:(today-anchor(months))/86400000}};
}

export function assignedNumber(value: number | null) {
  return value && Number.isInteger(value) && value > 0 ? value : null;
}

export function shirtNumberDisplay(value: number | null) {
  const number = assignedNumber(value);
  return number ? `#${number}` : "-";
}

export function fullName(member: Pick<ClubMember, "first_name" | "last_name">) {
  return [member.first_name, member.last_name].filter(Boolean).join(" ") || "-";
}

export function birthFields(member: ClubMember, now: Date) {
  const {birth_year_be:year, birth_month:month, birth_day:day} = member;
  const {annual,birthday} = memberAges(year, month, day, now);
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = birthday && month && day ? [pad(day),pad(month),year].join("/") : annual === null ? null : year;
  return {
    date,
    year: annual === null ? null : year,
    // Retain a valid partial field for its own CSV column without inventing a date.
    month: birthday || (day == null && month && Number.isInteger(month) && month >= 1 && month <= 12) ? month : null,
    day: birthday || (month == null && day && Number.isInteger(day) && day >= 1 && day <= 31) ? day : null,
    annual, attained: birthday?.years ?? null,
  };
}

function compareBirthDate(a: ClubMember, b: ClubMember, direction: "asc" | "desc", now: Date) {
  const left = birthFields(a, now), right = birthFields(b, now);
  for (const field of ["year","month","day"] as const) {
    const x = left[field], y = right[field];
    if (x === y) continue;
    if (x === null) return 1;
    if (y === null) return -1;
    return direction === "asc" ? x - y : y - x;
  }
  return 0;
}

export function compareMembers(a: ClubMember, b: ClubMember, sortBy: SortOption, now = new Date()) {
  if (sortBy === "youngest") {
    return compareBirthDate(a, b, "desc", now) || fullName(a).localeCompare(fullName(b));
  }

  if (sortBy === "oldest" || sortBy === "birthDate") {
    return compareBirthDate(a, b, "asc", now) || fullName(a).localeCompare(fullName(b));
  }

  if (sortBy === "nickname") {
    return a.nickname.localeCompare(b.nickname);
  }

  if (sortBy === "shirtNo") {
    // Zero and null both display as unassigned in the register.
    const left = assignedNumber(a.shirt_number) ?? Number.MAX_SAFE_INTEGER;
    const right = assignedNumber(b.shirt_number) ?? Number.MAX_SAFE_INTEGER;

    return left - right || fullName(a).localeCompare(fullName(b));
  }

  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
}


export function matchesRosterSearch(member: Pick<ClubMember, "first_name"|"last_name"|"nickname"|"shirt_number">, query: string, publicName: string) {
  const needle = query.trim().toLocaleLowerCase().replace(/\s+/g, " ");
  if (!needle) return true;
  return [fullName(member), member.nickname, publicName, assignedNumber(member.shirt_number) ? shirtNumberDisplay(member.shirt_number) : null]
    .some(value => value?.toLocaleLowerCase().replace(/\s+/g, " ").includes(needle));
}

export function memberPage<T>(rows: readonly T[], requested: number) {
  const size = 20;
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.max(1, Math.min(requested, pages));
  const offset = (page - 1) * size;
  return { page, pages, rows: rows.slice(offset, offset + size), start: rows.length ? offset + 1 : 0, end: Math.min(offset + size, rows.length) };
}
