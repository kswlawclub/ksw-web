import type { SupabaseClient } from "@supabase/supabase-js";
import { footballRatingColumns, mapFootballRatings, type MemberFootballRating } from "./member-football-rating";

type Query = (columns: string) => PromiseLike<{ data: unknown[] | null; error: unknown }>;

export async function readRosterWithRatings<T extends { id: string }>(
  client: SupabaseClient, columns: string, query: Query, eligible: (member: T) => boolean,
): Promise<{ members: T[]; ratings: Record<string, MemberFootballRating> }> {
  try {
    const joined = await query(columns + ", rating:club_member_football_ratings(" + footballRatingColumns + ")");
    if (!joined.error) {
      const members: T[] = [];
      const ratings: Record<string, MemberFootballRating> = {};
      for (const { rating, ...profile } of (joined.data ?? []) as (T & { rating?: unknown })[]) {
        const member = profile as T;
        if (!eligible(member)) continue;
        members.push(member);
        Object.assign(ratings, mapFootballRatings([rating], [member.id]));
      }
      return { members, ratings };
    }
  } catch { /* The optional relation must never hide the roster. */ }
  const plain = await query(columns);
  if (plain.error) return { members: [], ratings: {} };
  const members = ((plain.data ?? []) as T[]).filter(eligible);
  return { members, ratings: await getPublicMemberFootballRatings(client, members.map(member => member.id)) };
}

export async function getPublicMemberFootballRatings(client: SupabaseClient, memberIds: string[]): Promise<Record<string, MemberFootballRating>> {
  const ids = [...new Set(memberIds.map((id) => id.toLowerCase()))];
  const ratings: Record<string, MemberFootballRating> = {};
  try {
    for (let index = 0; index < ids.length; index += 200) {
      const batch = ids.slice(index, index + 200);
      const result = await client.from("club_member_football_ratings").select(footballRatingColumns).in("member_id", batch);
      if (result.error) throw new Error("Rating read failed");
      Object.assign(ratings, mapFootballRatings(result.data ?? [], batch));
    }
    return ratings;
  } catch {
    console.error("public lineup football ratings unavailable");
    return {};
  }
}
