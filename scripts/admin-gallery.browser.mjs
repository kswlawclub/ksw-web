// Exercise the built Admin page and its existing actions against loopback fixtures only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import next from "next";
import sharp from "sharp";

const fixture = "http://127.0.0.1:49517", password = randomUUID();
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: fixture, SUPABASE_SERVICE_ROLE_KEY: "fixture-only",
  KSW_ADMIN_PASSWORD: password, KSW_ADMIN_SESSION_SECRET: randomUUID(), NEXT_TELEMETRY_DISABLED: "1" });
const nativeFetch = globalThis.fetch, allowed = new Set([fixture]);
globalThis.fetch = (input, init) => {
  assert(allowed.has(new URL(input instanceof Request ? input.url : input).origin), "Unexpected external request");
  return nativeFetch(input, init);
};
const seeds = [
  ["ซ้อมเช้า Training", "training", true, false], ["Matchday นัดเปิดสนาม", "matchday", true, true],
  ["MATCHDAY ก่อนแข่ง", "matchday", false, true], ["ภาพทีมชุดเหย้า", "team-photo", true, false],
];
const source = seeds.map(([title, category, is_active, is_featured], i) => ({
  id: randomUUID(), title, category, is_active, is_featured, sort_order: i === 3 ? null : i + 1,
  created_at: "2026-01-10T08:00:00Z", image_url: "/fixture-photo/" + i, thumbnail_url: null,
}));
let rows, reads = 0, fail = false, hold, browser, app, server;
const writes = [], uploads = [];
const db = createServer(async (req, res) => {
  const u = new URL(req.url, fixture);
  const send = (status, data) => { res.writeHead(status, { "Content-Type":"application/json" }); res.end(JSON.stringify(data)); };
  if (req.headers.apikey !== "fixture-only") return send(403, {});
  if (u.pathname.startsWith("/storage/v1/object/gallery-images/") && req.method === "POST") {
    for await (const chunk of req) void chunk;
    uploads.push(u.pathname); return send(200, { Key:u.pathname });
  }
  if (u.pathname !== "/rest/v1/gallery_items") return send(404, {});
  if (req.method === "GET") {
    reads++; if (hold) await hold;
    if (fail) return send(400, { message:"fixture list error" });
    assert.equal(u.searchParams.get("order"), "sort_order.asc.nullslast,created_at.desc");
    return send(200, rows);
  }
  const parts=[]; for await (const part of req) parts.push(part);
  const id = u.searchParams.get("id")?.slice(3);
  const body = parts.length ? JSON.parse(Buffer.concat(parts).toString()) : null;
  writes.push({method:req.method,id});
  if (req.method === "PATCH") Object.assign(rows.find(row=>row.id===id), body);
  else if (req.method === "POST") rows.push({...body,id:randomUUID(),created_at:source[0].created_at});
  else if (req.method === "DELETE") rows = rows.filter(row=>row.id!==id);
  else return send(405,{});
  return send(200,{});
});

try {
  db.listen(49517,"127.0.0.1"); await once(db,"listening");
  app=next({dev:false,hostname:"127.0.0.1"}); await app.prepare();
  server=createServer(app.getRequestHandler()); server.listen(0,"127.0.0.1"); await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port; allowed.add(base);
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
  browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-background-networking","--disable-sync","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const image=await sharp({create:{width:64,height:48,channels:3,background:"#335b50"}}).png().toBuffer();
  let session;
  for (const [width,height] of [[1440,900],[390,844],[320,740]]) {
    rows=structuredClone(source);
    const ctx=await browser.newContext({viewport:{width,height},storageState:session,hasTouch:width<600,serviceWorkers:"block",reducedMotion:"reduce"});
    try {
      ctx.setDefaultTimeout(9000);
      await ctx.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin!==base) return route.abort();
        if(u.pathname.startsWith("/fixture-photo/")) {
          const shade=["#345c4b","#28526b","#7f4937","#384862"][Number(u.pathname.split("/").at(-1))];
          return route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 72"><rect width="96" height="72" fill="'+shade+'"/><g stroke="#faf6dc" stroke-width="1.3" fill="none"><rect x="8" y="7" width="80" height="58"/><path d="M48 7v58M8 23h12v26H8m80-26H76v26h12"/><circle cx="48" cy="36" r="9"/></g></svg>'});
        }
        return route.continue();
      });
      const p=await ctx.newPage();
      if(!session){
        await p.goto(base+"/admin/gallery"); assert.equal(new URL(p.url()).pathname,"/admin/login"); assert.equal(reads,0);
        await p.getByLabel("รหัสผ่าน").fill(password); await p.getByRole("button",{name:"เข้าสู่ระบบ",exact:true}).click();
        await p.waitForURL(base+"/admin"); session=await ctx.storageState();
      }
      let release; hold=new Promise(resolve=>{release=resolve;});
      await p.goto(base+"/admin/gallery",{waitUntil:"domcontentloaded"});
      await p.getByText("กำลังโหลดรายการภาพ…",{exact:true}).waitFor();release();hold=null;
      const toolbar=p.getByRole("search"), query=toolbar.getByRole("searchbox"), form=p.locator("#gallery-editor");
      const category=toolbar.getByLabel("หมวดหมู่"), active=toolbar.getByLabel("สถานะ"), featured=toolbar.getByLabel("ภาพเด่น");
      const count=(n,total=4)=>p.getByText("แสดง "+n+" จาก "+total+" ภาพ",{exact:true}).waitFor();
      const clear=p.getByRole("button",{name:"ล้างตัวกรอง"}), titles=p.locator("main li h3");
      const fit=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
      async function capture(state){
        if(!process.env.KSW_QA_OUTPUT)return;
        await mkdir(process.env.KSW_QA_OUTPUT,{recursive:true});await p.evaluate(()=>document.fonts.ready);
        await p.screenshot({path:join(process.env.KSW_QA_OUTPUT,width+"-"+state+".png")});
      }
      await count(4);assert.deepEqual(await titles.allTextContents(),source.map(x=>x.title));
      const before=reads;assert(await fit());assert(await clear.isDisabled());
      await capture("list");
      await query.fill("  ซ้อม ");await count(1);await query.fill("  maTChDay ");await count(2);
      await category.selectOption("matchday");await count(2);await active.selectOption("no");await count(1);
      await featured.selectOption("no");await count(0);await p.getByText("ไม่พบภาพที่ตรงกับการค้นหาหรือตัวกรอง").waitFor();
      await clear.click();await count(4);
      await featured.selectOption("yes");await count(2);await featured.selectOption("no");await count(2);
      await clear.click();await category.selectOption("training");await count(1);await clear.click();
      await active.selectOption("yes");await count(3);await query.fill("matchday");await featured.selectOption("yes");
      await category.selectOption("matchday");await count(1);assert.equal(reads,before);
      const id=source[1].id, title=source[1].title;
      for(const name of ["แก้ไข ","ลบ "]){
        const b=await p.getByRole("button",{name:name+title,exact:true}).boundingBox();
        assert(b.width>=44&&b.height>=44&&b.x>=0&&b.x+b.width<=width);
      }
      await p.getByRole("button",{name:"แก้ไข "+title,exact:true}).click();
      assert.equal(await form.getByLabel("ชื่อภาพ").inputValue(),title);
      assert.equal(await form.getByLabel("หมวดหมู่").inputValue(),"matchday");
      assert(await form.getByLabel("ภาพเด่น (Featured)").isChecked());assert(await fit());
      await form.scrollIntoViewIfNeeded();if(width===390)await capture("edit");
      await form.getByLabel("เปิดใช้งาน (Active)").uncheck();await form.getByRole("button",{name:"บันทึกการแก้ไข",exact:true}).click();
      await count(0);await p.getByText(/ภาพนี้ไม่ตรงกับตัวกรองปัจจุบัน/).waitFor();assert.deepEqual(writes.at(-1),{method:"PATCH",id});
      assert(!rows.find(r=>r.id===id).is_active);assert.equal(await query.inputValue(),"matchday");
      assert.equal(await category.inputValue(),"matchday");assert.equal(await active.inputValue(),"yes");assert.equal(await featured.inputValue(),"yes");
      await clear.click();await count(4);assert.equal(await p.getByText(/ภาพนี้ไม่ตรงกับตัวกรองปัจจุบัน/).count(),0);
      const del=p.getByRole("button",{name:"ลบ "+title,exact:true}), nw=writes.length;
      p.once("dialog",async d=>{assert(d.message().includes(title));await d.dismiss();});await del.click();assert.equal(writes.length,nw);
      if(width===390){
        p.once("dialog",d=>d.accept());await del.click();await count(3,3);assert.deepEqual(writes.at(-1),{method:"DELETE",id});
        await p.getByRole("button",{name:"เพิ่มภาพ",exact:true}).click();await form.getByLabel("ชื่อภาพ").fill("ภาพทดสอบใหม่");
        await form.getByLabel("ไฟล์ภาพ").setInputFiles({name:"fixture.png",mimeType:"image/png",buffer:image});
        await form.getByRole("img",{name:"ตัวอย่างภาพ"}).waitFor();await form.getByRole("button",{name:"เพิ่มภาพ",exact:true}).click();
        await count(4,4);assert.equal(writes.at(-1).method,"POST");assert.equal(rows.at(-1).title,"ภาพทดสอบใหม่");
        assert.equal(uploads.length,2);assert(uploads.some(x=>x.includes("/thumb/")));assert(uploads.some(x=>x.includes("/full/")));
      }
      if(width===320){
        rows=[];await p.reload();await p.getByText("ยังไม่มีภาพในแกลเลอรี").waitFor();await count(0,0);
        fail=true;await p.reload();await p.getByRole("alert").filter({hasText:"โหลดรายการภาพไม่สำเร็จ"}).waitFor();
        assert.equal(await p.getByText("ยังไม่มีภาพในแกลเลอรี").count(),0);fail=false;rows=structuredClone(source);
        await p.getByRole("button",{name:"ลองอีกครั้ง"}).click();await count(4);
      }
      console.log("PASS: Admin Gallery "+width+"px; filters, counts, correct actions, shape and viewport");
    } finally { await ctx.close(); }
  }
} finally {
  await browser?.close();
  if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  await app?.close();
  if(db.listening){db.closeAllConnections();await new Promise(resolve=>db.close(resolve));}
  globalThis.fetch=nativeFetch;
}
