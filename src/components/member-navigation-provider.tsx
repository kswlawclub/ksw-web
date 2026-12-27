"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { memberNavigation } from "@/lib/member-navigation";

const unknown = {admin:false, hub:false, member:false, finance:false, tactical:false, enabled:false};
const Navigation = createContext(memberNavigation(unknown));

export function useMemberNavigation() {
  return useContext(Navigation);
}

export function MemberNavigationProvider({children}:{children:ReactNode}) {
  const pathname = usePathname();
  const [access,setAccess] = useState(unknown);

  useEffect(() => {
    let active = true;
    let generation = 0;

    async function checkAccess() {
      const run = ++generation;
      try {
        const response = await fetch("/api/admin/session", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Session check failed.");
        }

        const data = (await response.json()) as { authenticated?: boolean; hub?: boolean; member?: boolean; finance?: boolean; tactical?: boolean; memberAccessEnabled?:boolean };

        if (active && run === generation) {
          setAccess({admin:data.authenticated === true, hub:data.hub === true, member:data.member === true, finance:data.finance === true, tactical:data.tactical === true, enabled:data.memberAccessEnabled === true});
        }
      } catch {
        if (active && run === generation) {
          setAccess(unknown);
        }
      }
    }

    void checkAccess();
    window.addEventListener("focus", checkAccess);
    window.addEventListener("pageshow", checkAccess);
    window.addEventListener("ksw-access-change", checkAccess);

    return () => {
      active = false;
      window.removeEventListener("focus", checkAccess);
      window.removeEventListener("pageshow", checkAccess);
      window.removeEventListener("ksw-access-change", checkAccess);
    };
  }, [pathname]);

  return <Navigation.Provider value={memberNavigation(access)}>{children}</Navigation.Provider>;
}
