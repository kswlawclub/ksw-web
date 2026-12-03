"use server";

import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { satang, validDate } from "@/lib/club-cashbook";
import { isMemberId as isUuid } from "@/lib/club-members";

function field(form: FormData, name: string, max: number, required = true) {
  const value = form.get(name);
  if (typeof value !== "string" || value.trim().length > max || (required && !value.trim())) throw Error();
  return value.trim();
}

async function encodeEvidence(file: FormDataEntryValue | null) {
  if (file === null || (file instanceof File && !file.size)) return null;
  if (!(file instanceof File) || file.size > 4_000_000) throw Error();
  const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 16_000_000 });
  const meta = await image.metadata();
  if (!["jpeg","png","webp"].includes(meta.format ?? "") || (meta.pages ?? 1) > 1) throw Error();
  const bytes = await image.rotate().resize({width:1800,height:1800,fit:"inside",withoutEnlargement:true}).webp().toBuffer();
  if (bytes.length > 2_000_000) throw Error();
  return "\\x" + bytes.toString("hex");
}

export async function postCashRevision(form: FormData): Promise<{ok: boolean; message: string}> {
  await requireAdminSession();
  const db = getSupabaseAdmin();
  if (!db) return {ok:false,message:"ติดต่อฐานข้อมูลไม่ได้"};
  const request = form.get("request");
  const operation = form.get("operation");
  const entry = operation === "post" ? request : form.get("entry");
  const revision = Number(form.get("revision"));
  if (!isUuid(request) || !isUuid(entry) || !["post","correct","cancel"].includes(String(operation))
      || !Number.isSafeInteger(revision) || revision < 1 || (operation === "post") !== (revision === 1)
      || form.get("confirmed") !== "yes") return {ok:false,message:"กรุณาตรวจข้อมูลและยืนยันรายการ"};
  const identity = {entry_id:entry,revision,request_id:request,operation:String(operation)};
  let payload;
  try {
    const reason = operation === "post" ? "" : field(form,"reason",240);
    let previous;
    if (revision > 1) {
      const prior = await db.from("club_cashbook").select("kind,business_date,amount_satang,category,description,private_note,evidence_revision,operation")
        .eq("entry_id",entry).eq("revision",revision-1).maybeSingle();
      if (prior.error || !prior.data || prior.data.operation === "cancel") return {ok:false,message:"รายการเดิมไม่พร้อมให้แก้ไข กรุณาโหลดใหม่"};
      previous = prior.data;
    }
    if (operation === "cancel" && previous) {
      if (previous.kind === "opening") throw Error();
      payload = {...previous,...identity,reason};
    } else {
      const kind = field(form,"kind",8);
      const business_date = field(form,"date",10);
      const amount_satang = satang(field(form,"amount",13));
      if (!["income","expense","opening"].includes(kind) || !validDate(business_date)
        || (kind !== "opening" && amount_satang === 0)
        || (previous && (kind === "opening") !== (previous.kind === "opening"))) throw Error();
      const evidence_webp = await encodeEvidence(form.get("evidence"));
      payload = {...identity,kind,business_date,amount_satang,category:field(form,"category",80),
        description:field(form,"description",240),private_note:field(form,"note",1000,false),reason,
        evidence_webp,evidence_revision:evidence_webp ? revision : previous?.evidence_revision ?? null};
    }
  } catch {
    return {ok:false,message:"ตรวจวันที่ จำนวนเงิน ช่องที่จำเป็น และรูปหลักฐาน (JPEG, PNG หรือ WebP ไม่เกิน 4 MB)"};
  }
  const {error} = await db.from("club_cashbook").insert(payload);
  if (error) {
    if (error.code === "KC001") return {ok:false,message:"ตั้งยอดเริ่มต้นก่อนบันทึกรายรับหรือรายจ่าย (ระบุ 0 บาทได้)"};
    if (error.code === "KC002") return {ok:false,message:"วันที่รายการต้องไม่ก่อนวันที่ยอดตั้งต้นมีผล"};
    if (error.code === "KC003") return {ok:false,message:"วันที่ยอดตั้งต้นต้องไม่อยู่หลังรายการที่ยังมีผลในสมุดเงินสด"};
    if (error.code !== "23505") return {ok:false,message:"บันทึกรายการไม่ได้ กรุณาลองอีกครั้ง"};
    // A lost response can be retried. A reused key with different content must
    // report a conflict rather than claim the new edit was saved.
    const {data} = await db.from("club_cashbook").select("entry_id,revision,request_id,operation,kind,business_date,amount_satang,category,description,private_note,reason,evidence_revision,evidence_webp")
      .eq("request_id",request).maybeSingle();
    const stored: Record<string,unknown> | null = data;
    if (!stored || Object.entries(payload).some(([key,value])=>stored[key] !== value)) {
      return {ok:false,message:"รายการหรือยอดยกมามีการเปลี่ยนแปลงแล้ว กรุณาโหลดใหม่"};
    }
  }
  revalidatePath("/admin/finance");
  return {ok:true,message:"บันทึกรายการแล้ว"};
}
