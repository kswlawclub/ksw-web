import { AnalyticsPageView } from "@/components/analytics-page-view";
import { GalleryGrid, type GalleryImage } from "@/components/gallery-grid";
import { PublicPageHeader } from "@/components/public-page-header";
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
  const galleryImages = await getGalleryImages();

  return (
    <main className={`${styles.surface} min-h-screen overflow-x-hidden bg-[#faf9f5] text-[#13283a]`}>
      <AnalyticsPageView eventTypes={["page_view", "gallery_view"]} />
      <PublicPageHeader eyebrow="KSW GALLERY" title="แกลเลอรีชมรม" description="ภาพการแข่งขัน กิจกรรมทีม และช่วงเวลานอกสนามของ KSW" />

      <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        {galleryImages === null ? (
          <p role="status" className="border-y border-[#dad6ca] py-8 text-center text-slate-600">
            เปิดแกลเลอรีไม่ได้ในขณะนี้ กรุณาลองใหม่ภายหลัง
          </p>
        ) : <GalleryGrid images={galleryImages} />}
      </section>
    </main>
  );
}
