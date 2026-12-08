"use server";

import sharp from "sharp";
import {randomUUID} from "node:crypto";
import {requireAdminSession} from "@/lib/admin-server-auth";
import {getSupabaseAdmin} from "@/lib/supabase-admin";
import {uploadProcessedImageVariants,validateImageFile} from "@/lib/admin-storage-images";
import {bucket,categories,placements,revision,uuid,variantPaths,type Asset,type Library,type MediaResult,type Slot} from "@/lib/gallery-media";

type Client=NonNullable<ReturnType<typeof getSupabaseAdmin>>;
const fields="id,title,category,image_url,thumbnail_url,sort_order,is_featured,is_active,media_state,media_revision";
const stale="ข้อมูลเปลี่ยนแล้ว กรุณาโหลดคลังอีกครั้ง";
class MediaError extends Error {}
function reject(message:string):never {throw new MediaError(message)}
async function admin<T>(work:(db:Client)=>Promise<T>):Promise<MediaResult<T>>{
  await requireAdminSession();
  try {
    if(process.env.VERCEL_ENV==="preview")reject("คลังสื่อใน Preview ปิดการเชื่อมต่อข้อมูลจริง");
    const db=getSupabaseAdmin();
    if(!db)reject("ไม่สามารถเชื่อมต่อคลังสื่อ");
    return {ok:true,data:await work(db)};
  } catch(e){
    return {ok:false,error:e instanceof MediaError?e.message:"ดำเนินการไม่สำเร็จ กรุณาโหลดคลังเพื่อตรวจสถานะก่อนลองใหม่"};
  }
}
function base(db:Client){
  return db.storage.from(bucket).getPublicUrl("full/probe.webp").data.publicUrl.slice(0,-"full/probe.webp".length);
}
async function current(db:Client,id:string,version:number){
  if(!uuid(id)||!revision(version))reject(stale);
  const {data,error}=await db.from("gallery_items").select(fields).eq("id",id).eq("media_revision",version).maybeSingle();
  if(error||!data)reject(stale);
  return data as Asset;
}
async function verifyVariants(db:Client,image:string,thumb:string|null){
  const paths=variantPaths(image,thumb,base(db));
  if(!paths)reject("ภาพนี้ไม่ใช่คู่ไฟล์ของคลังสโมสร กรุณาเลือกไฟล์ภาพใหม่");
  for(const path of paths){
    const {data,error}=await db.storage.from(bucket).info(path);
    if(error||!data||(data.contentType??data.metadata?.mimetype)!=="image/webp"||
        !((data.size??data.metadata?.size??0)>0))reject("ไม่พบไฟล์ภาพและภาพย่อที่พร้อมใช้งานครบทั้งคู่");
  }
}
export async function listGalleryItems():Promise<MediaResult<Library>>{
  return admin(async db=>{
    const slots=await db.from("media_draft_slots").select("slot,asset_id,revision").order("slot");
    if(slots.error||slots.data?.length!==Object.keys(placements).length)reject("โหลดตำแหน่งร่างไม่สำเร็จ");
    const items:Asset[]=[];
    for(let start=0;;start+=200){
      const {data,error}=await db.from("gallery_items").select(fields).order("sort_order",{ascending:true,nullsFirst:false})
        .order("created_at",{ascending:false}).order("id").range(start,start+199);
      if(error||!data)reject("โหลดคลังภาพไม่สำเร็จ");
      for(const item of data as Asset[]){
        // Unverified legacy URLs are never fetched by the Admin picker.
        const safe={...item,title:item.title||"ภาพไม่มีชื่อ",category:item.category||"other"};
        items.push(variantPaths(item.image_url,item.thumbnail_url,base(db))?safe:{...safe,image_url:"",thumbnail_url:null});
      }
      if(data.length<200)break;
    }
    return {items,slots:slots.data};
  });
}
export async function saveGalleryMedia(form:FormData){
  return admin(async db=>{
    const title=String(form.get("title")??"").trim(), category=String(form.get("category")??"");
    const rawOrder=String(form.get("sort_order")??"").trim(),sort_order=rawOrder===""?null:Number(rawOrder);
    if(!title||title.length>240||!Object.hasOwn(categories,category))reject("ระบุชื่อภาพและหมวดหมู่ให้ถูกต้อง");
    if(sort_order!==null&&(!Number.isInteger(sort_order)||Math.abs(sort_order)>2147483647))reject("ลำดับต้องเป็นจำนวนเต็ม");
    const id=String(form.get("id")??""),old=id?await current(db,id,Number(form.get("revision"))):null;
    const file=form.get("file"), hasFile=file instanceof File&&file.size>0;
    if(file instanceof File&&file.size===0&&file.name)reject("ไฟล์ภาพว่าง");
    const approved=form.get("approved")==="on",is_active=form.get("is_active")==="on",is_featured=form.get("is_featured")==="on";
    if((!old||hasFile||old.media_state==="archived"||(!old.is_active&&is_active))&&!approved)
      reject("กรุณายืนยันว่าภาพนี้ได้รับอนุญาตให้ใช้บนเว็บไซต์สาธารณะ");
    let image_url=old?.image_url??"",thumbnail_url=old?.thumbnail_url??null;
    if(hasFile){
      // Fail before touching Storage if the reviewed migration is not installed.
      if(!old){
        const {data,error}=await db.from("media_draft_slots").select("slot").eq("slot","home.hero").maybeSingle();
        if(error||!data)reject("คลังสื่อยังไม่พร้อมอัปโหลด");
      }
      if(validateImageFile(file,5*1024*1024,"5 MB"))reject("เลือก PNG, JPEG หรือ WebP ขนาดไม่เกิน 5 MB");
      let format;
      try {format=(await sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:40_000_000}).metadata()).format}
      catch {reject("ไม่สามารถอ่านไฟล์ภาพนี้ได้")}
      if(!format||!["png","jpeg","webp"].includes(format)||file.type!=="image/"+format)reject("ชนิดข้อมูลไม่ตรงกับไฟล์ภาพ");
      const name=randomUUID()+".webp";
      const result=await uploadProcessedImageVariants({supabase:db,bucketName:bucket,file,maxFileSize:5*1024*1024,maxFileSizeLabel:"5 MB",
        variants:[{key:"full",width:1600,path:"full/"+name},{key:"thumb",width:500,path:"thumb/"+name}]});
      if(!result.ok||!result.uploads?.full||!result.uploads.thumb)reject("อัปโหลดภาพไม่ครบ ข้อมูลภาพเดิมยังไม่เปลี่ยน");
      image_url=result.uploads.full.publicUrl;thumbnail_url=result.uploads.thumb.publicUrl;
    } else if(!old)reject("กรุณาเลือกไฟล์ภาพ");
    const media_state=approved?"ready":old!.media_state;
    if(media_state==="ready")await verifyVariants(db,image_url,thumbnail_url);
    const payload={title,category,image_url,thumbnail_url,sort_order,is_featured,is_active,media_state};
    const query=old?db.from("gallery_items").update(payload).eq("id",old.id).eq("media_revision",old.media_revision):
      db.from("gallery_items").insert(payload);
    const written=await query.select("id").maybeSingle();
    if(written.error||!written.data)reject("บันทึกไม่สำเร็จหรือข้อมูลเปลี่ยนแล้ว กรุณาโหลดคลังอีกครั้ง");
    return written.data.id as string;
  });
}
export async function archiveGalleryMedia(id:string,version:number){
  return admin(async db=>{
    await current(db,id,version);
    const {error,data}=await db.from("gallery_items").update({media_state:"archived",is_active:false})
      .eq("id",id).eq("media_revision",version).select("id").maybeSingle();
    if(error?.code==="23503")reject("ยังมีตำแหน่งใช้ภาพนี้ กรุณาเปลี่ยนหรือถอนการเลือกก่อน");
    if(error||!data)reject(stale);
    return null;
  });
}
export async function selectDraftMedia(slot:Slot,slotVersion:number,id:string|null,assetVersion:number|null){
  return admin(async db=>{
    if(!Object.hasOwn(placements,slot)||!revision(slotVersion))reject(stale);
    if(id!==null){
      const asset=await current(db,id,assetVersion??0);
      if(asset.media_state!=="ready")reject("ภาพนี้ยังไม่พร้อมให้เลือกใช้");
      await verifyVariants(db,asset.image_url,asset.thumbnail_url);
    }
    const {error}=await db.rpc("select_draft_media",{p_slot:slot,p_slot_revision:slotVersion,p_asset:id,p_asset_revision:assetVersion});
    if(error)reject(stale);
    return null;
  });
}
