import "server-only";
import { cache } from "react";
import { getPreferences } from "./preferences";
import rows from "./admin.json";
import contextual from "./admin-context.json";
import { indexCatalog, translator } from "./locale";
const copy = indexCatalog(rows, contextual);
export const getCopy = cache(async () => translator(copy, (await getPreferences()).admin));
