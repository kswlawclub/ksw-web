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

function validNumber(value: string | number | null) {
  if (value === null || value === "") {
    return null;
  }

  const number = typeof value === "number" ? value : Number(value);

  return Number.isNaN(number) ? null : number;
}

export function calculatedAge(
  yearValue: string | number | null,
  monthValue?: string | number | null,
  dayValue?: string | number | null,
) {
  const birthYear = validNumber(yearValue);
  const birthMonth = validNumber(monthValue ?? null);
  const birthDay = validNumber(dayValue ?? null);
  const now = new Date();
  const year = currentBuddhistYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();

  if (!birthYear || birthYear < 2400 || birthYear > year) {
    return "-";
  }

  let age = year - birthYear;

  if (birthMonth && birthDay) {
    if (month < birthMonth || (month === birthMonth && day < birthDay)) {
      age -= 1;
    }
  }

  return age >= 0 ? String(age) : "-";
}

export function displayAge(yearValue: string | number | null) {
  const birthYear = validNumber(yearValue);
  const year = currentBuddhistYear();

  if (!birthYear || birthYear < 2400 || birthYear > year) {
    return "-";
  }

  return String(year - birthYear);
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
    const left = a.shirt_number ?? Number.MAX_SAFE_INTEGER;
    const right = b.shirt_number ?? Number.MAX_SAFE_INTEGER;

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
