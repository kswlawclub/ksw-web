/* eslint-disable @next/next/no-img-element */

import { getCopy } from "@/i18n/public-server";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AnalyticsPageView } from "@/components/analytics-page-view";
import { AnalyticsSponsorLink } from "@/components/analytics-sponsor-link";
import { SignatureJournal, SignatureOpening } from "@/components/home-signature";
import signatureStyles from "@/components/home-signature.module.css";
import { selectHomeGallery, type HomeGalleryRow } from "@/lib/home-gallery";
import { shareOrigin } from "@/lib/competition-share";
import { CompetitionSpotlight } from "@/components/home-competition-spotlight";
import { getSupabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Row = Record<string, unknown>;

function text(row: Row | undefined, keys: string[], fallback = "") {
  if (!row) {
    return fallback;
  }

  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) {
      return value;
    }
    if (typeof value === "number") {
      return String(value);
    }
  }

  return fallback;
}

function isString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

function sponsorTierGroup(sponsor: Row | undefined) {
  const tier = text(sponsor, ["tier"], "").toLowerCase();

  if (tier === "main") {
    return "main";
  }

  if (["official", "partner", "matchday"].includes(tier)) {
    return "official";
  }

  return "supporter";
}

function sponsorTierPriority(sponsor: Row) {
  const group = sponsorTierGroup(sponsor);

  if (group === "main") return 0;
  if (group === "official") return 1;
  return 2;
}

function sponsorSortOrder(sponsor: Row) {
  const value = sponsor.sort_order;

  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string" && value.trim() && !Number.isNaN(Number(value))) {
    return Number(value);
  }

  return Number.MAX_SAFE_INTEGER;
}

function isActiveSponsor(sponsor: Row) {
  return sponsor.is_active === true;
}

function sortSponsorsForWall(sponsors: Row[]) {
  return sponsors
    .filter(isActiveSponsor)
    .sort((a, b) => {
      const tierDiff = sponsorTierPriority(a) - sponsorTierPriority(b);
      if (tierDiff) return tierDiff;

      const orderDiff = sponsorSortOrder(a) - sponsorSortOrder(b);
      if (orderDiff) return orderDiff;

      return text(a, ["name"], "").localeCompare(text(b, ["name"], ""));
    });
}

function groupSponsorsByTier(sponsors: Row[]) {
  const sortedSponsors = sortSponsorsForWall(sponsors);

  return {
    main: sortedSponsors.filter((sponsor) => sponsorTierGroup(sponsor) === "main"),
    official: sortedSponsors.filter((sponsor) => sponsorTierGroup(sponsor) === "official"),
    supporter: sortedSponsors.filter((sponsor) => sponsorTierGroup(sponsor) === "supporter"),
  };
}

function sponsorSlots(sponsors: Row[], minimumSlots: number) {
  const numericSlots = sponsors
    .map(sponsorSortOrder)
    .filter((slot) => Number.isInteger(slot) && slot > 0 && slot < Number.MAX_SAFE_INTEGER);
  const totalSlots = Math.max(minimumSlots, ...numericSlots, sponsors.length);
  const slots: Array<Row | undefined> = Array.from({ length: totalSlots }, () => undefined);
  const unslottedSponsors: Row[] = [];

  sponsors.forEach((sponsor) => {
    const slotNumber = sponsorSortOrder(sponsor);

    if (Number.isInteger(slotNumber) && slotNumber > 0 && slotNumber < Number.MAX_SAFE_INTEGER) {
      const slotIndex = slotNumber - 1;

      if (!slots[slotIndex]) {
        slots[slotIndex] = sponsor;
        return;
      }
    }

    unslottedSponsors.push(sponsor);
  });

  unslottedSponsors.forEach((sponsor) => {
    const emptySlotIndex = slots.findIndex((slot) => !slot);

    if (emptySlotIndex >= 0) {
      slots[emptySlotIndex] = sponsor;
    } else {
      slots.push(sponsor);
    }
  });

  return slots;
}

async function loadHomeSponsors(): Promise<Row[]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("sponsors")
    .select("id, name, logo_url, website_url, tier, sort_order, is_active")
    .order("sort_order", { ascending: true, nullsFirst: false });

  if (error) {
    console.error("Home sponsor query failed", { code: error.code });
    return [];
  }
  return data ?? [];
}

async function loadHomeGallery() {
  const supabase = getSupabase();
  if (!supabase) return selectHomeGallery([]);

  const { data, error } = await supabase
    .from("gallery_items")
    .select("id, title, category, image_url, thumbnail_url, is_active, is_featured")
    .eq("is_active", true)
    .eq("is_featured", true)
    .order("sort_order", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: true });

  if (error) {
    console.error("Home featured gallery query failed", { code: error.code });
    return selectHomeGallery([]);
  }
  return selectHomeGallery((data ?? []) as HomeGalleryRow[]);
}

export default async function Home() {
  const tr = await getCopy();
  const [sponsors, { hero, journal }, spotlight] = await Promise.all([loadHomeSponsors(), loadHomeGallery(), CompetitionSpotlight()]);
  const sponsorGroups = groupSponsorsByTier(sponsors);
  const sponsorSections = [
    {
      key: "main",
      label: "Main Partner",
      items: sponsorSlots(sponsorGroups.main, 3),
    },
    {
      key: "official",
      label: "Official Partner",
      items: sponsorSlots(sponsorGroups.official, 6),
    },
    {
      key: "supporter",
      label: "Supporter",
      items: sponsorSlots(sponsorGroups.supporter, 9),
    },
  ].map((section) => ({
    ...section,
    items: section.items.filter((sponsor): sponsor is Row => isString(sponsor?.logo_url)),
  })).filter((section) => section.items.length > 0);

  return (
    <main className={`${signatureStyles.home} flex min-h-screen flex-col text-slate-100`}>
      <AnalyticsPageView />
      <SignatureOpening hero={hero}>{spotlight}</SignatureOpening>
      <SignatureJournal photos={journal} />

      <section id="sponsors" className={signatureStyles.partners} aria-labelledby="signature-partners">
        <div className={`${signatureStyles.wrap} ${signatureStyles.partnerLayout}`}>
          <div>
            <p className={signatureStyles.kicker} >{tr("CLUB PARTNERS")}</p>
            <h2 id="signature-partners">{tr("พันธมิตรของชมรม")}</h2>
            <p className={signatureStyles.partnerIntro}>{tr("ร่วมสนับสนุนชุมชนฟุตบอลนักกฎหมาย KSW L.C.")}</p>
            <Link className={signatureStyles.textLink} href="/partners">
              {tr("รู้จักพันธมิตร")}<ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </div>
          {sponsorSections.length > 0 && (
            <div className={signatureStyles.wall}>
              {sponsorSections.map((section) => (
                <div className={signatureStyles.tier} data-tier={section.key} key={section.key}>
                  <h3>{tr(section.label)}</h3>
                  <ul className={signatureStyles.logoGrid}>
                    {section.items.map((sponsor, index) => {
                      const name = text(sponsor, ["name", "sponsor_name"], "KSW partner");
                      const website = text(sponsor, ["website_url"]);
                      const logo = (
                        <img alt={tr("โลโก้ {name}", {name})} loading="lazy" src={text(sponsor, ["logo_url"])} />
                      );
                      return (
                        <li className={signatureStyles.logoMark} key={text(sponsor, ["id", "name"], `${section.key}-${index}`)}>
                          {isString(website) ? (
                            <AnalyticsSponsorLink
                              aria-label={tr("เยี่ยมชมเว็บไซต์ {name}", {name})}
                              href={website}
                              rel="noopener noreferrer"
                              sponsorId={text(sponsor, ["id"])}
                              target="_blank"
                            >
                              {logo}
                            </AnalyticsSponsorLink>
                          ) : logo}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getCopy();
  const url = `${shareOrigin}/`;
  const title = "KSW L.C. | ชมรมทนายความคลองสามวา";
  const description = "ฟุตบอลเชื่อมมิตรภาพและเครือข่ายวิชาชีพของชาวกฎหมาย ร่วมเป็นพันธมิตรกับชมรมทนายความคลองสามวา";
  const image = {
    url: `${shareOrigin}/share/ksw-home-v1.jpg`,
    alt: "ตรา KSW L.C. และนักเตะชมรมทนายความคลองสามวาล้อมวงกันในสนาม",
  };

  return {
    title: "KSW L.C.",
    description: tr("Club news, teams and football records from KSW L.C."),
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: "KSW L.C.",
      url,
      title,
      description,
      images: [{ ...image, type: "image/jpeg", width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
