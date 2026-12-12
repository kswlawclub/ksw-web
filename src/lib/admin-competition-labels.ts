export const seasonStatusLabels = { upcoming: "Upcoming", active: "Ongoing", completed: "Completed" } as const;

export function seasonStatusLabel(status: string) {
  return Object.hasOwn(seasonStatusLabels, status)
    ? seasonStatusLabels[status as keyof typeof seasonStatusLabels]
    : status || "Not set";
}
