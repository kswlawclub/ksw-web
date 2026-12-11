import "server-only";
import { cache } from "react";
import { getPreferences } from "./preferences";
import rows from "./public.json";
import { indexCatalog, translator } from "./locale";
const copy = indexCatalog(rows);
export const getCopy = cache(async () => translator(copy, (await getPreferences()).public));
