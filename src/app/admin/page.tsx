import { use } from "react";
import { getCopy } from "@/i18n/admin-server";
import Link from "next/link";
import { logoutAdmin } from "./actions";

const modules = [
  {
    title: "Competition Workspace",
    href: "/admin/competitions",
    status: "Open competitions",
    description: "Open a competition to review its overview, teams, matches, and public page.",
  },
  { title: "Manage Teams", href: "/admin/teams", status: "Open module" },
  { title: "Manage Members", href: "/admin/members", status: "Open module" },
  { title: "Club Finance", href: "/admin/finance", status: "สมุดรับ–จ่ายเงินชมรม" },
  { title: "Manage Gallery", href: "/admin/gallery", status: "Open module" },
  { title: "Manage Sponsors", href: "/admin/sponsors", status: "Open module" },
  { title: "Website Analytics", href: "/admin/analytics", status: "Open dashboard", description: "Anonymous traffic, competition interest, and sponsor-click summaries." },
];

export default function AdminDashboardPage() {
  const tr = use(getCopy());
  return (
    <main className="min-h-screen overflow-x-auto bg-[#f6f2ea] text-[#061426]">
      <section className="bg-[radial-gradient(circle_at_top_right,rgba(216,173,69,0.16),transparent_34%),linear-gradient(135deg,#061426,#091f39)] px-4 py-12 text-white sm:px-6 lg:px-10">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.24em] text-[#d8ad45]">
              KSW L.C.
            </p>
            <h1 className="mt-3 text-4xl font-black tracking-tight">{tr("KSW Admin")}</h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
              {tr("Website and league management dashboard")}
            </p>
          </div>
          <form action={logoutAdmin}>
            <button
              className="inline-flex items-center justify-center rounded-md border border-[#d8ad45]/50 bg-white/[0.03] px-5 py-3 text-sm font-black text-[#f4d58a] transition-colors hover:bg-[#d8ad45]/10"
              type="submit"
            >
              {tr("Logout")}
            </button>
          </form>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-7xl gap-4 px-4 py-10 sm:px-6 md:grid-cols-2 lg:px-10">
        {modules.map((module) => (
          <article className="min-w-0 rounded-lg border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/10" key={module.title}>
            <div className="mb-4 h-0.5 w-12 rounded-full bg-[#d8ad45]" />
            <h2 className="text-2xl font-black text-[#061426]">{tr(module.title)}</h2>
            {typeof module.description === "string" ? (
              <p className="mt-3 text-sm font-semibold leading-6 text-slate-600">{tr(module.description)}</p>
            ) : null}
            {module.href ? (
              <Link
                className="mt-4 inline-flex rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] transition-colors hover:bg-[#091f39]"
                href={module.href}
              >
                {tr(module.status)}
              </Link>
            ) : (
              <p className="mt-3 text-sm font-semibold text-slate-600">{tr(module.status)}</p>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}
