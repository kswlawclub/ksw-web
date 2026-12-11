"use client";

import { useState } from "react";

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
  const [activeFilter, setActiveFilter] = useState("All");
  const [activeImage, setActiveImage] = useState<GalleryImage | null>(null);

  const filteredImages =
    activeFilter === "All"
      ? images
      : images.filter((image) => image.category === activeFilter);

  return (
    <>
      <div role="group" aria-label="หมวดหมู่ภาพ" className="flex gap-2 overflow-x-auto px-1 pb-2">
        {filters.map((filter) => (
          <button
            aria-pressed={activeFilter === filter}
            className={`min-h-11 shrink-0 rounded-md border px-3 py-2 text-sm font-semibold transition-colors ${
              activeFilter === filter
                ? "border-[#13283a] bg-[#13283a] text-white"
                : "border-[#d7d5ca] bg-white text-[#13283a] hover:border-[#a67d32]"
            }`}
            key={filter}
            onClick={() => setActiveFilter(filter)}
            type="button"
          >
            {filter}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredImages.length > 0 ? (
          filteredImages.map((image) => (
            <button
              className="group min-w-0 overflow-hidden rounded-md border border-[#dad6ca] bg-white text-left hover:border-[#a67d32]"
              key={image.fullSrc ?? image.src}
              onClick={() => setActiveImage(image)}
              type="button"
            >
              <div className="aspect-video overflow-hidden bg-[#edf0ea]">
                <img alt={image.title} className="size-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-[1.025]" src={image.src} />
              </div>
              <div className="min-h-18 p-3">
                <span className="text-xs font-semibold uppercase text-[#725826]">
                  {image.category}
                </span>
                <h3 className="mt-1 break-words text-base font-semibold text-[#13283a]">
                  {image.title}
                </h3>
              </div>
            </button>
          ))
        ) : (
          <div className="col-span-full border-y border-[#dad6ca] py-8 text-center text-slate-600">
            {activeFilter === "All" ? "ยังไม่มีภาพในแกลเลอรี" : "ยังไม่มีภาพในหมวดหมู่นี้"}
          </div>
        )}
      </div>

      {activeImage ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061426]/90 p-4 backdrop-blur"
          role="dialog"
          aria-modal="true"
        >
          <button
            aria-label="Close gallery image"
            className="absolute inset-0"
            onClick={() => setActiveImage(null)}
            type="button"
          />
          <div className="relative w-full max-w-5xl overflow-hidden rounded-lg border border-[#d8ad45]/30 bg-[#061426] shadow-2xl shadow-black/50">
            <button
              className="absolute right-3 top-3 z-10 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-[#061426]"
              onClick={() => setActiveImage(null)}
              type="button"
            >
              Close
            </button>
            <img
              alt={activeImage.title}
              className="max-h-[78vh] w-full object-contain"
              src={activeImage.fullSrc ?? activeImage.src}
            />
            <div className="border-t border-white/10 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d8ad45]">
                {activeImage.category}
              </p>
              <h2 className="mt-1 text-xl font-semibold text-white">{activeImage.title}</h2>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
