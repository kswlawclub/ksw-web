"use server";

import {randomUUID} from "node:crypto";
import {requireAdminSession} from "@/lib/admin-server-auth";
import {categories,placements,revision,uuid,type Draft,type Library,type MediaResult,type Slot} from "@/lib/gallery-media";
import {connectManagedMedia} from "@/lib/managed-media-server";
import {uploadPair,variantUrl,verifyPair,type Pair} from "@/lib/managed-media-images";

type Context=Awaited<ReturnType<typeof connectManagedMedia>>;
class InputError extends Error {}
function reject(message:string):never { throw new InputError(message); }
const stale="ข้อมูลเปลี่ยนแล้ว กรุณาโหลดคลังอีกครั้ง";
async function admin<T>(work:(ctx:Context)=>Promise<T>):Promise<MediaResult<T>> {
  await requireAdminSession();
  try {return {ok:true,data:await work(await connectManagedMedia())};}
  catch(e){return {ok:false,error:e instanceof InputError?e.message:"คลังสื่อยังไม่พร้อมหรือข้อมูลเปลี่ยนแล้ว กรุณาโหลดคลังอีกครั้ง"};}
}
async function current({db,store,io}:Context,id:string,rev:number,includeArchived:boolean) {
  if(!uuid(id)||!revision(rev))reject(stale);
  const [row]=await db<(Pair&{archived:boolean})[]>`select v.id,v.store,v.full_hash,v.thumb_hash,a.archived
    from managed_media.assets a join managed_media.versions v on v.id=a.version_id
    where a.id=${id} and a.revision=${rev}`;
  if(!row||(!includeArchived&&row.archived)||row.store!==store)reject(stale);
  return {row,verify:()=>verifyPair(store,row,io.read)};
}
export async function listManagedMedia():Promise<MediaResult<Library>> {
  return admin(async({db,store})=>db.begin("isolation level repeatable read read only",async tx=>{
    const slots=await tx<Draft[]>`select slot,asset_id,revision from managed_media.slots order by slot`;
    const rows=await tx`select a.*,v.store from managed_media.assets a join managed_media.versions v
      on v.id=a.version_id order by a.created_at desc,a.id`;
    return {slots:[...slots],items:rows.map(a=>{
      if(a.store!==store)throw Error("Unexpected store");
      return {id:a.id,title:a.title,category:a.category,media_revision:a.revision,media_state:a.archived?"archived" as const:"ready" as const,
        image_url:variantUrl(store,a.version_id,"full"),thumbnail_url:variantUrl(store,a.version_id,"thumb")};
    })};
  }));
}
export async function saveManagedMedia(form:FormData) {
  return admin(async ctx=>{
    const title=String(form.get("title")??"").trim(), category=String(form.get("category")??"");
    if(!title||title.length>240||!Object.hasOwn(categories,category))reject("ระบุชื่อภาพและหมวดหมู่ให้ถูกต้อง");
    if(form.get("approved")!=="on")reject("กรุณายืนยันสิทธิ์การใช้ภาพบนเว็บไซต์สาธารณะ");
    const newAsset=!form.has("id"), id=newAsset?randomUUID():String(form.get("id"));
    const rev=newAsset?0:Number(form.get("revision"));
    const old=newAsset?null:await current(ctx,id,rev,true);
    const file=form.get("file");
    let pair:Pair|null=null;
    if(file instanceof File) {
      try { pair=await uploadPair(file,ctx.store,ctx.io); }
      catch {reject("ตรวจสอบภาพไม่สำเร็จ กรุณาเลือก PNG, JPEG หรือ WebP ไม่เกิน 4 MB ข้อมูลเดิมยังไม่เปลี่ยน");}
    } else if(old)await old.verify();
    else reject("กรุณาเลือกไฟล์ภาพ");
    await ctx.db`select managed_media.save_asset(${id},${rev},${title},${category},${pair?.id??null},
      ${pair?.store??null},${pair?.full_hash??null},${pair?.thumb_hash??null})`;
    return id;
  });
}
export async function archiveManagedMedia(id:string,rev:number) {
  return admin(async({db})=>{
    if(!uuid(id)||!revision(rev))reject(stale);
    try {await db`select managed_media.archive_asset(${id},${rev})`;}
    catch(e){if((e as {code?:string}).code==="23503")reject("ยังมีตำแหน่งใช้ภาพนี้ กรุณาถอนการเลือกก่อน");throw e;}
    return null;
  });
}
export async function selectDraftMedia(slot:Slot,rev:number,id:string|null,assetRevision:number|null) {
  return admin(async ctx=>{
    if(!Object.hasOwn(placements,slot)||!revision(rev))reject(stale);
    if(id!==null)await (await current(ctx,id,assetRevision??0,false)).verify();
    await ctx.db`select managed_media.select_slot(${slot},${rev},${id},${assetRevision})`;
    return null;
  });
}
