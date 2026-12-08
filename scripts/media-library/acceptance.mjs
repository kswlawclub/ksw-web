// Opt-in loopback acceptance. Requires an env-file-free, built copy (see the runbook).
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import { verifyReviewChanges } from "./review.mjs";

const dir = process.env.KSW_MEDIA_FIXTURE_DIR;
assert(dir && /^\/(?:private\/)?tmp\/ksw-media49\.[\w-]+$/.test(dir));
assert(!readdirSync(dir).some(name => name.startsWith(".env")));
const { chromium } = createRequire(import.meta.url)(resolve(dir,"qa/node_modules/playwright-core"));
const project = "kswmedia49" + randomUUID().slice(0,8);
const compose = (...args) => ["compose","-p",project,"-f","scripts/media-library/compose.yaml",...args];
const docker = (...args) => execFileSync("docker",compose(...args),{encoding:"utf8",timeout:120000});
const sql = input => execFileSync("docker",compose("exec","-T","db","psql","-XAtq","-v","ON_ERROR_STOP=1","-U","postgres"),{input,encoding:"utf8"}).trim();
const origin="http://127.0.0.1:49529", site="http://127.0.0.1:49530", sessionSecret="local-media-session-only";
const jwt=role=>{
  const enc=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
  const msg=enc({alg:"HS256",typ:"JWT"})+"."+enc({role,exp:Math.floor(Date.now()/1000)+600});
  return msg+"."+createHmac("sha256","isolated-media-fixture-never-a-real-secret").update(msg).digest("base64url");
};
const wait=async(test,label)=>{
  for(let n=0;n<80;n++){try{if(await test())return;}catch{} await delay(150);}
  throw Error("Timed out: "+label);
};
const objects=new Map(), evidence=resolve(dir,"evidence");
mkdirSync(evidence,{recursive:true});
let browser, app, gateway, failThumb=false, rest;
try {
  docker("up","-d","--pull","never");
  const migration=readFileSync("supabase/migrations/20261208050000_media_library_v1.sql","utf8");
  sql(migration); sql(migration); sql(readFileSync("scripts/media-library/contracts.sql","utf8"));
  console.log("PASS migration twice, legacy projection, ACLs, FK, stale revisions and idempotent selection");
  const addr=docker("port","rest","3000").trim();
  assert.match(addr,/^127\.0\.0\.1:\d+$/);rest="http://"+addr;
  gateway=createServer(async(req,res)=>{
    const json=(status,data)=>{res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify(data));};
    try {
      const path=req.url, chunks=[];
      for await(const part of req)chunks.push(part);
      const bytes=Buffer.concat(chunks);
      const role=req.headers.apikey==="fixture-service"?"service_role":"anon";
      if(path.startsWith("/rest/v1/")){
        const headers={Authorization:"Bearer "+jwt(role)};
        for(const key of ["content-type","accept","prefer","range","range-unit"])
          if(req.headers[key])headers[key]=req.headers[key];
        const r=await fetch(rest+path.slice(8),{method:req.method,headers,body:bytes.length?bytes:undefined});
        res.writeHead(r.status,Object.fromEntries([...r.headers].filter(([k])=>["content-type","content-range","preference-applied"].includes(k))));
        res.end(Buffer.from(await r.arrayBuffer()));return;
      }
      const m=path.match(/^\/storage\/v1\/object\/(?:(info|public)\/)?gallery-images\/(full|thumb)\/([\w-]+\.webp)$/);
      if(m){
        const key=m[2]+"/"+m[3],obj=objects.get(key);
        if(m[1]==="public"&&req.method==="GET"&&obj){res.writeHead(200,{"Content-Type":"image/webp"});res.end(obj);return;}
        if(role!=="service_role")return json(403,{message:"denied"});
        if(m[1]==="info"&&obj)return json(200,{name:key,size:obj.length,content_type:"image/webp"});
        if(!m[1]&&req.method==="POST"&&!obj){
          if(failThumb&&m[2]==="thumb")return json(500,{message:"synthetic thumbnail failure"});
          assert.equal((await sharp(bytes).metadata()).format,"webp");objects.set(key,bytes);
          return json(200,{Key:"gallery-images/"+key,Id:randomUUID()});
        }
      }
      if(path==="/storage/v1/object/gallery-images"&&req.method==="DELETE"&&role==="service_role"){
        for(const key of JSON.parse(bytes).prefixes)objects.delete(key);
        return json(200,[]);
      }
      return json(404,{message:"fixture resource not found"});
    }catch{if(!res.headersSent)json(500,{message:"fixture request failed"});else res.end();}
  });
  await new Promise((ok,no)=>gateway.once("error",no).listen(49529,"127.0.0.1",ok));
  const nodeBin=process.execPath;
  app=spawn(nodeBin,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","49530"],{cwd:dir,
    env:{PATH:process.env.PATH,NODE_ENV:"production",NEXT_TELEMETRY_DISABLED:"1",
      NEXT_PUBLIC_SUPABASE_URL:origin,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture-public",
      SUPABASE_SERVICE_ROLE_KEY:"fixture-service",KSW_ADMIN_SESSION_SECRET:sessionSecret},stdio:["ignore","ignore","pipe"]});
  app.stderr.on("data",()=>{});
  await wait(async()=>app.exitCode===null&&(await fetch(site+"/admin/gallery",{redirect:"manual"})).status===307,"signed-out denial");
  browser=await chromium.launch({executablePath:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    args:["--disable-background-networking","--disable-sync","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const ctx=await browser.newContext({viewport:{width:375,height:812}});
  await ctx.route(/^https?:/,route=>[origin,site].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
  const expires=String(Date.now()+600000);
  await ctx.addCookies([{name:"ksw-admin-session",value:expires+"."+createHmac("sha256",sessionSecret).update(expires).digest("hex"),url:site}]);
  const page=await ctx.newPage();page.setDefaultTimeout(6500);
  const btn=(s)=>page.getByRole("button",{name:s,exact:true});
  const main=page.getByRole("main").filter({has:page.getByRole("heading",{name:"คลังสื่อชมรม"})}).last();
  const title="ภาพทดสอบคลังสโมสร ".repeat(4).trim();
  const item=()=>page.getByRole("button",{name:new RegExp(title)});
  const status=async s=>{
    try{await page.getByRole("status").filter({hasText:s}).last().waitFor();}
    catch(e){throw Error(s+": "+(await page.getByRole("alert").allTextContents()).join(" "),{cause:e});}
  };
  const pitch='<svg width="1900" height="900" xmlns="http://www.w3.org/2000/svg"><rect width="1900" height="900" fill="#346654"/><g fill="none" stroke="#e5dec4" stroke-width="12"><rect x="40" y="40" width="1820" height="820"/><path d="M950 40v820"/><circle cx="950" cy="450" r="210"/></g></svg>';
  const pixels=await sharp(Buffer.from(pitch)).png().toBuffer();
  const input={name:"fixture.png",mimeType:"image/png",buffer:pixels};
  const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  await page.goto(site+"/admin/gallery");
  if(process.argv.includes("--review")){
    await verifyReviewChanges({page,site,origin,input,title,btn,item,status,sql,objects,evidence});
  }else{
  await btn("เพิ่มภาพ").click();
  const form=page.getByRole("dialog");
  await form.getByRole("textbox").fill(title);
  await form.locator("[name=approved]").check();
  await form.locator("[name=file]").setInputFiles({...input,buffer:Buffer.alloc(0)});
  await btn("บันทึกภาพ").click();await page.getByRole("alert").filter({hasText:"ไฟล์ภาพว่าง"}).waitFor();
  await form.locator("[name=file]").setInputFiles({...input,buffer:Buffer.from("not an image")});
  await btn("บันทึกภาพ").click();await page.getByRole("alert").filter({hasText:"ไม่สามารถอ่านไฟล์ภาพ"}).waitFor();
  assert.equal(objects.size,0);
  await form.locator("[name=file]").setInputFiles(input);
  assert(await fits());
  await form.evaluate(d=>d.scrollTo(0,0));
  await page.screenshot({path:resolve(evidence,"upload-375.png")});
  await btn("บันทึกภาพ").click();await status("บันทึกภาพแล้ว");
  assert.equal(objects.size,2);
  const keys=[...objects.keys()];
  for(const key of keys)assert.equal((await sharp(objects.get(key)).metadata()).width,key.startsWith("full/")?1600:500);
  const publicHTML=()=>fetch(site+"/gallery").then(r=>r.text());
  assert(!(await publicHTML()).includes(title));assert((await publicHTML()).includes("Legacy fixture"));
  await btn("ตำแหน่งร่าง").click();
  const thumb=keys.find(k=>k.startsWith("thumb/")), savedThumb=objects.get(thumb);
  await item().click();objects.delete(thumb);
  await btn("บันทึกตำแหน่งร่าง").click();
  await page.getByRole("alert").filter({hasText:"ไม่พบไฟล์ภาพและภาพย่อ"}).waitFor();
  assert.equal(sql("select count(*) from media_draft_slots where asset_id is not null"),"0");
  objects.set(thumb,savedThumb);
  for(const slot of ["home.hero","life.feature"]){
    await page.getByRole("combobox",{name:/ตำแหน่งร่าง/}).selectOption(slot);
    await item().click();await btn("บันทึกตำแหน่งร่าง").click();await status("บันทึกตำแหน่งร่างแล้ว");
    await wait(()=>btn("บันทึกตำแหน่งร่าง").isDisabled(),"clean selection");
  }
  assert.equal(sql("select count(distinct asset_id)||':'||count(*) from media_draft_slots where asset_id is not null"),"1:2");
  assert.equal(objects.size,2);
  for(const width of [375,390,1440]){
    await page.setViewportSize({width,height:width===1440?900:844});
    assert(await fits());
    await main.screenshot({path:resolve(evidence,"draft-"+width+".png")});
  }
  await btn("ภาพในคลัง").click();
  await main.screenshot({path:resolve(evidence,"library-1440.png")});
  await page.getByRole("combobox",{name:"กรองหมวดหมู่"}).selectOption("training");
  await page.getByText("ไม่พบภาพที่ตรงกับตัวกรอง").waitFor();
  await page.getByRole("combobox",{name:"กรองหมวดหมู่"}).selectOption("");
  await page.getByRole("searchbox").fill("ไม่พบภาพสมมติ");await page.getByText("ไม่พบภาพที่ตรงกับตัวกรอง").waitFor();
  await page.getByRole("searchbox").fill("");
  await item().click();page.once("dialog",d=>d.accept());await btn("เก็บเข้าคลัง").click();
  await page.getByRole("alert").filter({hasText:"ยังมีตำแหน่งใช้ภาพนี้"}).waitFor();
  await form.locator("[name=is_active]").check();
  await btn("บันทึกภาพ").click();await status("บันทึกภาพแล้ว");
  assert((await publicHTML()).includes(title));
  await item().click();await form.locator("[name=is_active]").uncheck();await btn("บันทึกภาพ").click();await status("บันทึกภาพแล้ว");
  assert(!(await publicHTML()).includes(title));
  await item().click();await form.locator("[name=file]").setInputFiles(input);
  failThumb=true;await btn("บันทึกภาพ").click();
  await page.getByRole("alert").filter({hasText:"อัปโหลดภาพไม่ครบ"}).waitFor();
  assert.deepEqual([...objects.keys()],keys);
  assert(sql("select image_url from gallery_items where media_state='ready'").endsWith(keys[0]));
  failThumb=false;await btn("บันทึกภาพ").click();await status("บันทึกภาพแล้ว");
  assert.equal(objects.size,4);assert(!sql("select image_url from gallery_items where media_state='ready'").endsWith(keys[0]));
  assert.equal(sql("select count(distinct asset_id)||':'||count(*) from media_draft_slots where asset_id is not null"),"1:2");
  console.log("PASS real Admin upload 1600/500, stable reuse twice, publish/unpublish, archive block, partial/successful replacement, search, 375/390/1440. Synthetic screenshots:",evidence);
  }
} finally {
  await browser?.close();
  if(app&&app.exitCode===null&&app.signalCode===null){
    const ended=new Promise(ok=>app.once("exit",ok));app.kill("SIGTERM");await ended;
  }
  if(gateway?.listening){gateway.closeAllConnections();await new Promise(ok=>gateway.close(ok));}
  docker("down","--volumes","--remove-orphans");
}
