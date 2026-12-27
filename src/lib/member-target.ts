export type CampaignTarget = { kind: "activity" | "poll"; id: string };
export type MemberTarget = { kind: "hub" } | CampaignTarget;
export const hubUnavailable = "/member?step=hub-unavailable";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// Only structured values in the authenticated envelope, never a next URL.
export function parseMemberTarget(input: unknown): MemberTarget | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const { kind, id } = input as Record<string, unknown>;
  const keys = Object.keys(input);
  if (kind === "hub" && keys.length === 1 && keys.includes("kind")) return { kind };
  if ((kind === "activity" || kind === "poll") && keys.length === 2 &&
      keys.includes("id") && keys.includes("kind") && typeof id === "string" && uuid.test(id)) {
    return { kind, id };
  }
  return null;
}

// Future campaign routes need an explicit availability/eligibility check.
// Foundation supplies none, so no live link can point at an unbuilt route.
export function memberTargetPath(input: MemberTarget, available?: (target: CampaignTarget) => boolean) {
  const target = parseMemberTarget(input);
  if (!target) return null;
  if (target.kind === "hub") return "/member/hub";
  if (available?.(target) !== true) return null;
  return target.kind === "activity" ? `/member/activities/${target.id}` : `/member/polls/${target.id}`;
}
