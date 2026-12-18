import type { CompetitionType } from "@/lib/competition-format";

export type Classification = "real" | "test";
export type Metrics = {
  team_count: number;
  group_count: number | null;
  progress: { total: number; finished: number };
};
export type SeasonStatus = "upcoming" | "active" | "completed";

export type Competition = Metrics & {
  classification: Classification | "unknown";
  template_key: string | null;
  id: string;
  name: string;
  season: string | null;
  slug: string | null;
  short_description: string | null;
  description: string | null;
  cover_image_url: string | null;
  edition_number: number | null;
  start_date: string | null;
  end_date: string | null;
  location: string | null;
  location_maps_url: string | null;
  display_order: number | null;
  competition_type: CompetitionType;
  season_status: SeasonStatus;
  is_active: boolean;
  is_featured: boolean;
  is_published: boolean;
  created_at: string;
};

export const pageSize = 20;
export const defaults = {
  search: "",
  format: "",
  season: "",
  visibility: "all",
  kind: "nonTest",
  sort: "newest",
  page: 1,
};
export type Filters = typeof defaults;

export function dateRange(start: string | null, end: string | null, locale: string) {
  const fmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  if (start && end && start !== end) return fmt.formatRange(new Date(start), new Date(end));
  return start || end ? fmt.format(new Date((start || end)!)) : "";
}
