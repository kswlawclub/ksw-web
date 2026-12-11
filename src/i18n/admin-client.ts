"use client";
import { useLanguage } from "./document";
import rows from "./admin.json";
import contextual from "./admin-context.json";
import { indexCatalog, translator } from "./locale";
const copy = indexCatalog(rows, contextual);
export function useCopy() {
  const { scope, locale } = useLanguage();
  return translator(copy, scope === "admin" ? locale : null);
}
