import { isMemberId } from "./club-members";

export const intakePath = "/member/email-registration";
export const intakeSharePath = "/email";
export const intakeApi = "/api/member/email-registration";
export const intakeOrigin = "https://kswlawyersclub.com";
export const intakeShareUrl = intakeOrigin + intakeSharePath;
export type RosterOption = { id: string; name: string };
export type IntakeRequest = {
  id: string; revision: string; member_id: string; email: string; created_at: string;
  state: "pending" | "reviewed";
  conflict: "inactive" | "registered" | "history" | "competing" | "different" | "disabled" | "unbound" | "matched" | null;
};

export function normalizeAddress(raw: string) {
  if (raw.length > 254 || /[^\x20-\x7e]/.test(raw)) return null;
  const email = raw.trim().toLowerCase();
  const [local, domain, extra] = email.split("@");
  if (extra !== undefined || !domain?.includes(".") || local.length > 64 ||
    !local.split(".").every(part => /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+$/.test(part)) ||
    !domain.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  return email;
}

export function parseIntake(body: string) {
  const fields = new URLSearchParams(body);
  const revision = fields.get("revision"), member = fields.get("member");
  const email = normalizeAddress(fields.get("email") ?? "");
  if (fields.size !== 3 || !isMemberId(revision) || !isMemberId(member) || !email) return null;
  return { p_revision: revision, p_member: member, p_email: email };
}
