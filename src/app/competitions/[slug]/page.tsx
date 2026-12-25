import { getCopy } from "@/i18n/public-server";
import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { AnalyticsPageView } from "@/components/analytics-page-view";
import { CompetitionDetailPage } from "@/components/competition-detail-page";
import {
  loadCompetitionBySlug,
  loadCompetitionDetailData,
  text,
} from "@/lib/competition-data";
import { competitionShareUrl, shareOrigin } from "@/lib/competition-share";
import { loadPublicCupV2Data } from "@/lib/public-cup-v2-loader";
import { loadPublicCompetitionGroupData } from "@/lib/public-competition-group-loader";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type PageProps = {
  params: Promise<{ slug: string }>;
};

// React deduplicates metadata and page reads only within this server render.
const getPublishedCompetition = cache((slug: string) => loadCompetitionBySlug(slug));

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const tr = await getCopy();
  const { slug } = await params;
  const competition = await getPublishedCompetition(slug);

  if (!competition) {
    return {
      title: tr("ไม่พบรายการแข่งขัน") + " | KSW L.C.",
    };
  }

  const name = text(competition, ["name"], tr("การแข่งขัน"));
  const url = competitionShareUrl(slug);
  const isLawyersCup = slug === "lawyers-cup-28-general";
  const schedule = "8–10 ม.ค. 2570 · 36 ทีม · 8 กลุ่ม · 80 นัด";
  const description = isLawyersCup
    ? `${schedule} ติดตามโปรแกรม ผลการแข่งขัน ตารางคะแนน และสายแข่งขันทุกทีมกับ KSW Competition Center`
    : text(
        competition,
        ["short_description", "description"],
        tr("รวบรวมฤดูกาล ผลการแข่งขัน และช่วงเวลาสำคัญของชมรม"),
      );
  const image = {
    url: shareOrigin + (isLawyersCup
      ? "/share/lawyers-cup-28-general-v1.png"
      : "/share/ksw-competition-center-v1.png"),
    alt: isLawyersCup ? `${name} · ${schedule}` : "KSW Competition Center",
  };

  return {
    title: `${name} | KSW L.C.`,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: "KSW Competition Center",
      url,
      title: name,
      description,
      images: [{ ...image, type: "image/png", width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", title: name, description, images: [image] },
  };
}

export default async function CompetitionPage({ params }: PageProps) {
  const { slug } = await params;
  const competition = await getPublishedCompetition(slug);

  if (!competition) {
    notFound();
  }

  const [data, publicCupV2, publicCupGroupData] = await Promise.all([
    loadCompetitionDetailData(competition),
    loadPublicCupV2Data(competition),
    loadPublicCompetitionGroupData(competition),
  ]);

  return <><AnalyticsPageView competitionId={text(competition, ["id"], "")} eventTypes={["page_view", "competition_view"]} /><CompetitionDetailPage data={{ ...data, publicCupGroupData, publicCupV2 }} /></>;
}
