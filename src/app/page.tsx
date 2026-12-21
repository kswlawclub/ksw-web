/* eslint-disable @next/next/no-img-element */

import { getCopy } from "@/i18n/public-server";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Trophy } from "lucide-react";
import { AnalyticsPageView } from "@/components/analytics-page-view";
import { AnalyticsSponsorLink } from "@/components/analytics-sponsor-link";
import { SignatureJournal, SignatureOpening } from "@/components/home-signature";
import signatureStyles from "@/components/home-signature.module.css";
import { selectHomeGallery, type HomeGalleryRow } from "@/lib/home-gallery";
import { selectHomeCompetition } from "@/lib/home-competition-data";
import { loadPublishedCompetitions, matchTime, withMatchTeams } from "@/lib/competition-data";
import { loadPublicCompetitionParticipants } from "@/lib/competition-participants";
import { isHomeFinishedFixture } from "@/lib/home-competition-contract";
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

async function CompetitionSpotlight() {
  const tr = await getCopy();
  const db = getSupabase();
  if (!db) return null;
  const now = new Date().getTime();
  const published = await loadPublishedCompetitions();
  const eligible = published.filter(c => c.is_published === true && text(c, ["slug"]) &&
    ["active", "upcoming", "in_progress"].includes(text(c, ["season_status"])));
  const { primaryCompetition: competition } = selectHomeCompetition(eligible.map(c =>
    c.season_status === "in_progress" ? { ...c, season_status: "active" } : c), now);
  if (!competition) return null;

  // Only read the selected event's public roster and bound fixtures, not the full archive.
  const id = text(competition, ["id"]);
  const [teams, { data }] = await Promise.all([
    loadPublicCompetitionParticipants(db, id),
    db.from("matches").select("home_team_id,away_team_id,match_date,status,home_score,away_score,penalty_home_score,penalty_away_score")
      .eq("league_id", id).in("status", ["scheduled", "finished", "completed"]).order("match_date"),
  ]);
  const ids = new Set(teams.map(t => t.id));
  const fixtures = withMatchTeams((data ?? []).filter(m => ids.has(m.home_team_id) && ids.has(m.away_team_id)), teams)
    .filter(m => m.home_team_is_ksw || m.away_team_is_ksw);
  const next = fixtures.find(m => m.status === "scheduled" && matchTime(m) >= now);
  const match = next ?? fixtures.findLast(m => isHomeFinishedFixture(text(m, ["status"])) &&
    typeof m.home_score === "number" && typeof m.away_score === "number");
  const date = next ? new Date(matchTime(next)).toLocaleString(tr.locale, {
    day:"numeric", month:"short", hour:"2-digit", minute:"2-digit", hourCycle:"h23", timeZone:"Asia/Bangkok",
  }) : "";
  const shootout = match && !next && match.penalty_home_score != null && match.penalty_away_score != null;

  return <section className={signatureStyles.spotlight} aria-labelledby="competition-title">
    <div className={signatureStyles.wrap}>
      <div>
        <p className={signatureStyles.kicker}><Trophy size={15}/>KSW · Competition Center</p>
        <h2 id="competition-title">{text(competition, ["name"])}</h2>
      </div>
      {match && <div>
        <small>{next ? tr("นัดถัดไป") + " · " + date : tr("ผลล่าสุด")}</small>
        <p>{text(match, ["home_team_name"])} <strong>{next ? "VS" : match.home_score + " : " + match.away_score}</strong> {text(match, ["away_team_name"])}
          {shootout && <small> ({tr("จุดโทษ")} {text(match, ["penalty_home_score"])}:{text(match, ["penalty_away_score"])})</small>}
        </p>
      </div>}
      <Link prefetch={false} href={`/competitions/${text(competition, ["slug"])}`}>
        {tr("ดูโปรแกรมและผล")}<ArrowRight size={17}/>
      </Link>
    </div>
  </section>;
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
export async function generateMetadata() {
  const tr = await getCopy();
  return { title: "KSW L.C.", description: tr("Club news, teams and football records from KSW L.C.") };
}
