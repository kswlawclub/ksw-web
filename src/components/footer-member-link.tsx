"use client";

import Link from "next/link";
import { UserRound } from "lucide-react";
import { useMemberNavigation } from "@/components/member-navigation-provider";
import { useCopy } from "@/i18n/shell-client";

export function FooterMemberLink() {
  const copy = useCopy();
  const { footerLabel } = useMemberNavigation();
  if (!footerLabel) return null;
  return <Link href="/member" prefetch={false}
    className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-sm text-sm font-medium text-slate-300 hover:text-[#f4d58a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f4d58a]">
    <UserRound size={16} aria-hidden="true" className="text-[#d8ad45]" />
    {copy(footerLabel)}
  </Link>;
}
