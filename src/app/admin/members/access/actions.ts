"use server";
import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { memberAccessEnabled } from "@/lib/member-access";

const path = "/admin/members/access";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const field = (form: FormData, key: string) => String(form.get(key) ?? "");
const address = (form: FormData, key: string) => field(form,key).trim().toLowerCase();
const validEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const result = (ok: boolean, message: string, legacyReview = false) => ({ok,message,legacyReview});
type Db = NonNullable<ReturnType<typeof getSupabaseAdmin>>;
type Reservation = {id:string; revision:string; email:string};

async function administer(run: (db: Db)=>Promise<ReturnType<typeof result>>) {
  await requireAdminSession();
  if (!memberAccessEnabled()) return result(false,"ยังไม่เปิดระบบสิทธิ์สมาชิก");
  try {
    const db = getSupabaseAdmin();
    if (db) {
      const outcome = await run(db);
      // A reservation may have committed even if Auth or the binding step failed.
      revalidatePath(path);
      return outcome;
    }
  } catch { /* Do not expose provider details, or promise that a write was rolled back. */ }
  return result(false,"ยืนยันผลไม่ได้ กรุณาตรวจสอบทะเบียนก่อนลองอีกครั้ง");
}

async function bind(db: Db, row: Reservation, login: boolean, finance: boolean) {
  const identity = await db.rpc("club_access_identity",{p_email:row.email});
  if (identity.error) return false;
  let userId = identity.data;
  if (!userId) {
    const created = await db.auth.admin.createUser({email:row.email, email_confirm:true,
      app_metadata:{ksw_enrollment_id:row.id}});
    userId = !created.error && created.data.user?.id;
  }
  if (typeof userId !== "string" || !uuid.test(userId)) return false;
  const saved = await db.from("club_access_grants").update({user_id:userId,login_enabled:login,finance_read:finance})
    .eq("id",row.id).eq("revision",row.revision).is("user_id",null).select("id").single();
  return !saved.error && saved.data?.id === row.id;
}

export async function provisionAccess(form: FormData) {
  return administer(async db=>{
    const email=address(form,"email"), target=field(form,"target");
    if (!validEmail(email) || !(target==="viewer" || uuid.test(target)) || !["on","off"].includes(field(form,"finance")) || form.get("confirmed")!=="on")
      return result(false,"ตรวจสอบบุคคล อีเมล และยืนยันสิทธิ์ที่เลือกก่อนบันทึก");
    const reserved=await db.from("club_access_grants").insert({member_id:target==="viewer"?null:target,email})
      .select("id,revision,email").single();
    if (reserved.error || !reserved.data) return result(false,"สร้างรายการไม่ได้ โปรดตรวจสอบว่าบุคคลหรืออีเมลนี้ถูกจองหรือเลิกใช้แล้ว");
    return await bind(db,reserved.data,true,form.get("finance")==="on") ? result(true,"เปิดสิทธิ์ตามที่เลือกแล้ว") :
      result(false,"จองรายการแล้ว แต่ยังยืนยันการเปิดสิทธิ์ไม่ได้ ตรวจสอบทะเบียนก่อนกู้คืนหรือแก้ไขรายการ");
  });
}

export async function recoverAccess(form: FormData) {
  return administer(async db=>{
    const id=field(form,"id"),revision=field(form,"revision");
    if (!uuid.test(id) || !uuid.test(revision) || form.get("verified")!=="on")
      return result(false,"กรุณาตรวจสอบเจ้าของอีเมลและยืนยันก่อนกู้คืน");
    const reserved=await db.rpc("club_access_admin_list").eq("id",id).eq("revision",revision).eq("status","unbound").maybeSingle();
    const row=reserved.data as Reservation|null;
    return !reserved.error && row && row.email===address(form,"email") && await bind(db,row,false,false)
      ? result(true,"ผูกบัญชีแล้ว ยังไม่เปิดสิทธิ์เข้าสู่ระบบหรืออ่านการเงิน")
      : result(false,"กู้คืนไม่ได้ ตรวจสอบอีเมลเดิม ตัวตน และสถานะล่าสุดของรายการ");
  });
}

export async function changeAccess(form: FormData) {
  return administer(async db=>{
    const id=field(form,"id"),revision=field(form,"revision"),mode=field(form,"mode");
    if (!uuid.test(id) || !uuid.test(revision) || !["revoke","login","finance"].includes(mode) || form.get("confirmed")!=="on")
      return result(false,"กรุณาเลือกและยืนยันการเปลี่ยนสิทธิ์");
    const saved=await db.from("club_access_grants").update({login_enabled:mode!=="revoke",finance_read:mode==="finance"})
      .eq("id",id).eq("revision",revision).not("user_id","is",null).select("id").single();
    if (saved.error || saved.data?.id!==id) return result(false,"เปลี่ยนสิทธิ์ไม่ได้ ตรวจสอบสถานะล่าสุดและตัวตนของบัญชี");
    return result(true,mode==="revoke"?"เพิกถอนสิทธิ์และยกเลิกเซสชันเดิมแล้ว":"บันทึกสิทธิ์ใหม่แล้ว ต้องเข้าสู่ระบบด้วย OTP ใหม่");
  });
}

export async function retireAccess(form: FormData) {
  return administer(async db=>{
    const id=field(form,"id"),revision=field(form,"revision"),op=field(form,"operation");
    const oldEmail=address(form,"old_email"),newEmail=address(form,"new_email");
    const reviewed = op==="replace_legacy";
    if (!uuid.test(id) || !uuid.test(revision) || !validEmail(oldEmail) || form.get("confirmed")!=="on" ||
        (!reviewed && op!=="correct" && op!=="cancel")) return result(false,"ตรวจสอบรายการ อีเมลเดิม และยืนยันการดำเนินการ");
    if (op!=="cancel" && (!validEmail(newEmail) || newEmail===oldEmail || form.get("verified")!=="on"))
      return result(false,"กรอกอีเมลใหม่ที่ต่างจากเดิม และยืนยันว่าตรวจสอบเจ้าของอีเมลใหม่แล้ว");
    if (reviewed) {
      if (form.get("identity_verified")!=="on") return result(false,"กรุณายืนยันตัวสมาชิกผ่านช่องทางที่เชื่อถือได้แยกจากอีเมล");
      const {data,error}=await db.rpc("club_access_admin_list").eq("id",id).eq("revision",revision)
        .maybeSingle<{member_id:string|null; login_enabled:boolean; finance_read:boolean}>();
      if (error || !data?.member_id || data.login_enabled || data.finance_read ||
          !/^[0-9a-f]{8}$/.test(field(form,"member_suffix")) || data.member_id.slice(-8)!==field(form,"member_suffix"))
        return result(false,"ตรวจสอบรหัสสมาชิกและสถานะการเพิกถอนก่อนยืนยันอีกครั้ง");
    }
    const retired=await db.rpc("club_access_retire_unused",{
      p_id:id,p_revision:revision,p_old_email:oldEmail,p_new_email:op==="cancel"?null:newEmail,p_legacy_reviewed:reviewed,
    });
    if (!retired.error) {
      if (op!=="cancel" && retired.data==="corrected") return result(true,"จองอีเมลใหม่แล้ว ยังไม่มีสิทธิ์ กรุณาผูกบัญชีและเลือกสิทธิ์ใหม่");
      if (op==="cancel" && retired.data==="canceled") return result(true,"ยกเลิกรายการแล้ว สามารถเลือกสมาชิกเดิมเพื่อลงทะเบียนด้วยอีเมลที่ถูกต้องได้");
      if (retired.data==="used" || retired.data==="uncertain")
        return result(false,"รายการเคยเข้าสู่ระบบ หรือยืนยันประวัติไม่ได้ จึงไม่แก้ไขหรือยกเลิก โปรดกู้คืนโดยตรวจสอบตัวตนแยกต่างหาก");
      if (retired.data==="legacy_review" && op==="correct") return result(false,"ทะเบียนเดิมไม่มีประวัติครบตลอดอายุบัญชี ต้องตรวจตัวสมาชิกอีกครั้งก่อนเปลี่ยนอีเมล ไม่มีการเปลี่ยนสิทธิ์",true);
      if (retired.data==="busy") return result(false,"รายการกำลังถูกแก้ไข กรุณาตรวจสอบทะเบียนล่าสุดก่อนลองอีกครั้ง");
      if (retired.data==="conflict") return result(false,"อีเมลหรือบัญชีปลายทางถูกใช้หรือจองไว้แล้ว รายการเดิมไม่เปลี่ยน");
      if (retired.data==="stale") return result(false,"รายการเปลี่ยนแล้ว ตรวจสอบสถานะล่าสุดก่อนลองอีกครั้ง");
    }
    return result(false,"ยืนยันผลไม่ได้ กรุณาตรวจสอบทะเบียนก่อนลองอีกครั้ง");
  });
}
