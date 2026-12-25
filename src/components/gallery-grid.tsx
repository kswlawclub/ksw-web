"use client";

import { useCopy } from "@/i18n/public-client";
import { useEffect, useRef, useState } from "react";

export type GalleryImage = {
  src: string;
  fullSrc?: string;
  title: string;
  category: string;
};

type GalleryGridProps = {
  images: GalleryImage[];
};

const filters = [
  "All",
  "Team Photo",
  "Matchday",
  "Team Spirit",
  "Sideline",
  "Community",
  "Training",
  "Other",
];

export function GalleryGrid({ images }: GalleryGridProps) {
  const tr = useCopy();
  const [activeFilter, setActiveFilter] = useState("All");
  const [activeImage, setActiveImage] = useState<GalleryImage | null>(null);

  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!activeImage) return;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    const trigger = opener.current;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
      trigger?.focus({ preventScroll: true });
    };
  }, [activeImage]);

  const filteredImages =
    activeFilter === "All"
      ? images
      : images.filter((image) => image.category === activeFilter);

  return (
    <>
      <div role="group" aria-label={tr("หมวดหมู่ภาพ")} className="flex gap-1 overflow-x-auto border-b border-[#d7d5ca]">
        {filters.map((filter) => (
          <button
            aria-pressed={activeFilter === filter}
            className={`min-h-11 min-w-11 shrink-0 border-b-2 px-3 text-sm transition-colors focus-visible:-outline-offset-2! ${
              activeFilter === filter
                ? "border-[#99712c] bg-[#efeada] font-semibold text-[#102c46]"
                : "border-transparent text-[#465663] hover:bg-[#efeee8] hover:text-[#102c46]"
            }`}
            key={filter}
            onClick={() => setActiveFilter(filter)}
            type="button"
          >
            {tr(filter)}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredImages.length > 0 ? (
          filteredImages.map((image, index) => (
            <button
              className="group min-w-0 overflow-hidden rounded-md border border-[#dad6ca] bg-white text-left hover:border-[#a67d32]"
              key={image.fullSrc ?? image.src}
              onClick={event => { opener.current = event.currentTarget; setActiveImage(image); }}
              type="button"
            >
              <div className="aspect-video overflow-hidden bg-[#edf0ea]">
                <img alt={image.title} className="size-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-[1.025]" decoding="async" loading={index < 3 ? "eager" : "lazy"} src={image.src} />
              </div>
              <div className="px-3 py-2.5">
                <span className="block text-xs leading-4 text-[#725826]">
                  {tr(image.category)}
                </span>
                <h3 className="mt-0.5 break-words text-base font-semibold leading-snug text-[#13283a]">
                  {image.title}
                </h3>
              </div>
            </button>
          ))
        ) : (
          <div className="col-span-full border-y border-[#dad6ca] py-8 text-center text-slate-600">
            {activeFilter === "All" ? tr("ยังไม่มีภาพในแกลเลอรี") : tr("ยังไม่มีภาพในหมวดหมู่นี้")}
          </div>
        )}
      </div>

      {activeImage ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061426]/90 p-4 backdrop-blur"
          aria-label={activeImage.title}
          onKeyDown={event => {
            if (event.key === "Escape") setActiveImage(null);
            if (event.key !== "Tab") return;
            const [close, content] = event.currentTarget.querySelectorAll<HTMLElement>("button:not([tabindex]), [tabindex='0']");
            if (event.shiftKey && event.target === close) { event.preventDefault(); content.focus(); }
            if (!event.shiftKey && event.target === content) { event.preventDefault(); close.focus(); }
          }}
          role="dialog"
          aria-modal="true"
        >
          <button
            aria-label={tr("Close gallery image")}
            tabIndex={-1}
            className="absolute inset-0"
            onClick={() => setActiveImage(null)}
            type="button"
          />
          <div className="relative w-full max-w-5xl overflow-hidden rounded-lg border border-[#d8ad45]/30 bg-[#061426] shadow-2xl shadow-black/50">
            <button
              autoFocus
              className="absolute right-3 top-3 z-10 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-[#061426]"
              onClick={() => setActiveImage(null)}
              type="button"
            >
              {tr("Close")}
            </button>
            <div tabIndex={0} className="max-h-[calc(100dvh-2.25rem)] overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
              <img
                alt={activeImage.title}
                className="max-h-[78dvh] w-full object-contain"
                src={activeImage.fullSrc ?? activeImage.src}
              />
              <div className="border-t border-white/10 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d8ad45]">
                  {tr(activeImage.category)}
                </p>
                <h2 className="mt-1 text-xl font-semibold text-white">{activeImage.title}</h2>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
