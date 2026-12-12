import { getCopy } from "@/i18n/public-server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-server-auth";
import { canUseTacticalStudio, memberCookie, tacticalLoginPath } from "@/lib/member-access";
import { getSupabase } from "@/lib/supabase";
import { getPublicMemberFootballRatings } from "@/lib/public-member-football-ratings";
import { LineupBuilderClient, type LineupMember, type OpponentTeam } from "./lineup-builder-client";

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
    return { members: [], opponents: [], ratings: {} };
  }

  const [membersResult, teamsResult] = await Promise.all([
    supabase
      .from("club_members")
      .select("id, nickname, photo_url, shirt_number, birth_year_be, is_active, lineup_enabled, membership_type")
      .eq("is_active", true)
      .eq("lineup_enabled", true)
      .order("nickname", { ascending: true }),
    supabase
      .from("teams")
      .select("id, name, short_name, logo_url, is_ksw")
      .order("name", { ascending: true }),
  ]);

  if (membersResult.error) {
    console.error("lineup builder members query failed", membersResult.error.message);
  }

  if (teamsResult.error) {
    console.error("lineup builder teams query failed", teamsResult.error.message);
  }

  const members = ((membersResult.data ?? []) as LineupMember[]).filter(
    (member) => member.is_active && member.lineup_enabled,
  );
  const opponents = ((teamsResult.data ?? []) as (OpponentTeam & { is_ksw?: boolean | null })[])
    .filter((team) => {
      const name = `${team.name ?? ""} ${team.short_name ?? ""}`.toLowerCase();

      return !team.is_ksw && team.short_name !== "KSW" && !name.includes("คลองสามวา");
    })
    .map(({ id, name, short_name, logo_url }) => ({ id, name, short_name, logo_url }));

  const ratings = await getPublicMemberFootballRatings(supabase, members.map((member) => member.id));
  return { members, opponents, ratings };
}

export default async function LineupBuilderPage() {
  if (!await canUseTacticalStudio(await getAdminSession(), (await cookies()).get(memberCookie)?.value)) {
    redirect(tacticalLoginPath());
  }
  const { members, opponents, ratings } = await getLineupData();

  return <LineupBuilderClient members={members} opponents={opponents} ratings={ratings} />;
}
