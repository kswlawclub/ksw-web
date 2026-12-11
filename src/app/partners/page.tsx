import Link from "next/link";
import { PublicPageHeader } from "@/components/public-page-header";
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
  [
    "Brand Visibility",
    "โลโก้และแบรนด์ของท่านปรากฏบนเว็บไซต์ทางการ สื่อกิจกรรม และพื้นที่ประชาสัมพันธ์ของทีม",
  ],
  [
    "Legal Community Network",
    "เข้าถึงเครือข่ายนักกฎหมาย ผู้บริหาร ผู้ประกอบการ และผู้สนับสนุนในแวดวงวิชาชีพ",
  ],
  [
    "Matchday & Community Presence",
    "เชื่อมแบรนด์เข้ากับกิจกรรมการแข่งขัน การพบปะ และกิจกรรมเพื่อสังคมของชมรม",
  ],
];

const tiers = [
  {
    name: "Main Partner",
    accent: "from-[#d8ad45] to-[#f4d58a]",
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
    accent: "from-[#9b1c1f] to-[#d8ad45]",
    benefits: [
      "แสดงโลโก้บน Sponsor Wall",
      "ปรากฏบนหน้า Gallery และหน้ากิจกรรม",
      "กล่าวถึงผู้สนับสนุนในข่าวสารที่เกี่ยวข้อง",
      "ได้รับการมองเห็นในกิจกรรมและชุมชนของชมรม",
    ],
  },
  {
    name: "Matchday Partner",
    accent: "from-[#0b2745] to-[#d8ad45]",
    benefits: [
      "ปรากฏในคอนเทนต์วันแข่งขัน",
      "กล่าวถึงในโพสต์โปรแกรมและผลการแข่งขัน",
      "เครดิตผู้สนับสนุนตามกิจกรรมที่เกี่ยวข้อง",
      "แสดงในพื้นที่ผู้สนับสนุนของเว็บไซต์",
    ],
  },
  {
    name: "Community Supporter",
    accent: "from-slate-500 to-[#d8ad45]",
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
  const sponsors = await loadSponsors();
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
  ].map((section) => ({
    ...section,
    items: section.items.filter((sponsor): sponsor is Sponsor & { logo_url: string } =>
      sponsor?.is_active === true && typeof sponsor.logo_url === "string" && sponsor.logo_url.trim() !== "",
    ),
  })).filter((section) => section.items.length > 0);

  return (
    <main className={`${styles.surface} min-h-screen overflow-x-hidden bg-[#faf9f5] text-[#13283a]`}>
      <PublicPageHeader eyebrow="KSW PARTNERSHIP" title="พันธมิตรของชมรม" description="ร่วมสนับสนุนชมรมทนายความคลองสามวาและชุมชนฟุตบอลนักกฎหมาย" />

      <section className="mx-auto grid w-full max-w-7xl gap-5 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:px-10">
        <div>
          <h2 className="text-xl font-semibold text-[#13283a]">Why Partner With KSW</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {valueCards.map(([title, body]) => (
            <article
              className="border-t border-[#c9b68d] py-3"
              key={title}
            >
              <h3 className="font-semibold text-[#13283a]">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{body}</p>
            </article>
          ))}
          </div>
        </div>
        <img alt="KSW L.C. team" className="aspect-video w-full rounded-md object-cover" src="/images/ksw-highlights/hero-team-main.jpg" />
      </section>

      <section className="bg-[#f6f2ea]">
        <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-10">
          <h2 className="text-2xl font-semibold text-[#061426]">Partnership Opportunities</h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-700">
            Select a partnership level that fits your brand presence across club media,
            matchdays, and legal community activities. Prices are discussed privately.
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {tiers.map((tier) => (
              <article
                className="rounded-md border border-slate-200 bg-white p-4"
                key={tier.name}
              >
                <div className={`mb-4 h-0.5 w-12 rounded-full bg-gradient-to-r ${tier.accent}`} />
                <h3 className="text-xl font-semibold text-[#061426]">{tier.name}</h3>
                <ul className="mt-5 space-y-3">
                  {tier.benefits.map((benefit) => (
                    <li className="flex gap-2 text-sm font-semibold text-slate-700" key={benefit}>
                      <span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#d8ad45]" />
                      {benefit}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {sponsorSections.length > 0 && <section className="bg-[#0b2136]">
        <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-10">
          <h2 className="text-3xl font-semibold text-white">Sponsor Wall</h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300">
            พื้นที่แสดงโลโก้ผู้สนับสนุนของชมรม แบ่งระดับการมองเห็นตามรูปแบบความร่วมมือ
          </p>
          <div className="mt-10 rounded-[24px] border border-white/60 bg-[#fafafa] p-6 shadow-xl shadow-black/15 sm:p-8 lg:p-10">
          <div className="space-y-9">
            {sponsorSections.map((section) => (
              <div key={section.key}>
                <p className="mb-4 text-center text-[10px] font-semibold uppercase tracking-[0.24em] text-[#061426]/60">
                  {section.label}
                </p>
                <div className={section.wrapperClass}>
                  {section.items.map((sponsor, index) => {
                    const name = sponsor.name ?? "KSW partner";
                    const logoUrl = sponsor.logo_url;
                    const websiteUrl = sponsor.website_url;
                    const sponsorMark = (
                      <div
                        className={`flex ${section.logoSlotSize} items-center justify-center text-center transition duration-300 hover:scale-[1.04]`}
                      >
                        <img alt={`${name} logo`} className="ksw-sponsor-logo-fit" src={logoUrl} />
                      </div>
                    );

                    return websiteUrl ? (
                      <AnalyticsSponsorLink
                        aria-label={`Visit ${name} website`}
                        className="cursor-pointer"
                        href={websiteUrl}
                        key={sponsor?.id ?? `${section.key}-${index}`}
                        rel="noopener noreferrer"
                        sponsorId={sponsor?.id ?? ""}
                        target="_blank"
                      >
                        {sponsorMark}
                      </AnalyticsSponsorLink>
                    ) : (
                      <div key={sponsor?.id ?? `${section.key}-${index}`}>
                        {sponsorMark}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          </div>
        </div>
      </section>}

      <section className="bg-[#f6f2ea]">
        <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-10">
          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-2xl shadow-slate-900/10 sm:p-8">
            <h2 className="text-3xl font-semibold text-[#061426]">
              ร่วมเป็นส่วนหนึ่งของ KSW L.C.
            </h2>
            <p className="mt-4 max-w-3xl text-base leading-8 text-slate-700">
              หากท่านหรือองค์กรของท่านต้องการสนับสนุนกิจกรรมของชมรม สามารถติดต่อทีมงาน KSW
              เพื่อหารือรูปแบบความร่วมมือที่เหมาะสม
            </p>
            <a
              className="mt-7 inline-flex rounded-md bg-[#061426] px-5 py-3 text-sm font-semibold text-[#f4d58a] transition-colors hover:bg-[#0b2745]"
              href="mailto:kswlawclub@gmail.com"
            >
              Email KSW
            </a>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <Link
                className="inline-flex items-center justify-center rounded-md border border-[#061426]/20 px-5 py-3 text-sm font-semibold text-[#061426] transition-colors hover:bg-slate-100"
                href="/team"
              >
                Meet The Team
              </Link>
              <Link
                className="inline-flex items-center justify-center rounded-md border border-[#061426]/20 px-5 py-3 text-sm font-semibold text-[#061426] transition-colors hover:bg-slate-100"
                href="/gallery"
              >
                View Gallery
              </Link>
            </div>
            <p className="mt-3 text-sm font-bold text-slate-700">kswlawclub@gmail.com</p>
          </div>
        </div>
      </section>
    </main>
  );
}
