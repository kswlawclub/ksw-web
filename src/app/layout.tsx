import type { Metadata } from "next";
import { SiteFrame } from "@/components/site-frame";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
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
      <SiteFrame header={<SiteHeader />} footer={<SiteFooter />}>{children}</SiteFrame>
    </LocalizedDocument>
  );
}
