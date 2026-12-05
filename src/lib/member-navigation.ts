export function memberNavigation(access:{admin:boolean;member:boolean;finance:boolean;enabled:boolean}) {
  const header: [string,string][] = [];
  if (access.admin || (access.enabled && access.member && access.finance)) header.push(["Club Finance","/club-finance"]);
  if (access.admin) header.push(["Admin","/admin"]);
  if (access.enabled && access.member) header.push(["Member Hub","/member"]);
  const footerLabel = !access.enabled ? null : access.member ? "My Account" : "Member Access";
  return {header, footerLabel};
}
