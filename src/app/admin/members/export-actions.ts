"use server";

import { requireAdminSession } from "@/lib/admin-server-auth";
import { isMemberId } from "@/lib/club-members";
import { resolveLineup } from "@/lib/lineup-preferences";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { RegisterMember } from "./lineup-actions";
import type { ExportDetail, PrivateField } from "./register-export";

type Expected = Pick<RegisterMember, "id" | "updated_at" | "lineup_enabled" | "lineup_revision">;

// Called only after the ordinary register preview has been revalidated.
// Treat even the IDs and requested columns of an authenticated call as untrusted.
export async function readExportDetails(expected: Expected[], fields: PrivateField[]) {
  const failed = { ok: false } as const;
  try {
    await requireAdminSession();
    if (!Array.isArray(fields) || !fields.length || fields.length > 2 ||
        new Set(fields).size !== fields.length ||
        [...fields].some(field => field !== "jersey_name" && field !== "contact_email") ||
        !Array.isArray(expected) || !expected.length) return failed;

    const versions = new Map<string, string | null>();
    for (const row of expected) {
      if (!row || !isMemberId(row.id) || row.id !== row.id.toLowerCase() || versions.has(row.id) ||
          (row.updated_at !== null && (typeof row.updated_at !== "string" || !Number.isFinite(Date.parse(row.updated_at)))) ||
          typeof row.lineup_enabled !== "boolean" ||
          (row.lineup_revision !== null && !isMemberId(row.lineup_revision))) return failed;
      versions.set(row.id, row.updated_at);
    }

    const db = getSupabaseAdmin();
    if (!db) return failed;
    const projection = ["id", "updated_at", ...fields].join(",");
    const details: ExportDetail[] = [];
    const ids = [...versions.keys()];
    for (let start = 0; start < ids.length; start += 100) {
      const batch = ids.slice(start, start + 100);
      const missing = new Set(batch);
      await requireAdminSession();
      const { data, count, error } = await db.from("club_members")
        .select(projection, { count: "exact" }).in("id", batch);
      if (error || !Array.isArray(data) || count !== batch.length || data.length !== count) return failed;
      for (const row of data as unknown as Record<string, unknown>[]) {
        const id = row.id;
        if (!isMemberId(id) || !missing.delete(id) || row.updated_at !== versions.get(id)) return failed;
        const detail: ExportDetail = { id };
        for (const field of fields) {
          const value = row[field];
          if (value !== null && typeof value !== "string") return failed;
          detail[field] = value;
        }
        details.push(detail);
      }
      if (missing.size) return failed;
    }

    // A preference can change independently of club_members.updated_at during a batch.
    const resolved = await resolveLineup(expected);
    if (!resolved || resolved.length !== expected.length ||
        resolved.some((row, i) => row.id !== expected[i].id || row.lineup_revision !== expected[i].lineup_revision ||
        row.lineup_enabled !== expected[i].lineup_enabled)) return failed;
    await requireAdminSession();
    return { ok: true, details } as const;
  } catch {
    return failed;
  }
}
