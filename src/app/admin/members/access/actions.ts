"use server";

import { revalidatePath } from "next/cache";
import type { User } from "@supabase/supabase-js";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { memberAccessEnabled } from "@/lib/member-access";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

type Db = NonNullable<ReturnType<typeof getSupabaseAdmin>>;
type Reservation = { id: string; revision: string; email: string };
type Grant = Reservation & {
  member_id: string | null; login_enabled: boolean; finance_read: boolean; status: string;
};
type Level = "none" | "member" | "finance";
type Outcome = { ok: boolean; message: string; resume?: Reservation; recovery?: Pick<Reservation,"id"|"revision"> };
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const field = (form: FormData, key: string) => {
  const entries = form.getAll(key);
  return entries.length === 1 && typeof entries[0] === "string" ? entries[0] : "";
};
const fail = (message: string, row?: Reservation): Outcome => row
  ? { ok: false, message, resume: { id: row.id, revision: row.revision, email: row.email } }
  : { ok: false, message };
const success = (message: string): Outcome => ({ ok: true, message });
const stale = "รายการเปลี่ยนแล้วหรือไม่พร้อมใช้งาน กรุณาตรวจสอบทะเบียนล่าสุด";
const unknown = "ยืนยันผลไม่ได้ กรุณาตรวจสอบทะเบียนก่อนลองอีกครั้ง";
const saved = "บันทึกสิทธิ์ที่เลือกแล้ว";
const rights = (level: Level) => ({ login_enabled: level !== "none", finance_read: level === "finance" });
const table = "club_access_grants";
const columns = "id,revision,email,member_id,user_id,login_enabled,finance_read";

async function administer(run: (db: Db) => Promise<Outcome>): Promise<Outcome> {
  await requireAdminSession();
  if (!memberAccessEnabled()) return fail("ยังไม่เปิดระบบสิทธิ์สมาชิก");
  const db = getSupabaseAdmin();
  if (!db) return fail(unknown);
  try {
    return await run(db);
  } catch {
    return fail(unknown);
  } finally {
    // Auth and the registry commit independently; refresh even after a partial save.
    revalidatePath("/admin/members/access");
  }
}

async function existing(db: Db, form: FormData) {
  const id = field(form, "id"), revision = field(form, "revision");
  if (!uuid.test(id) || !uuid.test(revision) || form.has("target")) return null;
  const { data, error } = await db.rpc("club_access_admin_list")
    .eq("id", id).eq("revision", revision).maybeSingle<Grant>();
  return !error && data?.id === id && data.revision === revision ? data : null;
}

// The V1.2 identity RPC checks uniqueness and confirmation. Inspect provider
// ownership as well: an email match alone is not a provisioning receipt.
function cleanIdentity(user: User | null, id: string, email: string) {
  const identity = user?.identities?.length === 1 ? user.identities[0] : null;
  return user?.id === id && user.email?.trim().toLowerCase() === email && !!user.email_confirmed_at
    && user.role === "authenticated" && !user.is_anonymous && !user.is_sso_user && !user.deleted_at
    && !user.new_email && !user.email_change_sent_at && !user.phone && !user.new_phone
    && !user.last_sign_in_at && (!user.banned_until || Date.parse(user.banned_until) <= Date.now())
    && user.app_metadata?.provider === "email" && user.app_metadata.providers?.length === 1
    && user.app_metadata.providers[0] === "email" && identity?.provider === "email"
    && identity.user_id === id && identity.id === id && identity.identity_data?.email?.toLowerCase() === email;
}

async function bind(db: Db, row: Reservation, level: Level, recovery: boolean): Promise<Outcome> {
  const pending = () => fail("ยังยืนยันการผูกบัญชีไม่ได้ ตรวจสอบรายการแล้วบันทึกอีกครั้ง", row);
  let submitted = false;
  try {
    const identity = await db.rpc("club_access_identity", { p_email: row.email });
    if (identity.error) return pending();
    let userId: string;
    if (identity.data === null) {
      const created = await db.auth.admin.createUser({ email: row.email, email_confirm: true,
        app_metadata: { ksw_enrollment_id: row.id } });
      const user = created.data.user;
      if (created.error || !user || !uuid.test(user.id) || !cleanIdentity(user, user.id, row.email)
          || user.app_metadata?.ksw_enrollment_id !== row.id) return pending();
      userId = user.id;
    } else {
      userId = identity.data;
      if (typeof userId !== "string" || !uuid.test(userId)) return pending();
      const { data, error } = await db.auth.admin.getUserById(userId);
      if (error || !cleanIdentity(data.user, userId, row.email)) return pending();
      const receipt = data.user?.app_metadata?.ksw_enrollment_id;
      // An independently reverified, externally recreated identity can only
      // recover the original reservation disabled. Never adopt another receipt.
      if (receipt !== row.id && !(receipt === undefined && recovery && level === "none")) {
        return fail("ยืนยันบัญชีสำหรับสิทธิ์นี้ไม่ได้ การกู้คืนบัญชีเดิมต้องเลือกไม่อนุญาตให้เข้าใช้งานก่อน", row);
      }
    }
    submitted = true;
    const bound = await db.from(table).update({ user_id: userId, ...rights(level) })
      .eq("id", row.id).eq("revision", row.revision).eq("email", row.email)
      .is("retired_at", null).is("user_id", null).eq("login_enabled", false).eq("finance_read", false)
      .select("id").single();
    if (!bound.error && bound.data?.id === row.id) return success(saved);
  } catch {
    if (!submitted) return pending();
  }
  // An ambiguous write response is not permission to adopt a concurrent edit.
  const check = await db.from(table).select("id").eq("id", row.id).eq("revision", row.revision)
    .eq("email", row.email).is("retired_at", null).is("user_id", null)
    .eq("login_enabled", false).eq("finance_read", false).maybeSingle();
  return !check.error && check.data?.id === row.id ? pending() : fail(stale);
}

function retire(db: Db, row: Reservation, email: string | null, reviewed = false) {
  return db.rpc("club_access_retire_unused", { p_id: row.id, p_revision: row.revision,
    p_old_email: row.email, p_new_email: email, p_legacy_reviewed: reviewed });
}

function refusal(code: unknown) {
  switch (code) {
    case "used": case "uncertain": return "รายการเคยเข้าสู่ระบบหรือยืนยันประวัติไม่ได้ จึงไม่เปลี่ยนทะเบียน";
    case "conflict": return "อีเมลหรือบัญชีปลายทางถูกใช้หรือจองไว้แล้ว";
    case "busy": return "รายการกำลังถูกแก้ไข กรุณาตรวจสอบทะเบียนก่อนลองอีกครั้ง";
    case "stale": return stale;
    default: return unknown;
  }
}

async function replacement(db: Db, row: Grant, email: string): Promise<Reservation | null> {
  const link = await db.from(table).select("replacement_id,retired_member_id")
    .eq("id", row.id).eq("email", row.email).not("retired_at", "is", null).single();
  if (link.error || link.data?.retired_member_id !== row.member_id || !uuid.test(link.data.replacement_id))
    return null;
  const next = await db.from(table).select(columns).eq("id", link.data.replacement_id)
    .eq("email", email).is("retired_at", null).single();
  const r = next.data;
  if (next.error || !r || r.id !== link.data.replacement_id || r.id === row.id || r.email !== email
      || r.member_id !== row.member_id || !uuid.test(r.revision) || r.user_id !== null
      || r.login_enabled !== false || r.finance_read !== false) return null;
  return r;
}

async function correct(db: Db, row: Grant, email: string, level: Level): Promise<Outcome> {
  if (row.member_id && row.status === "eligible") {
    const result = await db.rpc("club_access_replace_used_member", {
      p_id: row.id, p_revision: row.revision, p_old_email: row.email, p_new_email: email,
    }).then(value => value, () => null);
    if (!result || result.error) return fail(unknown, await replacement(db, row, email) ?? undefined);
    if (result.data === "corrected") {
      const child = await replacement(db, row, email);
      return child ? bind(db, child, level, false) : fail(stale);
    }
    // Only the database's negative use check permits trying unused correction.
    // That RPC independently checks full history; an Admin cannot override it.
    if (result.data !== "not_used") return fail(refusal(result.data));
  } else if (row.member_id && row.status !== "unbound") {
    return fail(stale);
  }
  const meta = await db.from(table).select("history_complete").eq("id", row.id)
    .eq("revision", row.revision).is("retired_at", null).single();
  if (meta.error || typeof meta.data?.history_complete !== "boolean") return fail(stale);
  const legacy = !meta.data.history_complete;
  let revoked: Reservation | undefined;
  if (legacy && (row.login_enabled || row.finance_read)) {
    const off = await db.from(table).update(rights("none")).eq("id", row.id)
      .eq("revision", row.revision).is("retired_at", null).select("id,revision,email").single();
    if (off.error || off.data?.id !== row.id || off.data.email !== row.email
        || !uuid.test(off.data.revision) || off.data.revision === row.revision) return fail(stale);
    revoked = off.data;
  }
  const source = revoked ?? row;
  let retired;
  try {
    retired = await retire(db, source, email);
    // Only this RPC outcome permits the attested second call. The same person,
    // revision, addresses and independently verified draft apply to both.
    if (!retired.error && retired.data === "legacy_review" && legacy && row.member_id) {
      retired = await retire(db, source, email, true);
    }
  } catch {
    retired = null;
  }
  if (!retired || retired.error) {
    // The transaction may have committed before its response was lost. Return
    // an identified child for a verified retry, never bind on an unknown result.
    return fail(unknown, await replacement(db, row, email) ?? revoked);
  }
  if (retired.data !== "corrected") {
    return fail((revoked ? "ปิดสิทธิ์อีเมลเดิมแล้ว " : "") + refusal(retired.data), revoked);
  }
  const next = await replacement(db, row, email);
  return next ? bind(db, next, level, false) : fail(stale);
}

export async function saveAccess(form: FormData): Promise<Outcome> {
  return administer(async db => {
    const email = field(form, "email").trim().toLowerCase(), level = field(form, "level");
    const verified = field(form, "verified") === "on";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || (level !== "none" && level !== "member" && level !== "finance")) return fail("ตรวจสอบอีเมลและระดับสิทธิ์");
    if (!form.has("id") && !form.has("revision")) {
      const target = field(form, "target");
      if (!verified || !(target === "viewer" || uuid.test(target))) return fail("กรุณาตรวจสอบบุคคลและยืนยันอีเมล");
      const member = target === "viewer" ? null : target.toLowerCase();
      // The INSERT trigger checks active membership. Its unique constraints
      // decide the winner before any provider call, including concurrent saves.
      const { data, error } = await db.from(table).insert({ member_id: member, email }).select(columns).single();
      if (error && member && (error.code === "23505" || error.code === "23514")) {
        const offer = await db.rpc("club_access_canceled_recovery",{ p_member:member, p_email:email });
        if (!offer.error && offer.data && uuid.test(offer.data.id) && uuid.test(offer.data.revision))
          return {ok:false,message:"recovery.offer",recovery:{id:offer.data.id,revision:offer.data.revision}};
        return fail("recovery.conflict");
      }
      if (error || !data || data.member_id !== member || data.email !== email
          || !uuid.test(data.id) || !uuid.test(data.revision) || data.user_id !== null
          || data.login_enabled !== false || data.finance_read !== false)
        return fail("สร้างรายการไม่ได้ โปรดตรวจสอบสมาชิกและอีเมลที่จองไว้");
      return bind(db, data, level, false);
    }
    const row = await existing(db, form);
    if (!row) return fail(stale);
    if (email !== row.email || row.status === "unbound") {
      if (!verified) return fail("กรุณายืนยันตัวบุคคลและเจ้าของอีเมลผ่านช่องทางอื่นก่อนบันทึก");
      if (email !== row.email) return correct(db, row, email, level);
      return bind(db, row, level, true);
    }
    if (level !== "none" && row.status !== "eligible") return fail(stale);
    const desired = rights(level);
    if (row.login_enabled === desired.login_enabled && row.finance_read === desired.finance_read)
      return success("สิทธิ์ตรงกับที่เลือกแล้ว");
    const changed = await db.from(table).update(desired).eq("id", row.id).eq("revision", row.revision)
      .is("retired_at", null).not("user_id", "is", null).select("id").single();
    return !changed.error && changed.data?.id === row.id ? success(saved) : fail(stale);
  });
}

export async function cancelAccess(form: FormData): Promise<Outcome> {
  return administer(async db => {
    const row = await existing(db, form);
    if (!row) return fail(stale);
    const { data, error } = await retire(db, row, null);
    return !error && data === "canceled" ? success("ยกเลิกการลงทะเบียนแล้ว") : fail(refusal(error ? null : data));
  });
}

export async function recoverCanceledAccess(form: FormData): Promise<Outcome> {
  return administer(async db => {
    const member=field(form,"target"), email=field(form,"email").trim().toLowerCase();
    const source=field(form,"source"), revision=field(form,"sourceRevision");
    if (!uuid.test(member) || !uuid.test(source) || !uuid.test(revision) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || email.length>254 || field(form,"verified")!=="on" || field(form,"level")!=="none"
        || form.has("id") || form.has("revision")) return fail("recovery.verify");
    const step = () => db.rpc("club_access_canceled_recovery",{p_member:member,p_email:email,p_source:source,p_revision:revision});
    let result=await step();
    if (result.error || !result.data) return fail("recovery.denied");
    if (result.data.park) {
      // The provider UID and inert address come only from the locked database receipt.
      const {park,address}=result.data;
      if (!uuid.test(park) || typeof address!=="string" || !address.endsWith("@retired.invalid")
          || !uuid.test(address.split("@")[0]) || address.split("@").length!==2) return fail(unknown);
      const parked=await db.auth.admin.updateUserById(park,{email:address,email_confirm:true,ban_duration:"876000h"});
      if (parked.error || parked.data.user?.id!==park || parked.data.user.email!==address) return fail("recovery.retry");
      result=await step();
    }
    const child=result.data;
    if (result.error || !child || !uuid.test(child.id) || !uuid.test(child.revision) || child.email!==email || child.id===source)
      return fail("recovery.retry");
    const outcome=await bind(db,child,"none",false);
    return outcome.ok ? success("recovery.saved") : fail("recovery.retry",outcome.resume);
  });
}
