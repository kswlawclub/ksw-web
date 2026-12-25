export const shareOrigin = "https://kswlawyersclub.com";

export function competitionShareUrl(slug: string) {
  return `${shareOrigin}/competitions/${encodeURIComponent(slug)}`;
}
