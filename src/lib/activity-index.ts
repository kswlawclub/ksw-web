import type { Activity } from "./activities";

export const categories = ["upcoming", "drafts", "history"] as const;
export type Category = typeof categories[number];

const finish = (event: Activity) => Date.parse(event.ends_at ?? event.starts_at);

export function activityCategory(event: Activity): Category {
  if (event.canceled_at) return "history";
  if (event.status === "draft") return "drafts";
  return finish(event) < Date.parse(event.as_of) ? "history" : "upcoming";
}

// The snapshot coalesces elapsed and manually closed rows. Once past cutoff,
// report the time fact, not an inference about who closed registration.
export function registration(event: Activity) {
  if (event.canceled_at) return "canceled";
  if (event.status === "draft") return "draft";
  if (Date.parse(event.cutoff) <= Date.parse(event.as_of)) return "elapsed";
  return event.status;
}

export function earliestFirst(a: Activity, b: Activity) {
  return Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.id.localeCompare(b.id);
}

export function activityIndex(events: Activity[]) {
  const lists: Record<Category, Activity[]> = { upcoming: [], drafts: [], history: [] };
  for (const event of events) lists[activityCategory(event)].push(event);
  lists.upcoming.sort(earliestFirst);
  lists.drafts.sort(earliestFirst);
  lists.history.sort((a, b) => finish(b) - finish(a) || earliestFirst(a, b));
  return lists;
}

export function matchingTitles(events: Activity[], query: string) {
  const term = query.trim().toLowerCase();
  return term ? events.filter(event => event.title.toLowerCase().includes(term)) : events;
}
