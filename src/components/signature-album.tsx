"use client";

/* eslint-disable @next/next/no-img-element -- Serve the existing public image bytes. */
import { useRef, useState } from "react";
import { ArrowDownRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import styles from "./home-signature.module.css";

const photos = [
  ["highlight-action.jpg", "ON THE PITCH", "จังหวะในสนาม", 5080, 3387],
  ["highlight-matchday.jpg", "TOUCHLINE", "เสียงจากข้างสนาม", 5568, 3712],
  ["highlight-celebration.jpg", "AFTER HOURS", "หลังเสียงนกหวีด", 1108, 1477],
  ["highlight-team-huddle.jpg", "TEAM SPIRIT", "รวมพลังก่อนลงสนาม", 1477, 1108],
] as const;

export function SignatureAlbum() {
  const [activeIndex, select] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const active = activeIndex === null ? undefined : photos[activeIndex];
  const shift = (direction: number) => select(
    (index) => index === null ? null : (index + direction + photos.length) % photos.length,
  );

  return (
    <>
      <div className={styles.stories}>
        {photos.slice(0, 3).map(([file, label, title, width, height], index) => (
          <button
            key={file}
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
              <img src={`/images/ksw-highlights/${file}`} alt="" width={width} height={height} loading="lazy" />
              {index === 0 && <span className={styles.folio} aria-hidden="true">01 / 03</span>}
            </span>
            <span className={styles.caption}><small lang="en">{label}</small><strong>{title}</strong></span>
            <ArrowDownRight size={20} aria-hidden="true" />
          </button>
        ))}
      </div>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-label="ภาพกิจกรรมชมรม"
        onClose={() => {
          select(null);
          trigger.current?.focus();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            shift(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <div className={styles.dialogBody}>
          <div className={styles.dialogHead}>
            <p lang="en">LIFE AT KSW</p>
            <button type="button" aria-label="ปิดภาพ" onClick={() => dialog.current?.close()}><X aria-hidden="true" /></button>
          </div>
          {active && (
            <img
              className={styles.enlarged}
              src={`/images/ksw-highlights/${active[0]}`}
              alt={active[2]}
              width={active[3]}
              height={active[4]}
            />
          )}
          <div className={styles.dialogHead}>
            {active && activeIndex !== null && <p aria-live="polite"><strong>{active[2]}</strong><br />{activeIndex + 1} / {photos.length}</p>}
            <span className={styles.arrows}>
              <button type="button" aria-label="ภาพก่อนหน้า" onClick={() => shift(-1)}><ChevronLeft aria-hidden="true" /></button>
              <button type="button" aria-label="ภาพถัดไป" onClick={() => shift(1)}><ChevronRight aria-hidden="true" /></button>
            </span>
          </div>
        </div>
      </dialog>
    </>
  );
}
