import type { updateSponsor } from "./actions";

export type Payload = Parameters<typeof updateSponsor>[1];
export type Sponsor = Payload & { id: string; created_at: string };
export const tiers = { main: "Main Partner", official: "Official Partner", supporter: "Supporter" } as const;
export type Tier = keyof typeof tiers;

export function tierOf(value: string): Tier {
  if (value === "main") return "main";
  if (value === "partner" || value === "official" || value === "matchday") return "official";
  return "supporter";
}

const rank = { main: 0, official: 1, supporter: 2 };
export function sortSponsors(rows: Sponsor[]) {
  return [...rows].sort((a,b) => rank[tierOf(a.tier)] - rank[tierOf(b.tier)]
    || (a.sort_order ?? Number.MAX_SAFE_INTEGER) - (b.sort_order ?? Number.MAX_SAFE_INTEGER)
    || a.name.localeCompare(b.name));
}

export function togglePayload(row: Sponsor): Payload {
  const { name, tier, logo_url, website_url, sort_order, is_active } = row;
  return { name, tier, logo_url, website_url, sort_order, is_active: !is_active };
}

export function websiteHref(value: string) {
  try {
    const u = new URL(value);
    return ["https:", "http:"].includes(u.protocol) ? u.href : null;
  } catch { return null; }
}
