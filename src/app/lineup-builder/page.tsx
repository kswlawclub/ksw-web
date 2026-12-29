import { getCopy } from "@/i18n/public-server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-server-auth";
import { canUseTacticalStudio, memberCookie, tacticalLoginPath } from "@/lib/member-access";
import { getSupabase } from "@/lib/supabase";
import { resolveLineup } from "@/lib/lineup-preferences";
import { readRosterWithRatings } from "@/lib/public-member-football-ratings";
import { bangkokYearBE } from "./tactical-age";
import { readOpponents } from "./opponents.server";
import { LineupBuilderClient, type LineupMember } from "./lineup-builder-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function generateMetadata() {
  const tr = await getCopy();
  return { title: tr("กระดานแท็กติก KSW") + " | KSW L.C.", description: tr("วางแผนการเล่นและจัดตัวผู้เล่นของ KSW"), robots: { index: false, follow: false } };
}

async function getLineupData() {
  const supabase = getSupabase();

  if (!supabase) {
    return null;
  }

  let complete = false;
  const [roster, opponents] = await Promise.all([
    readRosterWithRatings<LineupMember>(supabase,
      "id, nickname, photo_url, shirt_number, birth_year_be, is_active, lineup_enabled, membership_type",
      async columns => {
        const result = await supabase.from("club_members").select(columns, { count: "exact" })
          .eq("is_active", true).order("nickname", { ascending: true });
        complete = !result.error && Array.isArray(result.data) && result.count === result.data.length;
        return result;
      },
      member => member.is_active === true,
    ),
    readOpponents(supabase),
  ]);

  if (!complete) return null;
  const choices = await resolveLineup(roster.members);
  if (!choices) return null;
  // Return only the original public projection and ratings for admitted players.
  const members = choices.filter(member => member.is_active && member.lineup_enabled)
    .map(({ id, nickname, photo_url, shirt_number, birth_year_be, is_active, lineup_enabled, membership_type }) =>
      ({ id, nickname, photo_url, shirt_number, birth_year_be, is_active, lineup_enabled, membership_type }));
  const ratings = Object.fromEntries(members.filter(m => roster.ratings[m.id]).map(m => [m.id, roster.ratings[m.id]]));
  return { members, opponents, ratings };
}

export default async function LineupBuilderPage() {
  if (!await canUseTacticalStudio(await getAdminSession(), (await cookies()).get(memberCookie)?.value)) {
    redirect(tacticalLoginPath());
  }
  const data = await getLineupData();
  if (!data) {
    const tr = await getCopy();
    return <main className="p-6" role="alert">{tr("โหลดรายชื่อจัดตัวไม่ได้ กรุณาลองใหม่")}</main>;
  }
  return <LineupBuilderClient {...data} currentBE={bangkokYearBE()} />;
}
