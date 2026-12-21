/* eslint-disable @next/next/no-img-element -- Keep the existing image URLs and avoid runtime image transforms. */
import { use } from "react";
import { getCopy } from "@/i18n/public-server";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Images, Users } from "lucide-react";
import type { HomeGalleryPhoto } from "@/lib/home-gallery";
import { SignatureAlbum } from "./signature-album";
import styles from "./home-signature.module.css";

const shortcuts = [
  { href: "/gallery", label: "คลังภาพ", Icon: Images },
  { href: "/team", label: "สมาชิกชมรม", Icon: Users },
  { href: "/competitions", label: "บันทึกการแข่งขัน", Icon: BookOpen },
] as const;

export function SignatureOpening({ hero, children }: { hero?: HomeGalleryPhoto; children?: React.ReactNode }) {
  const tr = use(getCopy());
  return (
    <>
      <a className={styles.skip} href="#signature-title">{tr("ข้ามไปยังเนื้อหา")}</a>
      <section className={styles.hero} aria-labelledby="signature-title">
        {hero && <img className={styles.cover} src={hero.fullSrc} alt={hero.title} fetchPriority="high" />}
        <div className={`${styles.wrap} ${styles.heroInner}`}>
          <div className={styles.signature}>
            <img src="/team-logos/ksw-lc.webp" alt={tr("ตราสโมสร KSW L.C.")} width={88} height={88} />
            <div className={styles.signatureCopy}>
              <p className={styles.identity} lang="en">KSW L.C. <span>KHLONG SAM WA</span></p>
              <h1 id="signature-title" tabIndex={-1}>{tr("ชมรมทนายความคลองสามวา")}</h1>
              <p className={styles.motto} lang="en">Where lawyers play <em>beyond the courtroom.</em></p>
            </div>
          </div>
        </div>
      </section>
      <nav aria-label={tr("ทางลัดหน้าแรก")} className={styles.shortcuts}>
        <div className={styles.wrap}>
          {shortcuts.map(({ href, label, Icon }) => (
            <Link href={href} key={href} prefetch={false}>
              <Icon size={22} aria-hidden="true" />
              {tr(label)}
            </Link>
          ))}
        </div>
      </nav>
      {children}
      <section className={styles.wrap + " " + styles.intro} aria-labelledby="club-intro-title">
        <p className={styles.kicker}>{tr("THE CLUB")}</p>
        <div>
          <h2 id="club-intro-title">{tr("ฟุตบอล มิตรภาพ และเครือข่ายวิชาชีพ")}</h2>
          <p>{tr("ชุมชนฟุตบอลนักกฎหมายที่รวมการแข่งขัน มิตรภาพ และเครือข่ายวิชาชีพไว้ในสนามเดียวกัน")}</p>
          <Link className={styles.textLink} href="/partners">
            {tr("Partner With KSW")}<ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}

export function SignatureJournal({ photos }: { photos: HomeGalleryPhoto[] }) {
  const tr = use(getCopy());
  return (
    <section id="gallery" className={styles.journal} aria-labelledby="journal-title">
      <div className={styles.wrap}>
        <p className={styles.ruled}>{tr("CLUB JOURNAL")}</p>
        <div className={styles.journalHead}>
          <h2 id="journal-title" lang="en">Life <em>at</em> KSW</h2>
          <p>{tr("ภาพบรรยากาศการแข่งขัน มิตรภาพ และชีวิตของชมรมฟุตบอลนักกฎหมายคลองสามวา")}</p>
        </div>
        {photos.length > 0 && <SignatureAlbum photos={photos} />}
        <Link className={styles.textLink} href="/gallery" prefetch={false}>
          {tr("ดูแกลเลอรี")}<ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
