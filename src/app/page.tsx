/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { AnalyticsPageView } from "@/components/analytics-page-view";
import { AnalyticsSponsorLink } from "@/components/analytics-sponsor-link";
import { SignatureJournal, SignatureOpening } from "@/components/home-signature";
import signatureStyles from "@/components/home-signature.module.css";
import { selectHomeGallery, type HomeGalleryRow } from "@/lib/home-gallery";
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
  return sponsor.is_active !== false;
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
  const [sponsors, { hero, journal }] = await Promise.all([loadHomeSponsors(), loadHomeGallery()]);
  const sponsorGroups = groupSponsorsByTier(sponsors);
  const sponsorSections = [
    {
      key: "main",
      label: "Main Partner",
      items: sponsorSlots(sponsorGroups.main, 3),
      logoSlotSize: "h-24 w-full max-w-48 sm:h-28 sm:max-w-64 lg:h-32 lg:max-w-72",
      wrapperClass: "mx-auto grid w-full grid-cols-2 place-items-center gap-x-6 gap-y-4 lg:grid-cols-3",
    },
    {
      key: "official",
      label: "Official Partner",
      items: sponsorSlots(sponsorGroups.official, 6),
      logoSlotSize: "h-16 w-full max-w-32 sm:h-20 sm:max-w-40 lg:h-24 lg:max-w-44",
      wrapperClass: "mx-auto grid w-full grid-cols-2 place-items-center gap-x-6 gap-y-4 lg:grid-cols-3",
    },
    {
      key: "supporter",
      label: "Supporter",
      items: sponsorSlots(sponsorGroups.supporter, 9),
      logoSlotSize: "h-14 w-full max-w-28 sm:h-16 sm:max-w-32 lg:h-[72px] lg:max-w-36",
      wrapperClass: "mx-auto grid w-full grid-cols-2 place-items-center gap-x-5 gap-y-4 lg:grid-cols-3",
    },
  ];

  return (
    <main className={`${signatureStyles.home} flex min-h-screen flex-col text-slate-100`}>
      <AnalyticsPageView />
      <SignatureOpening hero={hero} />
      <SignatureJournal photos={journal} />

      <section id="sponsors" className={signatureStyles.partners} aria-labelledby="signature-partners">
        <div className={`${signatureStyles.wrap} ${signatureStyles.partnerLayout}`}>
          <div>
          <p className={signatureStyles.kicker} lang="en">CLUB PARTNERS</p>
          <h2 id="signature-partners">พันธมิตรของชมรม</h2>
          <p className={signatureStyles.partnerIntro}>
            สนับสนุน KSW L.C. คือการเป็นส่วนหนึ่งของชุมชนฟุตบอลนักกฎหมายที่เชื่อมโยงมิตรภาพ
            เครือข่ายวิชาชีพ และกิจกรรมการแข่งขันตลอดฤดูกาล
          </p>
          <ul className={signatureStyles.partnerBenefits}>
            {[
              [
                "Brand Visibility",
                "โลโก้ปรากฏบนเว็บไซต์ทางการและสื่อกิจกรรมของทีม",
              ],
              [
                "Legal Community Network",
                "เข้าถึงกลุ่มนักกฎหมาย ผู้บริหาร และผู้ประกอบการ",
              ],
              [
                "Matchday Presence",
                "เชื่อมแบรนด์เข้ากับกิจกรรมการแข่งขันและภาพลักษณ์ของสโมสร",
              ],
            ].map(([title, body]) => (
              <li key={title}>
                <h3 lang="en">{title}</h3>
                <p>{body}</p>
              </li>
            ))}
          </ul>
          <Link className={signatureStyles.textLink} href="/partners">รู้จักพันธมิตร</Link>
          </div>
          <div className={signatureStyles.wall}>
            {sponsorSections.map((section) => (
              <div className={signatureStyles.tier} key={section.key}>
                <h3 lang="en">
                  {section.label}
                </h3>
                <div className={section.wrapperClass}>
                  {section.items.map((sponsor, index) => {
                    const sponsorName = text(sponsor, ["name", "sponsor_name"], "YOUR LOGO");
                    const sponsorLogo = text(sponsor, ["logo_url"], "");
                    const sponsorWebsite = text(sponsor, ["website_url"], "");
                    const sponsorMark = (
                      <div
                        className={`flex ${section.logoSlotSize} items-center justify-center text-center transition-transform duration-300 hover:scale-[1.04]`}
                      >
                        {isString(sponsorLogo) ? (
                          <img
                            alt={`${sponsorName} logo`}
                            className="ksw-sponsor-logo-fit"
                            src={sponsorLogo}
                          />
                        ) : (
                          <span className="text-[9px] font-black uppercase tracking-[0.2em] text-[#061426]/30 sm:text-[10px]">
                            YOUR LOGO
                          </span>
                        )}
                      </div>
                    );

                    return isString(sponsorWebsite) ? (
                      <AnalyticsSponsorLink
                        aria-label={`Visit ${sponsorName} website`}
                        className="cursor-pointer"
                        href={sponsorWebsite}
                        key={text(sponsor, ["id", "name"], `${section.key}-${index}`)}
                        rel="noopener noreferrer"
                        sponsorId={text(sponsor, ["id"], "")}
                        target="_blank"
                      >
                        {sponsorMark}
                      </AnalyticsSponsorLink>
                    ) : (
                      <div key={text(sponsor, ["id", "name"], `${section.key}-${index}`)}>
                        {sponsorMark}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
