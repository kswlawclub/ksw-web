/* eslint-disable @next/next/no-img-element -- Keep the existing image URLs and avoid runtime image transforms. */
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Images, Users } from "lucide-react";
import { SignatureAlbum } from "./signature-album";
import styles from "./home-signature.module.css";

const shortcuts = [
  { href: "/gallery", label: "แกลเลอรี", Icon: Images },
  { href: "/team", label: "ทีมของเรา", Icon: Users },
  { href: "/competitions", label: "บันทึกการแข่งขัน", Icon: BookOpen },
] as const;

export function SignatureOpening({
  logoUrl,
  primaryHref,
  primaryLabel,
  children,
}: {
  logoUrl: string;
  primaryHref: string;
  primaryLabel: string;
  children: ReactNode;
}) {
  return (
    <>
      <a className={styles.skip} href="#signature-title">ข้ามไปยังเนื้อหา</a>
      <section className={styles.hero} aria-labelledby="signature-title">
        <img
          className={styles.cover}
          src="/images/ksw-highlights/hero-team-main.jpg"
          alt=""
          width={2048}
          height={1285}
          fetchPriority="high"
        />
        <div className={`${styles.wrap} ${styles.heroInner}`}>
          <div className={styles.signature}>
            <img src={logoUrl} alt="ตราสโมสร KSW L.C." width={88} height={88} />
            <span lang="en">KSW L.C.<br />KHLONG SAM WA</span>
          </div>
          <h1 id="signature-title" lang="th" tabIndex={-1}>ชมรมทนายความคลองสามวา</h1>
          <p className={styles.motto} lang="en">Where lawyers play <em>beyond the courtroom.</em></p>
        </div>
      </section>
      <nav aria-label="ทางลัดหน้าแรก" className={styles.shortcuts}>
        <div className={styles.wrap}>
          {shortcuts.map(({ href, label, Icon }) => (
            <Link href={href} key={href} prefetch={false}>
              <Icon size={22} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </div>
      </nav>
      <section className={styles.wrap + " " + styles.intro} aria-labelledby="club-intro-title">
        <p className={styles.kicker} lang="en">THE CLUB</p>
        <div>
          <h2 id="club-intro-title">ฟุตบอล มิตรภาพ และเครือข่ายวิชาชีพ</h2>
          <p>ชุมชนฟุตบอลนักกฎหมายที่รวมการแข่งขัน มิตรภาพ และเครือข่ายวิชาชีพไว้ในสนามเดียวกัน</p>
          {children}
          <div className={styles.introLinks}>
            <Link className={styles.textLink} href={primaryHref}>
              {primaryLabel}<ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <Link className={styles.textLink} href="/partners">
              Partner With KSW<ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export function SignatureJournal() {
  return (
    <section id="gallery" className={styles.journal} aria-labelledby="journal-title">
      <div className={styles.wrap}>
        <p className={styles.ruled} lang="en">CLUB JOURNAL</p>
        <div className={styles.journalHead}>
          <h2 id="journal-title" lang="en">Life <em>at</em> KSW</h2>
          <p>ภาพบรรยากาศการแข่งขัน มิตรภาพ และชีวิตของชมรมฟุตบอลนักกฎหมายคลองสามวา</p>
        </div>
        <SignatureAlbum />
        <Link className={styles.textLink} href="/gallery" prefetch={false}>
          ดูแกลเลอรี<ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
