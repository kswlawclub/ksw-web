import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { CSSProperties } from "react";
import { adminModules } from "@/components/admin-modules";
import { AdminPageHeading } from "@/components/admin-page-heading";
import { getCopy } from "@/i18n/admin-server";

export default async function AdminDashboardPage() {
  const tr = await getCopy();
  return <main className="mc-page"><AdminPageHeading title={tr("mc.dashboard")}/>
    <section aria-label={tr("mc.modules")} className="mc-modules">
      {adminModules.slice(1).map(m => <Link prefetch={false} href={m.href} className="mc-module" key={m.href} style={{ "--accent": m.color } as CSSProperties}>
        <div className="mc-module-mark"><m.icon size={23} aria-hidden/></div>
        <div><h2>{tr(m.label)}</h2><p>{tr(m.description)}</p></div><ArrowUpRight className="mc-arrow" size={17} aria-hidden/>
      </Link>)}
    </section></main>;
}
