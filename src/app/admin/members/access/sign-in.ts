import { dateTimeFields } from "@/lib/bangkok-date-time";
import { getMemberDisplayName, type MembershipType } from "@/lib/club-members";

export type Grant = {
  id: string; revision: string; member_id: string | null; email: string;
  status: string; login_enabled: boolean; finance_read: boolean;
};
export type Member = { id: string; nickname: string; is_active: boolean; membership_type: MembershipType };
export type SignIn = { kind: "recorded"; at: string } | { kind: "unrecorded" | "unknown" | "excluded" };
export type AccessRow = Grant & { signIn: SignIn; cancelCandidate: boolean };
export const categories = ["recorded", "unrecorded", "unknown"] as const;
export type Category = typeof categories[number];

export function signInReport(rows: AccessRow[]) {
  const groups: Record<Category, AccessRow[]> = { recorded: [], unrecorded: [], unknown: [] };
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.signIn.kind === "excluded" || !row.member_id || seen.has(row.member_id)) continue;
    seen.add(row.member_id);
    groups[row.signIn.kind].push(row);
  }
  return { groups, total: seen.size };
}

export function bangkokTime(iso: string, en: boolean) {
  const { date, time } = dateTimeFields(iso, en);
  return date + " " + time;
}

export function signInLabel(kind: Category, en: boolean) {
  if (kind === "recorded") return en ? "Sign-in recorded" : "เคยเข้าสู่ระบบแล้ว";
  if (kind === "unrecorded") return en ? "No sign-in recorded" : "ยังไม่พบประวัติเข้าสู่ระบบ";
  return en ? "Unable to verify" : "ตรวจสอบไม่ได้";
}

export function signInSummary(report: ReturnType<typeof signInReport>, members: Member[], asOf: string, en: boolean) {
  const byId = new Map(members.map(m => [m.id, m]));
  const sections = categories.map(kind => {
    const rows = report.groups[kind];
    const names = rows.map((row, i) => {
      const member = byId.get(row.member_id!);
      const name = member?.nickname?.trim() ? getMemberDisplayName(member).replace(/\s+/g, " ") : "";
      // Never substitute a registry email/ID for a missing or unsafe display name.
      const display = name && !/@|https?:\/\//i.test(name) ? name : (en ? "Name unavailable" : "ไม่ระบุชื่อ");
      return (i + 1) + ". " + display;
    });
    return [signInLabel(kind, en) + " (" + rows.length + ")", ...names].join("\n");
  });
  return [
    (en ? "KSW • Member sign-ins" : "KSW • สรุปการเข้าสู่ระบบสมาชิก") + " (" + report.total + ")\n" +
      (en ? "As of " : "ข้อมูล ณ ") + bangkokTime(asOf, en) + (en ? " Bangkok time" : " น. เวลาไทย"),
    ...sections,
  ].join("\n\n");
}
