import { Activity, CalendarDays, BookOpen, Camera, ContactRound, Handshake, LayoutDashboard, ShieldCheck, Trophy, UsersRound, Wallet, type LucideIcon } from "lucide-react";

type Entry = { href: string; label: string; icon: LucideIcon };
type Module = Entry & { color: string; description: string; children?: Entry[] };

export const adminModules: Module[] = [
  { href: "/admin", label: "mc.overview", description: "", color: "#64748b", icon: LayoutDashboard },
  { href: "/admin/competitions", label: "mc.competitions", description: "mc.competitions.detail", color: "#B58B35", icon: Trophy },
  { href: "/admin/teams", label: "mc.teams", description: "mc.teams.detail", color: "#3679C5", icon: UsersRound },
  { href: "/admin/members", label: "mc.members", description: "mc.members.detail", color: "#168A88", icon: ContactRound, children: [
    { href: "/admin/members/registration", label: "mc.registration", icon: BookOpen },
    { href: "/admin/members/access", label: "mc.access", icon: ShieldCheck },
  ] },
  { href: "/admin/activities", label: "mc.activities", description: "", color: "#B16A35", icon: CalendarDays },
  { href: "/admin/finance", label: "mc.finance", description: "mc.finance.detail", color: "#25834E", icon: Wallet },
  { href: "/admin/sponsors", label: "mc.sponsors", description: "mc.sponsors.detail", color: "#9259B9", icon: Handshake },
  { href: "/admin/gallery", label: "mc.gallery", description: "mc.gallery.detail", color: "#C67A30", icon: Camera },
  { href: "/admin/analytics", label: "mc.analytics", description: "mc.analytics.detail", color: "#5960C5", icon: Activity },
];

export function adminContext(path: string) {
  return adminModules.find(m => path === m.href || (m.href !== "/admin" && path.startsWith(m.href + "/")) || m.children?.some(c => c.href === path));
}
