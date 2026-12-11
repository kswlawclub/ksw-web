"use client";

/* eslint-disable @next/next/no-img-element -- Serve the Gallery's existing full and thumbnail variants. */
import { useCopy } from "@/i18n/public-client";
import { useRef, useState } from "react";
import { ArrowDownRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import type { HomeGalleryPhoto } from "@/lib/home-gallery";
import styles from "./home-signature.module.css";

export function SignatureAlbum({ photos }: { photos: HomeGalleryPhoto[] }) {
  const tr = useCopy();
  const [activeIndex, select] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const active = activeIndex === null ? undefined : photos[activeIndex];
  const shift = (direction: number) => select(
    (index) => index === null ? null : (index + direction + photos.length) % photos.length,
  );

  return (
    <>
      <div className={styles.stories} data-photo-count={photos.length}>
        {photos.map(({ id, category, title, thumbnailSrc }, index) => (
          <button
            key={id}
            className={styles.story}
            type="button"
            aria-haspopup="dialog"
            onClick={(event) => {
              trigger.current = event.currentTarget;
              select(index);
              dialog.current?.showModal();
              dialog.current?.querySelector("button")?.focus();
            }}
          >
            <span className={styles.frame}>
              <img src={thumbnailSrc} alt="" loading="lazy" />
              {index === 0 && <span className={styles.folio} aria-hidden="true">01 / {String(photos.length).padStart(2, "0")}</span>}
            </span>
            <span className={styles.caption}>
              {category && <small lang="en">{category.replaceAll("-", " ")}</small>}
              <strong>{title}</strong>
            </span>
            <ArrowDownRight size={20} aria-hidden="true" />
          </button>
        ))}
      </div>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-label={tr("ภาพกิจกรรมชมรม")}
        onClose={() => {
          select(null);
          trigger.current?.focus();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        onKeyDown={(event) => {
          if (photos.length > 1 && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
            event.preventDefault();
            shift(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <div className={styles.dialogBody}>
          <div className={styles.dialogHead}>
            <p lang="en">LIFE AT KSW</p>
            <button type="button" aria-label={tr("ปิดภาพ")} onClick={() => dialog.current?.close()}><X aria-hidden="true" /></button>
          </div>
          {active && (
            <img
              className={styles.enlarged}
              src={active.fullSrc}
              alt={active.title}
            />
          )}
          <div className={styles.dialogHead}>
            {active && activeIndex !== null && <p aria-live="polite"><strong>{active.title}</strong><br />{activeIndex + 1} / {photos.length}</p>}
            {photos.length > 1 && <span className={styles.arrows}>
              <button type="button" aria-label={tr("ภาพก่อนหน้า")} onClick={() => shift(-1)}><ChevronLeft aria-hidden="true" /></button>
              <button type="button" aria-label={tr("ภาพถัดไป")} onClick={() => shift(1)}><ChevronRight aria-hidden="true" /></button>
            </span>}
          </div>
        </div>
      </dialog>
    </>
  );
}
