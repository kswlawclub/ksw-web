"use client";
import { createContext, useContext, useTransition, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Languages } from "lucide-react";
import { scopeForPath, type Scope, type Locale } from "./locale";
import { saveLanguage } from "./save-language";

const Language = createContext<{ scope: Scope | null; locale: Locale }>({ scope: null, locale: "th" });
export function useLanguage() { return useContext(Language); }

export function LocalizedDocument({ preferences, children }: { preferences: Record<Scope, Locale>; children: ReactNode }) {
  const scope = scopeForPath(usePathname() || "/");
  const locale = scope ? preferences[scope] : "th";
  return <html lang={locale} className="h-full antialiased"><body className="min-h-full flex flex-col">
    <Language.Provider value={{scope, locale}}>{children}</Language.Provider>
  </body></html>;
}

export function LanguageSelector() {
  const { scope, locale } = useLanguage();
  const [pending, start] = useTransition();
  if (!scope) return null;
  return <label className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded border border-[#d8ad45]/40 px-2 text-sm text-[#f4d58a] focus-within:outline-2">
    <Languages size={16} aria-hidden="true" />
    <select aria-label={locale === "en" ? "Language" : locale === "zh-Hans" ? "语言" : "ภาษา"} value={locale} disabled={pending}
      className="min-h-10 max-w-20 cursor-pointer bg-[#0b2136] text-inherit" onChange={e => {
        const value = e.target.value; start(() => saveLanguage(scope, value));
      }}>
      <option value="th" lang="th">ไทย</option><option value="en" lang="en">EN</option>
      {scope === "public" && <option value="zh-Hans" lang="zh-Hans">中文</option>}
    </select>
  </label>;
}
