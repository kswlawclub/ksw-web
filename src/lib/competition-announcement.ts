const dayMs = 86400000;

export function bangkokDay(now: number) {
  return new Date(now + 7 * 3600000).toISOString().slice(0, 10);
}

function validDay(day: unknown): day is string {
  return typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day);
}

export function announcementEligible(event: Record<string, unknown>, now: number) {
  const { is_published, season_status, start_date, end_date } = event;
  if (is_published !== true || !validDay(start_date) || !validDay(end_date) || end_date < start_date) return false;
  const today = bangkokDay(now);
  if (today > end_date) return false;
  if (season_status === "upcoming") return today <= start_date && start_date <= bangkokDay(now + 30 * dayMs);
  return (season_status === "active" || season_status === "in_progress") && today >= start_date;
}
