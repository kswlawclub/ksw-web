export const publicNavigation = [
  ["Home", "/"], ["Team", "/team"], ["Gallery", "/gallery"],
  ["Partners", "/partners"], ["KSW Chronicle", "/competitions"],
] as const;

export function memberNavigation(access:{admin:boolean;hub?:boolean;member:boolean;finance:boolean;tactical:boolean;enabled:boolean}) {
  const header: [string,string][] = [];
  if (access.enabled && access.member && access.hub) header.push(["Member Hub","/member/hub"]);
  if (access.admin || (access.enabled && access.member && access.tactical)) header.push(["Tactics Board","/lineup-builder"]);
  if (access.admin || (access.enabled && access.member && access.finance)) header.push(["Club Finance","/club-finance"]);
  if (access.admin) header.push(["Admin","/admin"]);
  const footerLabel = !access.enabled ? null : access.member ? "My Account" : "Member Access";
  return {header, footerLabel};
}
