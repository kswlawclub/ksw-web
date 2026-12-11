import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { parseLocale, preferenceNames } from "./locale";

export const getPreferences = cache(async () => {
  const jar = await cookies();
  return { public: parseLocale("public", jar.get(preferenceNames.public)?.value),
    admin: parseLocale("admin", jar.get(preferenceNames.admin)?.value) };
});
