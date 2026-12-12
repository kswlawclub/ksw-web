"use client";

import { Check, ChevronDown, Globe, LoaderCircle } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { LanguageFlag } from "./language-flag";
import type { Locale, Scope } from "./locale";
import { saveLanguage } from "./save-language";

const languages = {
  th: { short: "TH", name: "ภาษาไทย", heading: "เลือกภาษา", busy: "กำลังเปลี่ยนภาษา", error: "เปลี่ยนภาษาไม่สำเร็จ กรุณาลองอีกครั้ง" },
  en: { short: "EN", name: "English", heading: "Select language", busy: "Changing language", error: "Could not change language. Please try again." },
  "zh-Hans": { short: "中文", name: "简体中文", heading: "选择语言", busy: "正在切换语言", error: "未能切换语言，请重试。" },
} as const;
const choices: Record<Scope, Locale[]> = { public: ["th", "en", "zh-Hans"], admin: ["th", "en"] };

export function LanguageMenu({ scope, locale }: { scope: Scope; locale: Locale }) {
  const options = choices[scope], copy = languages[locale];
  const id = useId(), root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState(false), [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  useLayoutEffect(() => {
    if (open) items.current[options.indexOf(locale)]?.focus({ preventScroll: true });
  }, [open, options, locale]);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function dismiss() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function select(next: Locale) {
    if (pending) return;
    dismiss();
    setFailed(false);
    if (next !== locale) start(async () => {
      try { await saveLanguage(scope, next); }
      catch { setFailed(true); }
    });
  }

  function navigate(event: KeyboardEvent, index: number) {
    const next = { ArrowDown: (index + 1) % options.length, ArrowUp: (index + options.length - 1) % options.length,
      Home: 0, End: options.length - 1 }[event.key];
    if (next !== undefined) { event.preventDefault(); items.current[next]?.focus(); }
  }

  return <div ref={root} className="relative shrink-0" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  }} onKeyDown={e => {
    if (open && e.key === "Escape") { e.preventDefault(); dismiss(); }
  }}>
    <button ref={trigger} type="button" aria-label={copy.heading + ": " + copy.name} aria-haspopup="menu"
      aria-expanded={open} aria-controls={open ? id : undefined} aria-disabled={pending} aria-busy={pending}
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded px-2 text-sm font-semibold text-[#f4d58a] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4d58a]"
      onClick={() => { if (!pending) { setFailed(false); setOpen(!open); } }}
      onKeyDown={e => { if (!pending && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); setOpen(true); } }}>
      <LanguageFlag locale={locale} /><span>{copy.short}</span>
      {pending ? <LoaderCircle size={14} aria-hidden="true" className="motion-safe:animate-spin" />
        : <ChevronDown size={14} aria-hidden="true" className={open ? "rotate-180" : undefined} />}
    </button>
    <span className="sr-only" role="status">{pending ? copy.busy : ""}</span>
    {failed && <span role="alert" className="absolute right-0 top-full z-10 w-48 rounded border border-amber-300/40 bg-[#10263c] p-3 text-sm font-normal text-white shadow-lg">{copy.error}</span>}
    {open && <div className="absolute right-0 top-full z-20 mt-1 w-48 max-w-[calc(100vw-4.5rem)] rounded-md border border-[#d8ad45]/40 bg-[#0c2035] p-1.5 text-white shadow-lg">
      <div id={id + '-heading'} className="flex items-center gap-2 border-b border-white/10 px-2 pb-2 pt-1.5 text-xs font-semibold uppercase text-[#f4d58a]">
        <Globe size={14} aria-hidden="true" />{copy.heading}<span className="ml-auto tabular-nums">{options.length}</span>
      </div>
      <div id={id} role="menu" aria-labelledby={id + '-heading'} className="pt-1">
        {options.map((value, i) => <button key={value} type="button" role="menuitemradio" aria-checked={value === locale}
          ref={el => { items.current[i] = el; }} lang={value} tabIndex={-1}
          className="flex min-h-11 w-full items-center gap-3 rounded px-2 text-left text-sm font-semibold hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#f4d58a]"
          onClick={() => select(value)} onKeyDown={e => navigate(e, i)}>
          <LanguageFlag locale={value} />{languages[value].name}
          {locale === value && <Check aria-hidden="true" size={15} className="ml-auto text-[#f4d58a]" />}
        </button>)}
      </div>
    </div>}
  </div>;
}
