import { getCopy } from "@/i18n/public-server";
import { Handshake, Mail, Megaphone, Network } from "lucide-react";
import Image from "next/image";
import atelier from "./partners.module.css";
import styles from "@/components/public-signature.module.css";
import { AnalyticsSponsorLink } from "@/components/analytics-sponsor-link";
import { getSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Sponsor = {
  id?: string;
  name?: string;
  logo_url?: string;
  website_url?: string;
  tier?: string;
  sort_order?: number | null;
  is_active?: boolean;
};

const valueCards = [
  {
    icon: Megaphone, title: "Brand Presence", thaiTitle: "การสร้างการรับรู้แบรนด์",
    body: "สร้างการมองเห็นแบรนด์ผ่านเว็บไซต์ สื่อประชาสัมพันธ์ และกิจกรรมของชมรม",
  },
  {
    icon: Network, title: "Professional Network", thaiTitle: "เครือข่ายวิชาชีพ",
    body: "เชื่อมโยงแบรนด์กับชุมชนนักกฎหมาย ผู้ประกอบการ และเครือข่ายทางธุรกิจ",
  },
  {
    icon: Handshake, title: "Community Engagement", thaiTitle: "การมีส่วนร่วมกับชุมชน",
    body: "ร่วมเป็นส่วนหนึ่งของกิจกรรมกีฬา มิตรภาพ และการสร้างความสัมพันธ์ในชุมชนวิชาชีพ",
  },
];

const tiers = [
  {
    name: "Main Partner",
    thaiTitle: "พันธมิตรหลักของชมรม",
    description: "เหมาะกับองค์กรที่ต้องการสร้างการรับรู้แบรนด์ในระดับสูงสุดผ่านกิจกรรมของชมรม",
    featured: true,
    benefits: [
      "ตำแหน่งโลโก้เด่นที่สุด",
      "พื้นที่ผู้สนับสนุนขนาดใหญ่ที่สุด",
      "แสดงโลโก้บน Sponsor Wall หน้าแรก",
      "กล่าวถึงผู้สนับสนุนในข่าวสารสำคัญของชมรม",
      "ปรากฏในกิจกรรมแข่งขันและกิจกรรมของชมรม",
    ],
  },
  {
    name: "Official Partner",
    thaiTitle: "พันธมิตรอย่างเป็นทางการ",
    description: "สร้างการรับรู้แบรนด์และความสัมพันธ์กับชุมชน KSW อย่างต่อเนื่อง",
    benefits: [
      "แสดงโลโก้บน Sponsor Wall",
      "ปรากฏบนหน้า Gallery และหน้ากิจกรรม",
      "กล่าวถึงผู้สนับสนุนในข่าวสารที่เกี่ยวข้อง",
      "ได้รับการมองเห็นในกิจกรรมและชุมชนของชมรม",
    ],
  },
  {
    name: "Matchday Partner",
    thaiTitle: "พันธมิตรกิจกรรมการแข่งขัน",
    description: "สนับสนุนการแข่งขันหรือกิจกรรมกีฬาเฉพาะรายการ",
    benefits: [
      "ปรากฏในคอนเทนต์วันแข่งขัน",
      "กล่าวถึงในโพสต์โปรแกรมและผลการแข่งขัน",
      "เครดิตผู้สนับสนุนตามกิจกรรมที่เกี่ยวข้อง",
      "แสดงในพื้นที่ผู้สนับสนุนของเว็บไซต์",
    ],
  },
  {
    name: "Community Supporter",
    thaiTitle: "ผู้สนับสนุนชุมชน",
    description: "ร่วมสนับสนุนกิจกรรมและการเติบโตของชมรม",
    benefits: [
      "พื้นที่แสดงโลโก้ผู้สนับสนุน",
      "ได้รับการกล่าวถึงในกิจกรรมชุมชน",
      "แสดงบนพื้นที่ผู้สนับสนุนของเว็บไซต์",
      "กล่าวขอบคุณในข่าวสารของชมรม",
    ],
  },
];

function sponsorTierGroup(sponsor: Sponsor | undefined) {
  const tier = sponsor?.tier?.toLowerCase() ?? "";

  if (tier === "main") {
    return "main";
  }

  if (["official", "partner", "matchday"].includes(tier)) {
    return "official";
  }

  return "supporter";
}

function sponsorTierPriority(sponsor: Sponsor) {
  const group = sponsorTierGroup(sponsor);

  if (group === "main") return 0;
  if (group === "official") return 1;
  return 2;
}

function sponsorSortOrder(sponsor: Sponsor) {
  return typeof sponsor.sort_order === "number" ? sponsor.sort_order : Number.MAX_SAFE_INTEGER;
}

function sortSponsorsForWall(sponsors: Sponsor[]) {
  return sponsors
    .filter((sponsor) => sponsor.is_active !== false)
    .sort((a, b) => {
      const tierDiff = sponsorTierPriority(a) - sponsorTierPriority(b);
      if (tierDiff) return tierDiff;

      const orderDiff = sponsorSortOrder(a) - sponsorSortOrder(b);
      if (orderDiff) return orderDiff;

      return (a.name ?? "").localeCompare(b.name ?? "");
    });
}

function groupSponsorsByTier(sponsors: Sponsor[]) {
  const sortedSponsors = sortSponsorsForWall(sponsors);

  return {
    main: sortedSponsors.filter((sponsor) => sponsorTierGroup(sponsor) === "main"),
    official: sortedSponsors.filter((sponsor) => sponsorTierGroup(sponsor) === "official"),
    supporter: sortedSponsors.filter((sponsor) => sponsorTierGroup(sponsor) === "supporter"),
  };
}

function sponsorSlots(sponsors: Sponsor[], minimumSlots: number) {
  const numericSlots = sponsors
    .map(sponsorSortOrder)
    .filter((slot) => Number.isInteger(slot) && slot > 0 && slot < Number.MAX_SAFE_INTEGER);
  const totalSlots = Math.max(minimumSlots, ...numericSlots, sponsors.length);
  const slots: Array<Sponsor | undefined> = Array.from({ length: totalSlots }, () => undefined);
  const unslottedSponsors: Sponsor[] = [];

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

async function loadSponsors() {
  const supabase = getSupabase();

  if (!supabase) {
    return [];
  }

  try {
    const { data, error } = await supabase
      .from("sponsors")
      .select("id, name, logo_url, website_url, tier, sort_order, is_active")
      .order("sort_order", { ascending: true, nullsFirst: false });

    if (error) {
      console.error("Partners page sponsors query failed", {
        message: error.message,
        code: error.code,
      });
      return [];
    }

    return (data ?? []).filter((sponsor) => sponsor.is_active !== false) as Sponsor[];
  } catch (error) {
    console.error("Partners page sponsors fetch failed", {
      message: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

export default async function PartnersPage() {
  const tr = await getCopy();
  const sponsorGroups = groupSponsorsByTier(await loadSponsors());
  const wall = [
    { label: "Main Partner", group: "main", slots: 3 },
    { label: "Official Partner", group: "official", slots: 6 },
    { label: "Supporter", group: "supporter", slots: 9 },
  ] as const;
  const sections = wall.map(({ label, group, slots }) => ({
    label, group,
    items: sponsorSlots(sponsorGroups[group], slots).filter((s): s is Sponsor & { logo_url: string } =>
      s?.is_active === true && typeof s.logo_url === "string" && s.logo_url.trim() !== "",
    ),
  })).filter(({ items }) => items.length > 0);

  return (
    <main className={`${styles.surface} ${atelier.page}`}>
      <header className={atelier.opening}>
        <div className={`${atelier.wrap} ${atelier.introGrid} ${sections.length ? atelier.withWall : ""}`}>
          <div className={atelier.copy}>
            <p className={atelier.kicker}>{tr("KSW PARTNERSHIP")}</p>
            <h1>{tr("พันธมิตรของชมรม")}</h1>
            <p className={atelier.motto}>{tr("Stronger together.")}</p>
            <p className={atelier.lead}>{tr("ร่วมสนับสนุนชมรมทนายความคลองสามวาและชุมชนฟุตบอลนักกฎหมาย")}</p>
          </div>
          {sections.length > 0 && <section aria-label={tr("พันธมิตรปัจจุบัน")} className={atelier.wall}>
            {sections.map(({ group, label, items }) => (
              <div className={atelier.tier} data-tier={group} key={group}>
                <h2 className={atelier.tierLabel}>{tr(label)}</h2>
                <ul className={atelier.marks}>
                  {items.map((sponsor, index) => {
                    const name = sponsor.name ?? "KSW partner";
                    const mark = <Image src={sponsor.logo_url} alt={`${name} logo`} width={176} height={128}
                      unoptimized className="ksw-sponsor-logo-fit" />;
                    return <li key={sponsor.id ?? `${group}-${index}`} className={atelier.mark}>
                      {sponsor.website_url ? (
                        <AnalyticsSponsorLink aria-label={`Visit ${name} website`} lang="en"
                          href={sponsor.website_url} sponsorId={sponsor.id ?? ""}
                          target="_blank" rel="noopener noreferrer">{mark}</AnalyticsSponsorLink>
                      ) : mark}
                    </li>;
                  })}
                </ul>
              </div>
            ))}
          </section>}
        </div>
      </header>

      <section className={`${atelier.wrap} ${atelier.benefits}`} aria-labelledby="partner-benefits">
        <h2 className={atelier.heading} id="partner-benefits">{tr("ประโยชน์ของการเป็นพันธมิตร")}</h2>
        <div className={atelier.values}>
          {valueCards.map(({ title, thaiTitle, body, icon: Icon }) => (
            <article key={title}>
              <Icon size={21} strokeWidth={1.6} aria-hidden="true" />
              <div>
                <h3>{tr(thaiTitle) === title ? title : <><span lang="en">{title}</span> {tr(thaiTitle)}</>}</h3>
                <p>{tr(body)}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className={atelier.offers} aria-labelledby="opportunity-heading">
        <div className={atelier.wrap}>
          <h2 id="opportunity-heading" className={atelier.heading}>{tr("รูปแบบความร่วมมือ")}</h2>
          <p className={atelier.note}>{tr("เลือกแนวทางการสนับสนุนที่เหมาะกับองค์กรของท่าน โดยพูดคุยเรื่องราคาเป็นการส่วนตัว")}</p>
          <div className={atelier.cards}>
            {tiers.map((tier, index) => (
              <article className={atelier.card} data-featured={tier.featured || undefined} key={tier.name}>
                <h3 className={atelier.cardTitle}>
                  <span className={atelier.ordinal} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  {tr(tier.thaiTitle) === tier.name ? tier.name : <><span lang="en">{tier.name}</span> {tr(tier.thaiTitle)}</>}
                </h3>
                <p className={atelier.positioning}>{tr(tier.description)}</p>
                <ul>{tier.benefits.map(benefit => <li key={benefit}>{tr(benefit)}</li>)}</ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="partner-contact" className={`${atelier.wrap} ${atelier.contact}`}>
        <div><h2 id="partner-contact" className={atelier.heading}>{tr("ร่วมเป็นส่วนหนึ่งของ KSW L.C.")}</h2>
          <p className={atelier.note}>{tr("ติดต่อทีมงาน KSW เพื่อหารือรูปแบบความร่วมมือที่เหมาะสม")}</p></div>
        <a href="mailto:kswlawclub@gmail.com"><Mail size={18} aria-hidden="true" />{tr("ติดต่อ KSW ทางอีเมล")}</a>
      </section>
    </main>
  );
}
export async function generateMetadata() {
  const tr = await getCopy();
  return { title: tr("พันธมิตรของชมรม") + " | KSW L.C.", description: tr("ร่วมสนับสนุนชมรมทนายความคลองสามวาและชุมชนฟุตบอลนักกฎหมาย") };
}
