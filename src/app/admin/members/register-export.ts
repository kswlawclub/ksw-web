import { getMemberDisplayName, type ClubMember } from "@/lib/club-members";
import { assignedNumber, birthFields, fullName } from "./member-register";

export const columns = [
  ["number", "No."], ["fullName", "Full Name"], ["firstName", "First Name"], ["lastName", "Last Name"],
  ["lawyerLicenseNo", "Lawyer License No."], ["birthDate", "Birth Date (B.E.)"], ["birthDay", "Birth Day"],
  ["birthMonth", "Birth Month"], ["birthYearBe", "Birth Year (B.E.)"], ["exactAge", "mr.attained"],
  ["displayAge", "mr.annual"], ["shirtNo", "Shirt No."], ["nickname", "Nickname"],
  ["publicDisplay", "Public Display"], ["phone", "Phone"], ["status", "Status"],
  ["membershipType", "ประเภทสมาชิก"], ["clubRole", "บทบาทในสโมสร"],
] as const;
export type Column = typeof columns[number][0];
export const standard: Column[] = [
  "number","fullName","lawyerLicenseNo","birthDate","displayAge","shirtNo","nickname","phone",
];

function record(member: ClubMember, index: number, now: Date): Record<Column, string | number | null> {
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
  };
}

function cell(value: string | number | null) {
  const text = String(value ?? "-");
  // CSV quoting alone does not stop a spreadsheet from interpreting a formula.
  const guard = text !== "-" && (/^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]/u.test(text) || /^[\t\r\n]/.test(text));
  return '"' + (guard ? "'" : "") + text.replaceAll('"', '""') + '"';
}

export function registerCsv(rows: ClubMember[], selected: Column[], now: Date, label: (key: string) => string) {
  const fields = columns.filter(([key]) => selected.includes(key));
  if (!fields.length || !rows.length) throw new Error("Empty register selection");
  const lines = [fields.map(([,key]) => cell(label(key))).join(",")];
  for (const [index,member] of rows.entries()) {
    const values = record(member, index, now);
    lines.push(fields.map(([key]) => cell(values[key])).join(","));
  }
  return "\uFEFF" + lines.join("\r\n");
}
