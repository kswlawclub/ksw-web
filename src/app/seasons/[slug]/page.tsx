import { loadPublishedDetail } from "@/lib/public-competition-detail";
import { getCopy } from "@/i18n/public-server";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { CompetitionDetailPage } from "@/components/competition-detail-page";
import {
  legacySeasonSlug,
  loadLegacySeasonCompetition,
  text,
} from "@/lib/competition-data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getCopy();
  return { title: tr("ผลการแข่งขันและตารางคะแนนลีกทนายไทย ฤดูกาลที่ 6") + " | KSW L.C.", description: tr("รวบรวมฤดูกาล ผลการแข่งขัน และช่วงเวลาสำคัญของชมรม") };
}

export default async function LegacySeasonArchivePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  if (slug !== legacySeasonSlug) {
    notFound();
  }

  const competition = await loadLegacySeasonCompetition();

  if (!competition) {
    notFound();
  }

  const canonicalSlug = text(competition, ["slug"], "");

  if (canonicalSlug) {
    permanentRedirect(`/competitions/${canonicalSlug}`);
  }

  const data = await loadPublishedDetail(competition);

  return <CompetitionDetailPage data={data} />;
}
