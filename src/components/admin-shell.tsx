"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronRight, ExternalLink, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { logoutAdmin } from "@/app/admin/actions";
import { useCopy } from "@/i18n/admin-client";
import { LanguageSelector } from "@/i18n/document";
import { adminContext, adminModules } from "./admin-modules";

export function AdminShell({ children, activities }: { children: ReactNode; activities: boolean }) {
  const path = usePathname();
  const tr = useCopy();
  const login = path === "/admin/login";
  const current = adminContext(path);
  const sub = current?.children?.find(c => c.href === path);
  const dialog = useRef<HTMLDialogElement>(null);
  const [rail, setRail] = useState(false);
  useEffect(() => { dialog.current?.close(); }, [path]);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 960px)");
    const close = () => { if (desktop.matches) dialog.current?.close(); };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);

  const nav = (compact: boolean) => <nav aria-label={tr("mc.menu")} className="mc-nav">
    {adminModules.filter(m => activities || m.href !== "/admin/activities").map(m => <div key={m.href} style={{ "--accent": m.color } as CSSProperties}>
      <Link prefetch={false} href={m.href} className={current === m ? "selected" : ""} aria-current={m.href === path ? "page" : undefined}
        aria-label={tr(m.label)} title={tr(m.label)} onClick={() => dialog.current?.close()}>
        <m.icon aria-hidden size={19}/>{!compact && <span>{tr(m.label)}</span>}
      </Link>
      {current === m && m.children?.map(c => <Link prefetch={false} key={c.href} href={c.href} className="mc-sub"
        aria-current={path === c.href ? "page" : undefined} title={tr(c.label)} aria-label={tr(c.label)} onClick={() => dialog.current?.close()}>
        <c.icon aria-hidden size={15}/>{!compact && tr(c.label)}
      </Link>)}
    </div>)}
  </nav>;
  const brand = <div className="mc-brand"><Image unoptimized src="/team-logos/ksw-lc.png" alt="" width={34} height={42}/><b>KSW L.C.</b></div>;
  const detail = sub?.label ?? (current && path !== current.href ? "Open Workspace" : "");
  return <div className={"admin-center" + (rail ? " mc-rail" : "") + (login ? " mc-login" : "")} style={{ "--accent": current?.color ?? "#64748b" } as CSSProperties}>
    {!login && <aside className="mc-side">{brand}{nav(rail)}
      <button className="mc-collapse" type="button" onClick={() => setRail(!rail)} aria-label={tr(rail ? "mc.expand" : "mc.collapse")} title={tr(rail ? "mc.expand" : "mc.collapse")}>
        {rail ? <PanelLeftOpen size={19}/> : <><PanelLeftClose size={19}/>{tr("mc.collapse")}</>}
      </button>
    </aside>}
    <div className="mc-work">
      <header className="mc-top">
        {!login && <button className="mc-menu" aria-label={tr("mc.menu")} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()} type="button"><Menu size={20}/></button>}
        {login ? brand : <nav className="mc-crumb" aria-label={tr("mc.context")}>
          <Link href="/admin">KSW</Link><ChevronRight size={13}/>
          {detail && current ? <><Link href={current.href}>{tr(current.label)}</Link><ChevronRight size={13}/><span>{tr(detail)}</span></> : <span>{tr(current?.label ?? "mc.internal")}</span>}
        </nav>}
        <div className="mc-tools"><LanguageSelector/>
          <Link href="/" aria-label={tr("mc.website")} title={tr("mc.website")}><ExternalLink size={17}/><span>{tr("mc.website")}</span></Link>
          {!login && <form action={logoutAdmin}><button aria-label={tr("Logout")} title={tr("Logout")}><LogOut size={17}/><span>{tr("Logout")}</span></button></form>}
        </div>
      </header>
      {children}
    </div>
    {!login && <dialog className="mc-drawer" ref={dialog} aria-label={tr("mc.menu")} onClick={e => { if (e.target === dialog.current && e.clientX >= dialog.current.getBoundingClientRect().right) dialog.current.close(); }}>
      <div className="mc-drawer-head">{brand}<button type="button" aria-label={tr("mc.close")} onClick={() => dialog.current?.close()}><X size={20}/></button></div>{nav(false)}
    </dialog>}
  </div>;
}
