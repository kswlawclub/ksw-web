import type { Metadata } from "next";
import { BackToTop } from "@/components/back-to-top";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { MemberNavigationProvider } from "@/components/member-navigation-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "KSW L.C.",
  description: "KSW L.C. club homepage, league table, fixtures, and sponsors.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <MemberNavigationProvider>
          <SiteHeader />
          {children}
          <SiteFooter />
        </MemberNavigationProvider>
        <BackToTop />
      </body>
    </html>
  );
}
