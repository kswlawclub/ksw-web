import "server-only";
import {put} from "@vercel/blob";
import postgres from "postgres";
import {placements} from "./gallery-media";

let writer:ReturnType<typeof postgres>|undefined;
export async function connectManagedMedia() {
  // Never use SDK credential discovery, the default DB connection, or hosted Preview.
  if(process.env.VERCEL_ENV!=="production"||process.env.KSW_MEDIA_ENABLED!=="1")throw Error("Media disabled");
  const release=process.env.KSW_MEDIA_RELEASE_SHA;
  if(!release||!/^([a-f0-9]{40})$/.test(release)||release!==process.env.VERCEL_GIT_COMMIT_SHA)throw Error("Unapproved revision");
  if(process.env.VERCEL_BLOB_API_URL||process.env.NEXT_PUBLIC_VERCEL_BLOB_API_URL)throw Error("Unexpected Blob endpoint");
  const token=process.env.KSW_MEDIA_BLOB_TOKEN,store=process.env.KSW_MEDIA_STORE;
  const database=process.env.KSW_MEDIA_DATABASE_URL;
  if(!token||!store||!database||!/^vercel_blob_rw_[a-zA-Z0-9]+_[^\s]+$/.test(token)||
    !/^[a-z0-9]{1,64}$/.test(store)||token.split("_")[3].toLowerCase()!==store)throw Error("Media unavailable");
  const url=new URL(database);
  if(!["postgres:","postgresql:"].includes(url.protocol)||!/^ksw_media_writer(?:\.[a-z0-9]+)?$/.test(url.username)||
    !url.password||url.search||url.hash)throw Error("Invalid writer configuration");
  writer??=postgres(database,{ssl:"verify-full",max:2,prepare:false,idle_timeout:15,connect_timeout:5});
  const db=writer;
  const slots=await db`select slot,asset_id,revision from managed_media.slots where current_user='ksw_media_writer' order by slot`;
  if(slots.length!==4||slots.some(s=>!Object.hasOwn(placements,s.slot)))throw Error("Media unavailable");
  return {db,store,slots,io:{
    async write(path:string,bytes:Buffer) {
      return (await put(path,bytes,{access:"public",token,contentType:"image/webp",allowOverwrite:false,addRandomSuffix:false})).url;
    },
    async read(url:string) {
      const res=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
      if(!res.ok||res.headers.get("content-type")?.split(";")[0]!=="image/webp")throw Error("Variant unavailable");
      return new Uint8Array(await res.arrayBuffer());
    }
  }};
}
