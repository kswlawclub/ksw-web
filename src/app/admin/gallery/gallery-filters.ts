export const categoryNames = {
  "team-photo": "ภาพทีม", matchday: "วันแข่งขัน", "team-spirit": "สปิริตทีม",
  sideline: "ข้างสนาม", community: "ชุมชน", training: "ฝึกซ้อม", other: "อื่น ๆ",
} as const;
export type GalleryCategory = keyof typeof categoryNames;
export const categories = Object.keys(categoryNames) as GalleryCategory[];
export type GalleryFilters = { query: string; category: string; active: string; featured: string };
export const allFilters: GalleryFilters = { query: "", category: "", active: "", featured: "" };

export function matchesGalleryFilters(
  item: { title: string; category: GalleryCategory; is_active: boolean; is_featured: boolean },
  filters: GalleryFilters,
) {
  const query = filters.query.trim().toLowerCase();
  return item.title.toLowerCase().includes(query)
    && (!filters.category || item.category === filters.category)
    && (!filters.active || item.is_active === (filters.active === "yes"))
    && (!filters.featured || item.is_featured === (filters.featured === "yes"));
}
