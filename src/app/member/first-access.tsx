"use client";

import { useEffect, useRef } from "react";

export function FirstAccess({ proof }: { proof: string | null }) {
  const attempted = useRef(false);
  useEffect(() => {
    if (!proof || attempted.current) return;
    const context = proof.split(".")[0];
    const path = context === "account" ? "/member" : context === "hub" ? "/member/hub" : "/member/activities/" + context;
    let frame = 0;
    const visible = () => document.readyState === "complete" && document.visibilityState === "visible" &&
      !("prerendering" in document && document.prerendering) && location.pathname === path &&
      (context !== "account" || !location.search);
    const ready = () => {
      if (!visible() || attempted.current || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!visible() || attempted.current) return;
        attempted.current = true;
        // Best effort, once per mount. No retry loop and no dependency on this response.
        void fetch("/api/member/first-access", {
          method: "POST", credentials: "same-origin", mode: "same-origin", redirect: "error",
          referrerPolicy: "no-referrer", headers: { "x-ksw-first-access": proof },
        }).catch(() => {});
      });
    };
    window.addEventListener("load", ready);
    document.addEventListener("visibilitychange", ready);
    ready();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("load", ready);
      document.removeEventListener("visibilitychange", ready);
    };
  }, [proof]);
  return null;
}
