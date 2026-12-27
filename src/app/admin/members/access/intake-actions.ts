"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { isMemberId } from "@/lib/club-members";
import { intakePath, intakeSharePath, normalizeAddress } from "@/lib/email-intake";
import { intakeEnabled } from "@/lib/email-intake-server";
import { memberAccessEnabled } from "@/lib/member-access";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { saveAccess } from "./actions";

type Db = NonNullable<ReturnType<typeof getSupabaseAdmin>>;
type Review = { member_id: string; email: string; revision: string };
type Result = { ok: boolean; message: string };
const stale = { ok: false, message: "intake.stale" };
const uncertain = { ok: false, message: "intake.partial" };

async function administer(run: (db: Db) => Promise<Result>) {
  await requireAdminSession();
  if (!memberAccessEnabled() || !intakeEnabled()) return stale;
  const db = getSupabaseAdmin();
  if (!db) return stale;
  try {
    return await run(db);
  } catch {
    return uncertain;
  } finally {
    revalidatePath("/admin/members/access");
  }
}

export async function manageIntake(action: string, revision: string, id?: string) {
  return administer(async db => {
    if (!isMemberId(revision)) return stale;
    if (action === "open" || action === "close") {
      const result = await db.rpc("club_intake_switch", { p_open: action === "open", p_revision: revision });
      if (result.error || result.data !== true) return stale;
      revalidatePath(intakePath);
      revalidatePath(intakeSharePath);
      return { ok: true, message: action === "open" ? "intake.open" : "intake.closed" };
    }
    if (!isMemberId(id) || (action !== "rejected" && action !== "reviewed")) return stale;
    const review = await db.rpc("club_intake_review", {
      p_id: id, p_revision: revision, p_action: action,
    }).maybeSingle<Review>();
    return review.error || !review.data ? stale : { ok: true, message: "intake.reviewSaved" };
  });
}

export async function enrollFromIntake(form: FormData) {
  return administer(async db => {
    const id = form.get("requestId"), revision = form.get("requestRevision");
    const target = form.get("target"), email = form.get("email");
    if (Array.from(form.keys()).length !== 6 || !isMemberId(id) || !isMemberId(revision) ||
      !isMemberId(target) || typeof email !== "string" || normalizeAddress(email) !== email ||
      form.get("level") !== "member" || form.get("verified") !== "on") return stale;

    // CAS the exact request before handing control to the ordinary enrollment action.
    // Never pass caller-supplied grant IDs, recovery fields or a Finance level.
    const claim = await db.rpc("club_intake_review", {
      p_id: id, p_revision: revision, p_action: "take", p_member: target, p_email: email,
    }).maybeSingle<Review>();
    const row = claim.data;
    if (claim.error || !row || row.member_id !== target || row.email !== email ||
      !isMemberId(row.revision) || row.revision === revision) return stale;

    const enrollment = new FormData();
    enrollment.set("target", row.member_id);
    enrollment.set("email", row.email);
    enrollment.set("level", "member");
    enrollment.set("verified", "on");
    const result = await saveAccess(enrollment);
    // The registry is authoritative for retry/recovery. Never replay a taken request.
    if (!result.ok) return uncertain;
    const receipt = await db.rpc("club_intake_review", {
      p_id: id, p_revision: row.revision, p_action: "complete",
    }).maybeSingle<Review>();
    if (receipt.error || receipt.data?.member_id !== target || receipt.data.email !== email) return uncertain;
    return { ok: true, message: "intake.enrolled" };
  });
}
