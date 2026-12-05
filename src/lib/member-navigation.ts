export function memberNavigation(access:{admin:boolean;member:boolean;finance:boolean;enabled:boolean}) {
  const links:string[][] = [];
  if (access.admin || access.finance) links.push(["Club Finance","/club-finance"]);
  if (access.admin) links.push(["Admin","/admin"]);
  if (access.enabled && (!access.admin || access.member))
    links.push([access.member ? "บัญชีสมาชิก" : "เข้าสู่ระบบสมาชิก","/member"]);
  return links;
}
