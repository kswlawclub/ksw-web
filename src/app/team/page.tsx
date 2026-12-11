import { use } from "react";
import { getCopy } from "@/i18n/public-server";
import Image from "next/image";
import type { ReactNode } from "react";
import { getTeamPortrait } from "./team-portrait";
import portrait from "./team-portrait.module.css";
import { clubRoleLabel, getCurrentMemberCounts, getMemberDisplayName } from "@/lib/club-members";
import { groupPublicTeamMembers, shuffleTeamMembers, type PublicTeamMember, type PublicTeamProfile } from "@/lib/public-team-members";
import { getSupabase } from "@/lib/supabase";
import { PublicMemberRating } from "@/components/public-member-rating";
import styles from "@/components/public-signature.module.css";
import { footballRatingColumns, mapFootballRatings, type MemberFootballRating } from "@/lib/member-football-rating";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function MemberGrid({ profiles, ratings, showRole = false }: {
  profiles: PublicTeamProfile[];
  ratings: Record<string, MemberFootballRating>;
  showRole?: boolean;
}) {
  const tr = use(getCopy());
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-x-5 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4">
      {profiles.map((member) => {
        const displayName = getMemberDisplayName(member);
        // Keep the original asset crop, without a static person/fallback data source.
        const isStaticPortrait = /^\/images\/staff\/staff-0[1-6]\.png$/.test(member.photo_url ?? "");
        const portrait = (
            <div className="mx-auto size-28 shrink-0 overflow-hidden rounded-full border border-[#bb9550] bg-[#faf9f5] shadow-sm shadow-slate-900/10 sm:size-[130px]">
              {member.photo_url ? (
                <img
                  alt={displayName}
                  className="block h-full w-full object-cover"
                  height={130}
                  loading={isStaticPortrait ? "eager" : "lazy"}
                  src={member.photo_url}
                  style={{
                    objectPosition: isStaticPortrait ? "center 30%" : "center center",
                    transform: isStaticPortrait ? "scale(1.9)" : undefined,
                    transformOrigin: "center center",
                  }}
                  width={130}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#f8f3e7] text-xl font-semibold text-[#061426]">KSW</div>
              )}
            </div>
        );
        return (
          <article className="flex min-w-0 flex-col items-center justify-start px-2 py-2 text-center" key={member.id}>
            {ratings[member.id] ? <PublicMemberRating name={displayName} photoUrl={member.photo_url} rating={ratings[member.id]}>{portrait}</PublicMemberRating> : portrait}
            <h3 className="mt-3 min-h-10 max-w-full break-words text-sm font-semibold leading-5 text-[#061426] sm:text-base">{displayName}</h3>
            {showRole ? <p className="mt-1 text-sm font-semibold text-slate-600">{tr(clubRoleLabel(member.club_role))}</p> : null}
          </article>
        );
      })}
    </div>
  );
}

function MembershipSection({ title, count, profiles, ratings, emptyState, muted = false }: {
  title: string;
  count: number;
  profiles: PublicTeamProfile[];
  ratings: Record<string, MemberFootballRating>;
  emptyState: ReactNode;
  muted?: boolean;
}) {
  const tr = use(getCopy());
  return (
    <section className={muted ? "bg-[#f6f2ea]" : "bg-[#FFFFFF]"}>
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
        <div className="mb-7">
          <p className="text-xs font-semibold uppercase text-[#725826]">{tr("KSW Community")}</p>
          <h2 className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-2xl font-semibold text-[#061426]">{title}<span className="text-base font-semibold text-slate-600">{count} {tr("คน")}</span></h2>
        </div>
        {profiles.length ? <MemberGrid profiles={profiles} ratings={ratings} /> : emptyState}
      </div>
    </section>
  );
}

async function getClubMembers() {
  const supabase = getSupabase();

  if (!supabase) {
    return [];
  }

  const result = await supabase
    .from("club_members")
    .select("id, nickname, photo_url, membership_type, club_role, is_active")
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (result.error) {
    console.error("public club members query failed", result.error.message);
    return [];
  }

  return (result.data ?? []) as PublicTeamMember[];
}

export default async function TeamPage() {
  const tr = await getCopy();
  const [clubMembers, cover] = await Promise.all([getClubMembers(), getTeamPortrait()]);
  const groups = groupPublicTeamMembers(clubMembers);
  const counts = getCurrentMemberCounts(clubMembers);
  const members = shuffleTeamMembers(groups.ordinary);
  const extraordinaryMembers = shuffleTeamMembers(groups.extraordinary);
  const memberIds = [...groups.ordinary, ...groups.extraordinary, ...groups.coaching].map((member) => member.id);
  const ratings = await getPublicRatings(memberIds);

  return (
    <main className={`${styles.rosterPage} min-h-screen overflow-x-hidden bg-[#061426] text-slate-100`}>
      <section aria-labelledby="team-title" className={portrait.hero}>
        <div className={cover ? `${portrait.wrap} ${portrait.withPhoto}` : portrait.wrap}>
          <div className={portrait.copy}>
            <p className={portrait.kicker}>{tr("KSW L.C. / THE TEAM")}</p>
            <h1 id="team-title">{tr("สมาชิกชมรม KSW")}</h1>
            <p className={portrait.motto}>{tr("Different roles. One club.")}</p>
            <p className={portrait.intro}>{tr("ทนายความคลองสามวา เพื่อนร่วมทีมทั้งในและนอกสนาม")}</p>
            <dl className={portrait.counts}>
              {([
                ["สมาชิกปัจจุบัน", counts.total],
                ["สมาชิกสามัญ", counts.ordinary],
                ["สมาชิกวิสามัญ", counts.extraordinary],
              ] as const).map(([label, value]) => (
                <div key={label}><dt>{tr(label)}</dt><dd>{value} <span>{tr("คน")}</span></dd></div>
              ))}
            </dl>
          </div>
          {cover && <div className={portrait.frame}>
            <Image unoptimized loading="eager" fetchPriority="high" width={1600} height={1004}
              src={cover} alt={tr("สมาชิก KSW L.C. ตั้งแถวถ่ายภาพทีมในสนามฟุตบอล")} />
          </div>}
        </div>
      </section>

      <MembershipSection
        title={tr("สมาชิกสามัญ")}
        count={counts.ordinary}
        profiles={members}
        ratings={ratings}
        emptyState={
          <div className="rounded-lg border border-[#d8ad45]/25 bg-[#fffaf0] p-6 text-sm font-bold leading-6 text-[#061426]">
            {tr("Team member profiles will be updated soon.")}
          </div>
        }
      />
      <MembershipSection
        title={tr("สมาชิกวิสามัญ")}
        count={counts.extraordinary}
        profiles={extraordinaryMembers}
        ratings={ratings}
        muted
        emptyState={<p className="text-sm font-bold leading-6 text-[#061426]">{tr("ข้อมูลสมาชิกวิสามัญจะอัปเดตเร็ว ๆ นี้")}</p>}
      />

      <section className="bg-[#f6f2ea]">
        <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-10">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#9b1c1f]">
            {tr("CLUB OPERATIONS")}
          </p>
          <h2 className="mt-3 text-3xl font-semibold text-[#061426]">{tr("Coaching Staff")}</h2>

          {groups.coaching.length ? (
            <div className="mt-7"><MemberGrid profiles={groups.coaching} ratings={ratings} showRole /></div>
          ) : (
          <article className="relative mt-7 overflow-hidden rounded-2xl border border-[#d8ad45]/35 bg-[#061426] px-5 py-10 text-white shadow-2xl shadow-slate-900/15 sm:px-8 sm:py-12">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(216,173,69,0.24),transparent_32%),linear-gradient(135deg,#061426,#0b2745_62%,#071b31)]" />
            <div className="absolute -right-16 -top-16 size-56 rounded-full border border-[#d8ad45]/15 sm:size-72" />
            <div className="absolute bottom-8 left-6 right-6 h-px bg-white/10" />
            <div className="absolute bottom-16 left-1/2 size-28 -translate-x-1/2 rounded-full border border-white/10 sm:size-36" />
            <div className="absolute inset-y-8 left-1/2 w-px bg-white/10" />
            <div className="relative mx-auto flex max-w-4xl flex-col items-center text-center">
              <div className="flex flex-wrap justify-center gap-2">
                {["KSW L.C.", "Team Operations", "Season 6"].map((badge) => (
                  <span
                    className="rounded-full border border-[#d8ad45]/35 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#f4d58a]"
                    key={tr(badge)}
                  >
                    {badge}
                  </span>
                ))}
              </div>
              <div className="mt-8 flex size-20 items-center justify-center rounded-full border border-[#d8ad45]/35 bg-[#d8ad45]/10 text-sm font-semibold tracking-[0.16em] text-[#f4d58a] shadow-lg shadow-[#d8ad45]/15">
                KSW
              </div>
              <p className="mt-8 text-xs font-semibold uppercase tracking-[0.26em] text-[#d8ad45]">
                {tr("CLUB OPERATIONS")}
              </p>
              <h3 className="mt-3 text-4xl font-semibold tracking-tight text-white sm:text-6xl">
                {tr("Coming Soon")}
              </h3>
              <p className="mt-4 text-lg font-semibold text-[#f4d58a] sm:text-xl">
                {tr("Coaching staff information is being updated.")}
              </p>
              <p className="mt-4 max-w-2xl text-sm font-semibold leading-7 text-slate-300 sm:text-base">
                {tr("Stay tuned for the official KSW L.C. coaching profile and team operations update.")}
              </p>
            </div>
          </article>
          )}
        </div>
      </section>
    </main>
  );
}

async function getPublicRatings(memberIds: string[]): Promise<Record<string, MemberFootballRating>> {
  if (!memberIds.length) return {};
  const supabase = getSupabase();
  if (!supabase) return {};
  try {
    const ratings: Record<string, MemberFootballRating> = {};
    for (let index = 0; index < memberIds.length; index += 200) {
      const batch = memberIds.slice(index, index + 200);
      const result = await supabase.from("club_member_football_ratings").select(footballRatingColumns).in("member_id", batch);
      if (result.error) { console.error("public football ratings query failed"); return {}; }
      Object.assign(ratings, mapFootballRatings(result.data ?? [], batch));
    }
    return ratings;
  } catch {
    console.error("public football ratings unavailable");
    return {};
  }
}
export async function generateMetadata() {
  const tr = await getCopy();
  return { title: tr("สมาชิกชมรม KSW") + " | KSW L.C.", description: tr("ทนายความคลองสามวา เพื่อนร่วมทีมทั้งในและนอกสนาม") };
}
