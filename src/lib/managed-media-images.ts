import {createHash, randomUUID} from "node:crypto";
import sharp from "sharp";

export const digest=(bytes: Uint8Array)=>createHash("sha256").update(bytes).digest("hex");
export type Pair = {id:string;store:string;full_hash:string;thumb_hash:string};
type Variant = "full"|"thumb";
type IO = {
  write(path:string,bytes:Buffer):Promise<string>;
  read(url:string):Promise<Uint8Array>;
};
export function variantUrl(store:string,id:string,kind:Variant) {
  if(!/^[a-z0-9]{1,64}$/.test(store)||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))
    throw Error("Invalid managed locator");
  return `https://${store}.public.blob.vercel-storage.com/media/${id}/${kind}.webp`;
}
export async function verifyPair(store:string,pair:Pair,read:IO["read"]) {
  if(store!==pair.store)throw Error("Unexpected store");
  for(const kind of ["full","thumb"] as const)
    if(digest(await read(variantUrl(store,pair.id,kind)))!==pair[`${kind}_hash`])throw Error("Variant mismatch");
}
export async function uploadPair(file:File,store:string,io:IO):Promise<Pair> {
  if(!file.size||file.size>4*1024*1024)throw Error("Invalid file size");
  const bytes=Buffer.from(await file.arrayBuffer()), options={limitInputPixels:40_000_000};
  const {format}=await sharp(bytes,options).metadata();
  if(!format||!["png","jpeg","webp"].includes(format)||file.type!=="image/"+format)throw Error("Invalid image");
  const pair={id:randomUUID(),store,full_hash:"",thumb_hash:""};
  for(const [kind,width] of [["full",1600],["thumb",500]] as const) {
    const url=variantUrl(store,pair.id,kind);
    const body=await sharp(bytes,options).rotate().resize({width,withoutEnlargement:true}).webp({quality:82}).toBuffer();
    if(await io.write(new URL(url).pathname.slice(1),body)!==url)throw Error("Unexpected upload destination");
    pair[`${kind}_hash`]=digest(body);
  }
  await verifyPair(store,pair,io.read);
  return pair;
}
