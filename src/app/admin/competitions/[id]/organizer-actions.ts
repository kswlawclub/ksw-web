"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { readStandardCup } from "@/lib/standard-cup-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { check, CupError } from "@/lib/standard-cup-schedule";
import { confirmedChange, openingPayload, type Amendment, type Change } from "@/lib/standard-cup-operations";

export async function saveOrganizerCup(
  id: string,
  revision: number,
  command:
    | Change
    | Amendment
    | {
        type: "open";
        schedule: string;
        bronze: boolean;
        order: string[];
        groups: string;
        confirm: boolean;
      },
) {
  await requireAdminSession();
  try {
    const db = getSupabaseAdmin();
    const state = await readStandardCup(id);
    check(db && state && state.revision === revision, "รายการเปลี่ยนแล้ว กรุณาโหลดใหม่");
    const { groups } = state;
    let change;
    if (command.type === "open") {
      check(command.confirm === true && JSON.stringify(groups) === command.groups, "ตรวจลำดับกลุ่มก่อนยืนยัน");
      change = openingPayload(state, command.schedule, command.bronze, command.order, randomUUID);
    } else {
      change = confirmedChange(state, command);
    }
    const { error } = await db.rpc("apply_standard_cup", { p_id: id, p_revision: revision, p_change: change });
    if (error) {
      console.error("standard cup write", error.code);
      return { error: "ไม่สามารถบันทึกได้ ตรวจข้อมูลล่าสุดก่อนลองใหม่" };
    }
    revalidatePath("/admin/competitions/" + id);
    revalidatePath("/competitions", "layout");
    return { error: "" };
  } catch (e) {
    return { error: e instanceof CupError ? e.message : "ไม่สามารถบันทึกได้ ตรวจข้อมูลล่าสุดก่อนลองใหม่" };
  }
}
