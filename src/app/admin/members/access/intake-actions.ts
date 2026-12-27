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
    if (!isMemberId(id) || action !== "rejected") return stale;
    const review = await db.rpc("club_intake_review", {
      p_id: id, p_revision: revision, p_action: action,
    }).maybeSingle<Review>();
    return review.error || !review.data ? stale : { ok: true, message: "intake.rejected" };
  });
}

function exactFields(form: FormData, keys: string[]) {
  return form instanceof FormData && Array.from(form.keys()).length === keys.length &&
    keys.every(key => form.getAll(key).length === 1);
}

export async function acknowledgeIntake(form: FormData) {
  return administer(async db => {
    const keys = ["requestId", "requestRevision", "grantId", "grantRevision"];
    if (!exactFields(form, keys)) return stale;
    const values = keys.map(key => form.get(key));
    if (!values.every(isMemberId)) return stale;
    const [p_id, p_revision, p_grant, p_grant_revision] = values;
    const result = await db.rpc("club_intake_acknowledge", { p_id, p_revision, p_grant, p_grant_revision });
    return !result.error && result.data === true ? { ok: true, message: "intake.acknowledged" } : stale;
  });
}

export async function enrollFromIntake(form: FormData) {
  return administer(async db => {
    if (!exactFields(form, ["requestId","requestRevision","target","email","level","verified"])) return stale;
    const id = form.get("requestId"), revision = form.get("requestRevision");
    const target = form.get("target"), email = form.get("email");
    const level = form.get("level");
    if (!isMemberId(id) || !isMemberId(revision) ||
      !isMemberId(target) || typeof email !== "string" || normalizeAddress(email) !== email ||
      (level !== "member" && level !== "finance") || form.get("verified") !== "on") return stale;

    // CAS the exact request before handing control to the ordinary enrollment action.
    const finance = level === "finance";
    const claim = await db.rpc("club_intake_review", {
      p_id: id, p_revision: revision, p_action: finance ? "take_finance" : "take", p_member: target, p_email: email,
    }).maybeSingle<Review>();
    const row = claim.data;
    if (claim.error || !row || row.member_id !== target || row.email !== email ||
      !isMemberId(row.revision) || row.revision === revision) return stale;

    const enrollment = new FormData();
    enrollment.set("target", row.member_id);
    enrollment.set("email", row.email);
    enrollment.set("level", level);
    enrollment.set("verified", "on");
    const result = await saveAccess(enrollment);
    // The registry is authoritative for retry/recovery. Never replay a taken request.
    if (result.ok !== true || result.resume || result.recovery) return uncertain;
    const receipt = await db.rpc("club_intake_review", {
      p_id: id, p_revision: row.revision, p_action: finance ? "complete_finance" : "complete",
    }).maybeSingle<Review>();
    if (receipt.error || receipt.data?.member_id !== target || receipt.data.email !== email ||
      !isMemberId(receipt.data.revision) || receipt.data.revision === row.revision) return uncertain;
    return { ok: true, message: finance ? "intake.enrolledFinance" : "intake.enrolled" };
  });
}
