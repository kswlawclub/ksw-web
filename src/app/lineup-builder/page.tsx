import { getCopy } from "@/i18n/public-server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-server-auth";
import { canUseTacticalStudio, memberCookie, tacticalLoginPath } from "@/lib/member-access";
import { getSupabase } from "@/lib/supabase";
import { readRosterWithRatings } from "@/lib/public-member-football-ratings";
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

  const [{ members, ratings }, teamsResult] = await Promise.all([
    readRosterWithRatings<LineupMember>(supabase,
      "id, nickname, photo_url, shirt_number, birth_year_be, is_active, lineup_enabled, membership_type",
      columns => supabase.from("club_members").select(columns)
        .eq("is_active", true).eq("lineup_enabled", true).order("nickname", { ascending: true }),
      member => member.is_active && member.lineup_enabled,
    ),
    supabase
      .from("teams")
      .select("id, name, short_name, logo_url, is_ksw")
      .order("name", { ascending: true }),
  ]);

  if (teamsResult.error) {
    console.error("lineup builder teams query failed", teamsResult.error.message);
  }

  const opponents = ((teamsResult.data ?? []) as (OpponentTeam & { is_ksw?: boolean | null })[])
    .filter((team) => {
      const name = `${team.name ?? ""} ${team.short_name ?? ""}`.toLowerCase();

      return !team.is_ksw && team.short_name !== "KSW" && !name.includes("คลองสามวา");
    })
    .map(({ id, name, short_name, logo_url }) => ({ id, name, short_name, logo_url }));

  return { members, opponents, ratings };
}

export default async function LineupBuilderPage() {
  if (!await canUseTacticalStudio(await getAdminSession(), (await cookies()).get(memberCookie)?.value)) {
    redirect(tacticalLoginPath());
  }
  const { members, opponents, ratings } = await getLineupData();

  return <LineupBuilderClient members={members} opponents={opponents} ratings={ratings} />;
}
