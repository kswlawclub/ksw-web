import { getCopy } from "@/i18n/public-server";
import Image from "next/image";
import { AnalyticsPageView } from "@/components/analytics-page-view";
import { GalleryGrid, type GalleryImage } from "@/components/gallery-grid";
import { selectEditorialPhoto } from "./editorial-photo";
import header from "./gallery-header.module.css";
import styles from "@/components/public-signature.module.css";
import { getSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const categoryLabels: Record<string, string> = {
  "team-photo": "Team Photo",
  matchday: "Matchday",
  "team-spirit": "Team Spirit",
  sideline: "Sideline",
  community: "Community",
  training: "Training",
  other: "Other",
};

type GalleryItemRow = {
  image_url: string | null;
  thumbnail_url: string | null;
  title: string | null;
  category: string | null;
};

async function getGalleryImages(): Promise<GalleryImage[] | null> {
  const supabase = getSupabase();

  if (!supabase) {
    return null;
  }

  const result = await supabase
    .from("gallery_items")
    .select("image_url, thumbnail_url, title, category")
    .eq("is_active", true)
    .order("sort_order", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (result.error) {
    console.error("public gallery query failed", result.error);
    return null;
  }

  return ((result.data ?? []) as GalleryItemRow[])
    .filter((item) => item.image_url && item.title)
    .map((item) => ({
      src: item.thumbnail_url || item.image_url || "",
      fullSrc: item.image_url ?? "",
      title: item.title ?? "KSW Gallery",
      category: categoryLabels[item.category ?? ""] ?? "Other",
    }));

}

export default async function GalleryPage() {
  const tr = await getCopy();
  const galleryImages = await getGalleryImages();
  const moment = selectEditorialPhoto(galleryImages ?? []);

  return (
    <main className={`${styles.surface} min-h-screen overflow-x-hidden bg-[#faf9f5] text-[#13283a]`}>
      <AnalyticsPageView eventTypes={["page_view", "gallery_view"]} />
      <header className={header.header}>
        <div className={moment ? `${header.inner} ${header.illustrated}` : header.inner}>
          <div className={header.copy}>
            <p className={header.kicker}>{tr("KSW GALLERY")}</p>
            <h1>{tr("แกลเลอรีชมรม")}</h1>
            <p className={header.intro}>{tr("ภาพการแข่งขัน กิจกรรมทีม และช่วงเวลานอกสนามของ KSW")}</p>
          </div>
          {moment && <figure className={header.moment}>
            <div className={header.frame}>
              <picture>
                <source media="(max-resolution: 1dppx)" srcSet={moment.src} />
                <Image alt="" fill unoptimized loading="lazy" src={moment.fullSrc || moment.src} />
              </picture>
            </div>
            <figcaption className={header.caption}><span>{tr("Featured Moment")}</span>{moment.title}</figcaption>
          </figure>}
        </div>
      </header>

      <section className="mx-auto w-full max-w-7xl px-4 pb-6 pt-2 sm:px-6 sm:pb-8 sm:pt-3 lg:px-10">
        {galleryImages === null ? (
          <p role="status" className="border-y border-[#dad6ca] py-8 text-center text-slate-600">
            {tr("เปิดแกลเลอรีไม่ได้ในขณะนี้ กรุณาลองใหม่ภายหลัง")}
          </p>
        ) : <GalleryGrid images={galleryImages} />}
      </section>
    </main>
  );
}
export async function generateMetadata() {
  const tr = await getCopy();
  return { title: tr("แกลเลอรีชมรม") + " | KSW L.C.", description: tr("ภาพการแข่งขัน กิจกรรมทีม และช่วงเวลานอกสนามของ KSW") };
}
