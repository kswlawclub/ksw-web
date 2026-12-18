"use server";

import { requireAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isCompetitionType } from "@/lib/competition-format";
import { pageSize, type Classification, type Competition, type Filters } from "./register-model";

export async function readRegister(filters: Filters) {
  await requireAdminSession();
  const db = getSupabaseAdmin();
  if (
    !db ||
    !Number.isSafeInteger(filters.page) ||
    filters.page < 1 ||
    filters.page > 100000 ||
    typeof filters.search !== "string" ||
    filters.search.length > 160
  )
    return null;

  const offset = (filters.page - 1) * pageSize;
  let query = db
    .from("admin_competition_register")
    .select(
      "id,name,season,slug,short_description,description,cover_image_url,edition_number,start_date,end_date,location,location_maps_url,display_order,competition_type,season_status,is_active,is_featured,is_published,created_at,classification,template_key,team_count,group_count,progress",
      { count: "exact" },
    );
  if (filters.kind === "nonTest") query = query.neq("classification", "test");
  else if (["test", "real", "unknown"].includes(filters.kind)) query = query.eq("classification", filters.kind);
  else if (filters.kind !== "all") return null;
  if (isCompetitionType(filters.format)) query = query.eq("competition_type", filters.format);
  if (["upcoming", "active", "completed"].includes(filters.season))
    query = query.eq("season_status", filters.season);
  if (["hidden", "published"].includes(filters.visibility))
    query = query.eq("is_published", filters.visibility === "published");
  const term = filters.search.trim().replace(/[\\%_*]/g, "\\$&");
  if (term) query = query.ilike("search_text", "%" + term + "%");
  if (filters.sort === "name") query = query.order("name");
  if (filters.sort === "date") query = query.order("start_date", { ascending: false, nullsFirst: false });
  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(offset, offset + pageSize - 1);
  if (error || !data || count === null) return null;
  return { rows: data as Competition[], total: count };
}

export async function classifyCompetition(id: string, classification: Classification) {
  await requireAdminSession();
  if (
    typeof id !== "string" ||
    !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) ||
    (classification !== "real" && classification !== "test")
  )
    return false;
  const db = getSupabaseAdmin();
  if (!db) return false;
  const result = await db
    .from("competition_admin_classifications")
    .upsert({ competition_id: id, classification }, { onConflict: "competition_id" })
    .select("competition_id,classification")
    .single();
  return !result.error && result.data?.competition_id === id && result.data.classification === classification;
}
