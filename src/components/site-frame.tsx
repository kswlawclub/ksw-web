"use client";

import type { ReactNode } from "react";
import { useLanguage } from "@/i18n/document";
import { MemberNavigationProvider } from "./member-navigation-provider";
import { BackToTop } from "./back-to-top";

export function SiteFrame({ header, footer, children }: { header: ReactNode; footer: ReactNode; children: ReactNode }) {
  if (useLanguage().scope === "admin") return children;
  return <><MemberNavigationProvider>{header}{children}{footer}</MemberNavigationProvider><BackToTop /></>;
}
