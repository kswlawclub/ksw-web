"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// A browser restored from the back/forward cache may have outlived its grant.
export function HubRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => router.refresh();
    const restored = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", restored);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", restored);
    };
  }, [router]);
  return null;
}
