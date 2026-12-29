import { useCopy } from "@/i18n/admin-client";
import { getMemberDisplayName } from "@/lib/club-members";
import type { RegisterMember } from "./lineup-actions";

export type LineupControl = {
  pending: string | null;
  disabled: boolean;
  change: (member: RegisterMember, button: HTMLButtonElement) => Promise<void>;
};

export function LineupSwitch({member, control}: {member: RegisterMember; control: LineupControl}) {
  const tr = useCopy();
  const pending = control.pending === member.id;
  const blocked = control.disabled || !member.is_active;
  return <button type="button" className="mr-switch" role="switch"
    aria-label={tr("mr.poolSwitch", {name: getMemberDisplayName(member)})}
    aria-checked={member.lineup_enabled} aria-busy={pending} aria-disabled={blocked}
    onClick={e => { if (!blocked) void control.change(member, e.currentTarget); }}>
    <span className="mr-track" aria-hidden="true"/>
    <span aria-live="polite">{tr(pending ? "Saving..." : member.lineup_enabled ? "mr.inPool" : "mr.outPool")}</span>
  </button>;
}
