import { getMemberDisplayName } from "@/lib/club-members";
import { bangkokYearBE, referenceYears, tacticalAge } from "@/app/lineup-builder/tactical-age";
import type { RegisterMember } from "./lineup-actions";
import { assignedNumber, bangkokDate, birthFields, fullName } from "./member-register";

export const columns = [
  ["number", "No."], ["fullName", "Full Name"], ["firstName", "First Name"], ["lastName", "Last Name"],
  ["lawyerLicenseNo", "Lawyer License No."], ["birthDate", "Birth Date (B.E.)"], ["birthDay", "Birth Day"],
  ["birthMonth", "Birth Month"], ["birthYearBe", "Birth Year (B.E.)"], ["exactAge", "mr.attained"],
  ["displayAge", "mr.annual"], ["shirtNo", "Shirt No."], ["nickname", "Nickname"],
  ["publicDisplay", "Public Display"], ["phone", "Phone"], ["status", "Status"],
  ["membershipType", "ประเภทสมาชิก"], ["clubRole", "บทบาทในสโมสร"],
  ["jerseyName", "mr.jersey"], ["lineup", "mr.pool"], ["referenceAge", "mr.referenceAge"],
  ["contactEmail", "mr.contactEmail"], ["createdAt", "mr.addedDate"],
] as const;
export type Column = typeof columns[number][0];
export const standard: Column[] = [
  "number","fullName","lawyerLicenseNo","birthDate","displayAge","shirtNo","nickname","phone",
];

export const presets: { label: string; fields: Column[] }[] = [
  { label: "mr.standard", fields: standard },
  { label: "mr.kit", fields: ["nickname", "shirtNo", "jerseyName"] },
  { label: "mr.entry", fields: ["fullName", "lawyerLicenseNo", "birthDate", "referenceAge", "shirtNo"] },
  { label: "mr.team", fields: ["nickname", "shirtNo", "referenceAge", "lineup"] },
];

export type PrivateField = "jersey_name" | "contact_email";
export type ExportDetail = { id: string } & Partial<Record<PrivateField, string | null>>;
type Label = (key: string, values?: Record<string, number>) => string;

export function privateFields(selected: Column[]) {
  const fields: PrivateField[] = [];
  if (selected.includes("jerseyName")) fields.push("jersey_name");
  if (selected.includes("contactEmail")) fields.push("contact_email");
  return fields;
}

function addedDate(value: string) {
  // Reject impossible calendar dates before Date can normalize them into another month.
  const match = typeof value === "string" &&
    /^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d))?$/.exec(value);
  if (!match) return null;
  const day = new Date(match[1]), instant = new Date(value);
  if (!Number.isFinite(instant.getTime()) || day.toISOString().slice(0,10) !== match[1]) return null;
  const { day: d, month, year } = bangkokDate(instant);
  return [String(d).padStart(2, "0"), String(month).padStart(2, "0"), year + 543].join("/");
}

function record(member: RegisterMember, index: number, now: Date, label: Label,
  referenceBE: number, currentBE: number, detail?: ExportDetail): Record<Column, string | number | null> {
  const birth = birthFields(member, now);
  return {
    number: index + 1,
    fullName: fullName(member),
    firstName: member.first_name,
    lastName: member.last_name,
    lawyerLicenseNo: member.lawyer_license_no,
    birthDate: birth.date,
    birthDay: birth.day,
    birthMonth: birth.month,
    birthYearBe: birth.year,
    exactAge: birth.attained,
    displayAge: birth.annual,
    shirtNo: assignedNumber(member.shirt_number),
    nickname: member.nickname,
    publicDisplay: getMemberDisplayName(member),
    phone: member.phone,
    status: member.is_active ? "Active" : "Inactive",
    membershipType: member.membership_type,
    clubRole: member.club_role,
    jerseyName: detail?.jersey_name ?? null,
    lineup: label(!member.is_active ? "mr.inactivePool" : member.lineup_enabled ? "mr.inPool" : "mr.outPool"),
    referenceAge: tacticalAge(member.birth_year_be, referenceBE, currentBE),
    contactEmail: detail?.contact_email ?? null,
    createdAt: addedDate(member.created_at),
  };
}

function cell(value: string | number | null) {
  const text = String(value ?? "-");
  // CSV quoting alone does not stop a spreadsheet from interpreting a formula.
  const guard = text !== "-" && (/^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]/u.test(text) || /^[\t\r\n]/.test(text));
  return '"' + (guard ? "'" : "") + text.replaceAll('"', '""') + '"';
}

export function registerCsv(rows: RegisterMember[], selected: Column[], now: Date, label: Label,
  referenceBE = bangkokYearBE(now), details: ExportDetail[] = []) {
  // Both the chooser and CSV use the canonical column order, including after manual edits.
  const fields = columns.filter(([key]) => selected.includes(key));
  if (!fields.length || !rows.length || fields.length !== selected.length) throw new Error("Invalid register selection");
  const currentBE = bangkokYearBE(now);
  if (selected.includes("referenceAge") && !referenceYears(currentBE).includes(referenceBE)) {
    throw new Error("Invalid reference year");
  }
  const required = privateFields(selected);
  const byId = new Map(details.map(detail => [detail.id, detail]));
  if (required.length && (byId.size !== rows.length || details.length !== rows.length ||
      new Set(rows.map(row => row.id)).size !== rows.length)) {
    throw new Error("Incomplete export");
  }
  const lines = [fields.map(([key, name]) => cell(key === "referenceAge"
    ? label("mr.referenceHeader", { year: referenceBE }) : label(name))).join(",")];
  for (const [index,member] of rows.entries()) {
    const detail = byId.get(member.id);
    for (const field of required) {
      const value = detail?.[field];
      if (value !== null && typeof value !== "string") throw new Error("Missing export value");
    }
    const values = record(member, index, now, label, referenceBE, currentBE, detail);
    lines.push(fields.map(([key]) => cell(values[key])).join(","));
  }
  return "\uFEFF" + lines.join("\r\n");
}
