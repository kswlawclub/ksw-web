"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { FacebookIcon } from "@/components/facebook-icon";
import { memberNavigation } from "@/lib/member-navigation";

const navItems = [
  ["Home", "/"],
  ["Team", "/team"],
  ["Gallery", "/gallery"],
  ["Partners", "/partners"],
  ["Tactics Board", "/lineup-builder"],
  ["KSW Chronicle", "/competitions"],
];
const facebookUrl = "https://web.facebook.com/KlongSamWaLawyers";

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [access, setAccess] = useState({admin:false, member:false, finance:false, enabled:false});
  const visibleNavItems = useMemo(
    () => [...navItems, ...memberNavigation(access)],
    [access],
  );

  useEffect(() => {
    let active = true;
    let generation = 0;

    async function checkAdminSession() {
      const run = ++generation;
      try {
        const response = await fetch("/api/admin/session", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Admin session check failed.");
        }

        const data = (await response.json()) as { authenticated?: boolean; member?: boolean; finance?: boolean; memberAccessEnabled?:boolean };

        if (active && run === generation) {
          setAccess({admin:data.authenticated === true, member:data.member === true, finance:data.finance === true, enabled:data.memberAccessEnabled === true});
        }
      } catch {
        if (active && run === generation) {
          setAccess({admin:false, member:false, finance:false, enabled:false});
        }
      }
    }

    void checkAdminSession();
    window.addEventListener("focus", checkAdminSession);
    window.addEventListener("pageshow", checkAdminSession);
    window.addEventListener("ksw-access-change", checkAdminSession);

    return () => {
      active = false;
      window.removeEventListener("focus", checkAdminSession);
      window.removeEventListener("pageshow", checkAdminSession);
      window.removeEventListener("ksw-access-change", checkAdminSession);
    };
  }, [pathname]);

  const isActive = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(href));

  return (
    <header className="sticky top-0 z-50 border-b border-[#d8ad45]/20 bg-[radial-gradient(circle_at_top_right,rgba(216,173,69,0.16),transparent_34%),linear-gradient(135deg,#061426,#091f39)] text-white shadow-lg shadow-black/20">
      <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <Link className="flex items-center gap-3" href="/" onClick={() => setOpen(false)}>
          <span className="flex size-12 items-center justify-center drop-shadow-[0_10px_24px_rgba(216,173,69,0.18)]">
            <img alt="KSW L.C. logo" className="max-h-full max-w-full object-contain" src="/team-logos/ksw-lc.png" />
          </span>
          <span className="text-sm font-black tracking-wide text-[#f4d58a]">KSW L.C.</span>
        </Link>

        <nav className="hidden items-center gap-1 xl:flex">
          {visibleNavItems.map(([label, href]) => (
            <Link
              className={`rounded-md px-3 py-2 text-sm font-bold transition-colors ${
                isActive(href)
                  ? "bg-[#d8ad45]/15 text-[#f4d58a]"
                  : "text-slate-200 hover:bg-white/10 hover:text-white"
              }`}
              href={href}
              prefetch={["/club-finance","/member","/admin"].includes(href) ? false : undefined}
              key={href}
            >
              {label}
            </Link>
          ))}
        </nav>

        <button
          aria-expanded={open}
          aria-label="Toggle navigation"
          className="inline-flex size-10 items-center justify-center rounded-md border border-[#d8ad45]/35 text-[#f4d58a] xl:hidden"
          onClick={() => setOpen((value) => !value)}
          type="button"
        >
          <span className="grid gap-1">
            <span className={`block h-0.5 w-5 bg-current transition-transform ${open ? "translate-y-1.5 rotate-45" : ""}`} />
            <span className={`block h-0.5 w-5 bg-current transition-opacity ${open ? "opacity-0" : ""}`} />
            <span className={`block h-0.5 w-5 bg-current transition-transform ${open ? "-translate-y-1.5 -rotate-45" : ""}`} />
          </span>
        </button>
      </div>

      {open ? (
        <nav className="border-t border-[#d8ad45]/15 px-4 pb-4 xl:hidden">
          <div className="mx-auto grid w-full max-w-7xl gap-2 pt-3">
            {visibleNavItems.map(([label, href]) => (
              <Link
                className={`rounded-md px-3 py-3 text-sm font-bold transition-colors ${
                  isActive(href)
                    ? "bg-[#d8ad45]/15 text-[#f4d58a]"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
                href={href}
                prefetch={["/club-finance","/member","/admin"].includes(href) ? false : undefined}
                key={href}
                onClick={() => setOpen(false)}
              >
                {label}
              </Link>
            ))}
            <a
              className="mt-2 inline-flex items-center gap-2 rounded-md border border-[#d8ad45]/25 px-3 py-3 text-sm font-black text-[#f4d58a] transition-colors hover:bg-white/10 hover:text-white"
              href={facebookUrl}
              onClick={() => setOpen(false)}
              rel="noopener noreferrer"
              target="_blank"
            >
              <FacebookIcon className="size-4" />
              KSW Facebook
            </a>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
