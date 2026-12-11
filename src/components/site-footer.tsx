"use client";
import Link from "next/link";
import { useCopy } from "@/i18n/shell-client";
import { FacebookIcon } from "@/components/facebook-icon";
import { FooterMemberLink } from "@/components/footer-member-link";

const footerLinks = [
  ["Home", "/"],
  ["Team", "/team"],
  ["Gallery", "/gallery"],
  ["Partners", "/partners"],
  ["KSW Chronicle", "/competitions"],
];
const facebookUrl = "https://web.facebook.com/KlongSamWaLawyers";

export function SiteFooter() {
  const copy = useCopy();
  return (
    <footer className="border-t border-[#d8ad45]/20 bg-[radial-gradient(circle_at_top_right,rgba(216,173,69,0.16),transparent_34%),linear-gradient(135deg,#061426,#091f39)] text-slate-300">
      <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-8 sm:px-6 md:grid-cols-[1fr_auto] md:items-center lg:px-10">
        <div>
          <p className="text-lg font-black text-white">KSW L.C.</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
            <a
              className="inline-flex text-sm font-bold text-[#f4d58a] hover:text-white"
              href="mailto:kswlawclub@gmail.com"
            >
              kswlawclub@gmail.com
            </a>
            <a
              className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-300 hover:text-[#f4d58a]"
              href={facebookUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              <FacebookIcon className="size-4" />
              KSW Facebook
            </a>
          </div>
        </div>
        <nav className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {footerLinks.map(([label, href]) => (
            <Link
              className="text-sm font-bold text-slate-300 transition-colors hover:text-[#f4d58a]"
              href={href}
              key={href}
            >
              {copy(label)}
            </Link>
          ))}
          <FooterMemberLink />
        </nav>
      </div>
    </footer>
  );
}
