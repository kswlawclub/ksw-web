import assert from "node:assert/strict";
import test from "node:test";
import { loadRatingModule } from "./lib/football-rating-test-support.mjs";
import { prepareSponsorLogo, LogoError } from "../src/app/admin/sponsors/sponsor-logo.ts";

const cap = 2 * 1024 * 1024;
const upload = (auth, getClient) => loadRatingModule("src/app/admin/sponsors/actions.ts", {
  "@/lib/admin-server-auth": {requireAdminSession:auth},
  "@/lib/supabase-admin": {getSupabaseAdmin:getClient},
}).uploadSponsorLogo;

function input(bytes, type="image/png") {
  const data = new FormData();
  data.set("file", new File([new Uint8Array(bytes)],"mark.png",{type}));
  return data;
}

test("upload action requires an Admin session before accessing any client", async()=>{
  let clients=0;
  const action=upload(async()=>{throw Error("Unauthorized admin session.");}, ()=>clients++);
  await assert.rejects(action(input(1)), /Unauthorized/);
  assert.equal(clients,0);
});

test("direct requests still cannot upload more than 2 MiB or bypass the MIME allowlist", async()=>{
  let sessions=0, clients=0;
  const action=upload(async()=>sessions++, ()=>clients++);
  for (const type of ["image/png","image/jpeg","image/webp","image/svg+xml"]) {
    const result=await action(input(cap+1,type));
    assert(!result.ok);
    assert.match(result.error,/2MB/);
  }
  assert.equal((await action(input(12,"text/plain"))).ok,false);
  assert.deepEqual([sessions,clients],[5,0]);
});

test("exactly 2 MiB keeps the approved bucket, MIME, extension and no-overwrite policy", async()=>{
  let calls=0;
  const storage={from(bucket) {
    assert.equal(bucket,"sponsor-logos");
    return {
      async upload(path,bytes,options) {
        calls++;
        assert.match(path,/^sponsor-\d+\.png$/);
        assert.equal(bytes.byteLength,cap);
        assert.deepEqual(options,{contentType:"image/png",upsert:false});
        return {error:null};
      },
      getPublicUrl:path=>({data:{publicUrl:"/fixture/"+path}}),
    };
  }};
  assert((await upload(async()=>{},()=>({storage}))(input(cap))).ok);
  assert.equal(calls,1);
});

test("reject excessive source bytes, SVG and pixel dimensions before browser decode", async()=>{
  const logo = (buffer,type="image/png")=>prepareSponsorLogo(
    new File([buffer],"logo",{type}),new AbortController().signal);
  await assert.rejects(logo(Buffer.alloc(16*1024*1024+1)), /16 MiB/);
  await assert.rejects(logo(Buffer.alloc(cap+1),"image/svg+xml"),/SVG/);
  const png=Buffer.alloc(32);
  png.writeUInt32BE(0x89504e47,0);
  png.write("IHDR",12);
  for (const [w,h] of [[8193,2],[4096,4097]]) {
    png.writeUInt32BE(w,16);
    png.writeUInt32BE(h,20);
    await assert.rejects(logo(png),/16 MP/);
  }
  const webp=Buffer.from("RIFF0000WEBPVP8X00000000......");
  webp.writeUInt16LE(9000,24);
  await assert.rejects(logo(webp,"image/webp"),/8192/);
  const jpg=Buffer.from("ffd8ffe1000600000000ffc0001108290029000300000000","hex");
  await assert.rejects(logo(jpg,"image/jpeg"),/8192/);
  for (const type of ["image/png","image/jpeg","image/webp","image/bmp"]) {
    await assert.rejects(logo(Buffer.alloc(32),type),LogoError);
  }
});
