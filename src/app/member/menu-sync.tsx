"use client";
import { useEffect } from "react";

export function MemberMenuSync({signedIn,finance}:{signedIn:boolean;finance:boolean}) {
  useEffect(() => { window.dispatchEvent(new Event("ksw-access-change")); },[signedIn,finance]);
  return null;
}
