export type HomeGalleryRow = {
  id: string;
  title: string | null;
  category: string | null;
  image_url: string | null;
  thumbnail_url: string | null;
  is_active: boolean;
  is_featured: boolean;
};

export type HomeGalleryPhoto = {
  id: string;
  title: string;
  category: string;
  fullSrc: string;
  thumbnailSrc: string;
};

function imageSource(value: string | null): string | undefined {
  const source = value?.trim();
  if (!source || /\s|\\/.test(source)) return;
  if (/^\/(?!\/)/.test(source)) return source.split("#")[0];

  try {
    const url = new URL(source);
    if (url.protocol !== "https:" || url.username || url.password) return;
    url.hash = "";
    return url.href;
  } catch {
    return;
  }
}

export function selectHomeGallery(orderedRows: readonly HomeGalleryRow[]): {
  hero: HomeGalleryPhoto | undefined;
  journal: HomeGalleryPhoto[];
} {
  const photos = orderedRows.flatMap((row): HomeGalleryPhoto[] => {
    const title = row.title?.trim();
    const fullSrc = imageSource(row.image_url);
    if (row.is_active !== true || row.is_featured !== true || !row.id || !title || !fullSrc) {
      return [];
    }
    return [{
      id: row.id,
      title,
      category: row.category?.trim() ?? "",
      fullSrc,
      thumbnailSrc: imageSource(row.thumbnail_url) ?? fullSrc,
    }];
  });

  const hero = photos.find((photo) => photo.category === "team-photo");
  const ids = new Set(hero ? [hero.id] : []);
  const sources = new Set(hero ? [hero.fullSrc] : []);
  const journal: HomeGalleryPhoto[] = [];
  for (const photo of photos) {
    if (ids.has(photo.id) || sources.has(photo.fullSrc)) continue;
    ids.add(photo.id);
    sources.add(photo.fullSrc);
    journal.push(photo);
    if (journal.length === 3) break;
  }

  return { hero, journal };
}
