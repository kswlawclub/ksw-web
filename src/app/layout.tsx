import type { Metadata } from "next";
import { BackToTop } from "@/components/back-to-top";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { MemberNavigationProvider } from "@/components/member-navigation-provider";
import "./globals.css";
import { getPreferences } from "@/i18n/preferences";
import { LocalizedDocument } from "@/i18n/document";

export const metadata: Metadata = {
  title: "KSW L.C.",
  description: "KSW L.C. club homepage, league table, fixtures, and sponsors.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <LocalizedDocument preferences={await getPreferences()}>
        <MemberNavigationProvider>
          <SiteHeader />
          {children}
          <SiteFooter />
        </MemberNavigationProvider>
        <BackToTop />
    </LocalizedDocument>
  );
}
