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

function currentBuddhistYear() {
  return new Date().getFullYear() + 543;
}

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

export function memberAges(yearBE:DateInput, month:DateInput, day:DateInput, now = new Date()) {
  const parts = Object.fromEntries(bangkok.formatToParts(now).map(p => [p.type, Number(p.value)]));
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

export function shirtNumberDisplay(value: number | null) {
  return value ? `#${value}` : "-";
}

export function fullName(member: Pick<ClubMember, "first_name" | "last_name">) {
  return [member.first_name, member.last_name].filter(Boolean).join(" ") || "-";
}

function validBirthYear(value: number | null) {
  return Boolean(value && !Number.isNaN(value) && value >= 2400 && value <= currentBuddhistYear());
}

function compareBirthDate(a: ClubMember, b: ClubMember, direction: "asc" | "desc") {
  const aHasYear = validBirthYear(a.birth_year_be);
  const bHasYear = validBirthYear(b.birth_year_be);

  if (!aHasYear && !bHasYear) return 0;
  if (!aHasYear) return 1;
  if (!bHasYear) return -1;

  const aMonth = a.birth_month ?? (direction === "asc" ? 99 : -1);
  const bMonth = b.birth_month ?? (direction === "asc" ? 99 : -1);
  const aDay = a.birth_day ?? (direction === "asc" ? 99 : -1);
  const bDay = b.birth_day ?? (direction === "asc" ? 99 : -1);

  if (direction === "asc") {
    return a.birth_year_be! - b.birth_year_be! || aMonth - bMonth || aDay - bDay;
  }

  return b.birth_year_be! - a.birth_year_be! || bMonth - aMonth || bDay - aDay;
}

export function compareMembers(a: ClubMember, b: ClubMember, sortBy: SortOption) {
  if (sortBy === "youngest") {
    return compareBirthDate(a, b, "desc") || fullName(a).localeCompare(fullName(b));
  }

  if (sortBy === "oldest" || sortBy === "birthDate") {
    return compareBirthDate(a, b, "asc") || fullName(a).localeCompare(fullName(b));
  }

  if (sortBy === "nickname") {
    return a.nickname.localeCompare(b.nickname);
  }

  if (sortBy === "shirtNo") {
    // Zero and null both display as unassigned in the register.
    const left = a.shirt_number || Number.MAX_SAFE_INTEGER;
    const right = b.shirt_number || Number.MAX_SAFE_INTEGER;

    return left - right || fullName(a).localeCompare(fullName(b));
  }

  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
}


export function matchesRosterSearch(member: Pick<ClubMember, "first_name"|"last_name"|"nickname"|"shirt_number">, query: string, publicName: string) {
  const needle = query.trim().toLocaleLowerCase().replace(/\s+/g, " ");
  if (!needle) return true;
  return [fullName(member), member.nickname, publicName, member.shirt_number?.toString(), shirtNumberDisplay(member.shirt_number)]
    .some(value => value?.toLocaleLowerCase().replace(/\s+/g, " ").includes(needle));
}

export function memberPage<T>(rows: readonly T[], requested: number) {
  const size = 20;
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.max(1, Math.min(requested, pages));
  const offset = (page - 1) * size;
  return { page, pages, rows: rows.slice(offset, offset + size), start: rows.length ? offset + 1 : 0, end: Math.min(offset + size, rows.length) };
}
