export type Locale = "th" | "en" | "zh-Hans";
export type Scope = "public" | "admin";
export const preferenceNames = { public: "ksw-public-language", admin: "ksw-admin-language" } as const;
export function parseLocale(scope: Scope, value?: string): Locale {
  return value === "en" || (scope === "public" && value === "zh-Hans") ? value : "th";
}
export function scopeForPath(path: string): Scope | null {
  if (path === "/admin" || path.startsWith("/admin/")) return "admin";
  if (/^\/(?:member|club-finance|debug|api)(?:\/|$)/.test(path)) return null;
  return "public";
}
export type Catalog = Readonly<Record<string, readonly string[]>>;
export function indexCatalog(rows: readonly (readonly string[])[], contextual: Catalog = {}): Catalog {
  const keys: Record<string, readonly string[]> = Object.create(null);
  for (const row of rows) for (const key of row.slice(0, 2)) keys[key] ??= row;
  // Explicit context keys are not aliases for their translated text.
  return Object.assign(keys, contextual);
}
export function translator(catalog: Catalog, language: Locale | null) {
  const translate = (key: string, values?: Readonly<Record<string, string | number>>) => {
    const column = language === "th" ? 0 : language === "en" ? 1 : 2;
    const message = (language && Object.hasOwn(catalog, key) ? catalog[key][column] : undefined) ?? key;
    return values ? message.replace(/\{(\w+)\}/g, (token, name: string) =>
      Object.hasOwn(values, name) ? String(values[name]) : token) : message;
  };
  return Object.assign(translate, {locale: language ?? "th"});
}
