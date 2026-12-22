"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useCopy } from "@/i18n/public-client";
import { bangkokDay } from "@/lib/competition-announcement";
import css from "./home-signature.module.css";

export function CompetitionAnnouncement({ eventId, day, children }: {
  eventId: string; day: string; children: ReactNode;
}) {
  const tr = useCopy();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node || !node.showModal) return;
    const key = "ksw:announcement:" + eventId;
    function show() {
      if (!node || node.open) return;
      if (bangkokDay(Date.now()) !== day || document.visibilityState === "hidden") return;
      try {
        if (localStorage.getItem(key) === day) return;
        localStorage.setItem(key, day);
      } catch { return; }
      node.showModal();
    }
    const frame = requestAnimationFrame(show);
    document.addEventListener("visibilitychange", show);
    const close = () => node.close();
    window.addEventListener("pagehide", close);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", show);
      window.removeEventListener("pagehide", close);
      close();
    };
  }, [eventId, day]);

  return <dialog ref={dialog} className={css.poster} aria-labelledby="announcement-title"
    onClose={() => {
      if (document.activeElement === document.body) document.getElementById("signature-title")?.focus({ preventScroll: true });
    }}
    onClick={e => {
      if (e.target === e.currentTarget || (e.target as Element).closest("a")) e.currentTarget.close();
    }}
    onKeyDown={e => {
      if (e.key !== "Tab") return;
      const controls = e.currentTarget.querySelectorAll<HTMLElement>("button, a[href]");
      const first = controls[0], last = controls[controls.length - 1];
      if (e.shiftKey && e.target === first) { e.preventDefault(); last.focus(); }
      if (!e.shiftKey && e.target === last) { e.preventDefault(); first.focus(); }
    }}>
    <div className={css.posterBody}>
      <button className={css.closePoster} type="button" aria-label={tr("ปิด")} onClick={() => dialog.current?.close()}>
        <X size={20}/>
      </button>
      {children}
      <button className={css.later} type="button" onClick={() => dialog.current?.close()}>{tr("ไว้ภายหลัง")}</button>
    </div>
  </dialog>;
}
