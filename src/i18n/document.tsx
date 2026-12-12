"use client";
import { createContext, useContext, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { LanguageMenu } from "./language-menu";
import { scopeForPath, type Scope, type Locale } from "./locale";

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
  return scope ? <LanguageMenu key={scope} scope={scope} locale={locale} /> : null;
}
