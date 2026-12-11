"use server";
import { cookies } from "next/headers";
import { parseLocale, preferenceNames, type Scope } from "./locale";

export async function saveLanguage(scope: Scope, value: string) {
  if ((scope !== "public" && scope !== "admin") || value !== parseLocale(scope, value)) return;
  (await cookies()).set(preferenceNames[scope], value, { path: "/", sameSite: "lax", httpOnly: true,
    maxAge: 365 * 24 * 60 * 60, secure: process.env.NODE_ENV === "production" });
}
