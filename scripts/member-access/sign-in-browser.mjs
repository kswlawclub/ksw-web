// Run against a production build compiled with the same loopback fixture URL.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import next from "next";
import { existsSync } from "node:fs";

assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,"http://127.0.0.1:49517");
for (const file of [".env",".env.local",".env.production",".env.production.local"]) assert.ok(!existsSync(file));
const fixture = "http://127.0.0.1:49517", password = randomUUID();
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: fixture, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture-only",
  SUPABASE_SERVICE_ROLE_KEY:"fixture-only", KSW_EMAIL_INTAKE_ENABLED:"true", KSW_MEMBER_ACCESS_ENABLED:"true", KSW_ADMIN_PASSWORD:password, KSW_ADMIN_SESSION_SECRET:randomUUID(), NEXT_TELEMETRY_DISABLED:"1" });
const localOrigins = new Set([fixture]), fetchOriginal = globalThis.fetch;
globalThis.fetch = (input, init) => {
  assert(localOrigins.has(new URL(input instanceof Request ? input.url : input).origin), "Non-fixture request");
  return fetchOriginal(input, init);
};
const members=Array.from({length:53},(_,i)=>({id:"m"+i,nickname:"Demo "+String(i+1).padStart(2,"0"),
  membership_type:"extraordinary",is_active:i!==50}));
const grants=members.slice(0,52).map(({id},i)=>({id:"g"+i,revision:"r"+i,member_id:i===48?null:id,
  email:"demo"+i+"@example.invalid",login_enabled:i<49,finance_read:i===0,
  status:i===50?"inactive":i===51?"unbound":"eligible"}));
const meta=grants.map(({id,revision},i)=>({id,revision,user_id:i===51?null:"f1700000-0000-4000-8000-"+String(i).padStart(12,"0"),history_complete:i!==1}));
const inbox=[{id:"pending",member_id:"m52",state:"pending",revision:"one",created_at:"2026-01-01T00:00:00Z",email:"pending@example.invalid"}];
let refreshed=false, reads=0, unavailable=false, snapshots=0;
const errors=[];
const db=createServer((req,res)=>{
  const path=new URL(req.url,fixture).pathname;
  const send=value=>{res.setHeader("Content-Type","application/json");res.end(JSON.stringify(value));};
  if(req.method==="POST" && path.startsWith("/rest/v1/rpc/")){
    // The Admin login first lands on the overview.
    if(path.endsWith("/club_cashbook_history"))return send([]);
    if(path.endsWith("/club_access_admin_list"))return send(grants);
    if(path.endsWith("/club_first_access_report")){
      snapshots++;
      if(unavailable){res.statusCode=403;return send({message:"unavailable"});}
      return send(grants.slice(0,48).map(({id,revision},i)=>({grant_id:id,revision,confirmed:i%2===0})));
    }
    if(path.endsWith("/club_intake_status"))return send({accepting:true,revision:"gate"});
    if(path.endsWith("/club_intake_inbox"))return send(inbox);
  }
  if(req.method==="HEAD" && path==="/rest/v1/sponsors")return res.end();
  if(req.method==="GET"){
    if(path==="/rest/v1/club_members")return send(members);
    if(path==="/rest/v1/club_access_grants")return send(meta);
    const match=path.match(/^\/auth\/v1\/admin\/users\/f1700000-0000-4000-8000-(\d+)$/);
    if(match){
      const i=Number(match[1]);reads++;
      return send({id:meta[i].user_id,email:i===2&&!refreshed?"mismatch@example.invalid":grants[i].email,
        email_confirmed_at:"2024-03-01T00:00:00Z",role:"authenticated",app_metadata:i===1?{}:{ksw_enrollment_id:grants[i].id},
        user_metadata:{internal:"never-projected"},last_sign_in_at:i%2===0||i===5?"2025-12-31T19:23:01Z":null});
    }
    if(path.startsWith("/rest/v1/"))return send([]);
  }
  errors.push(req.method+" "+path);res.statusCode=403;send({});
});
let app,server,browser;
try{
  db.listen(49517,"127.0.0.1");await once(db,"listening");
  app=next({dev:false,hostname:"127.0.0.1"});await app.prepare();
  server=createServer(app.getRequestHandler());server.listen(0,"127.0.0.1");await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port;localOrigins.add(base);
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE||"playwright");
  browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-sync","--disable-background-networking","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const url=base+"/admin/members/access",output=process.env.KSW_QA_OUTPUT;
  console.log({pid:process.pid,web:server.address().port,fixture:db.address().port});
  const guest=await fetch(url,{redirect:"manual"});
  assert.equal(guest.status,307);assert.match(guest.headers.get("location"),/\/admin\/login$/);
  assert.match(guest.headers.get("cache-control"),/private.*no-store/);assert.equal(reads,0);
  if(output)await mkdir(output,{recursive:true});
  for(const width of [320,390,1440]){
    const ctx=await browser.newContext({viewport:{width,height:width===320?700:900},hasTouch:width<800,
      reducedMotion:"reduce",serviceWorkers:"block"});
    ctx.setDefaultTimeout(8000);
    await ctx.route("**/*",r=>new URL(r.request().url()).origin!==base?r.abort():
      r.request().url().includes("/api/analytics/")?r.fulfill({status:204}):r.continue());
    await ctx.addInitScript(()=>{
      Object.defineProperty(navigator,"clipboard",{value:{writeText:text=>new Promise((resolve,reject)=>{
        window.copiedText=text;window.finishCopy=ok=>ok?resolve():reject(new Error("blocked"));
      })}});
    });
    const page=await ctx.newPage();
    page.on("pageerror",e=>errors.push(e.message));
    const click=loc=>width<800?loc.tap():loc.click();
    await page.goto(base+"/admin/login");
    await page.locator("input[type=password]").fill(password);
    await click(page.locator("form button"));
    await page.waitForURL(base+"/admin");
    for(const lang of ["th","en"]){
      const en=lang==="en";
      await ctx.addCookies([{url:base,name:"ksw-admin-language",value:lang}]);
      refreshed=false;
      const before=reads,prior=snapshots,response=await page.goto(url);
      assert.equal(response.status(),200);assert.match(response.headers()["cache-control"],/private.*no-store/);
      assert.doesNotMatch(await response.text(),/f1700000-0000-|never-projected|mismatch@example|history_complete/);
      const registry=page.locator('section[aria-labelledby="registry-title"]');
      const articles=registry.locator("article"),filters=registry.locator("button[aria-pressed]");
      await registry.getByText(en?"Members with access: 48":"สมาชิกที่เข้าใช้งานได้ 48 คน").waitFor();
      assert.equal(reads-before,50);
      assert.equal(await articles.count(),52);assert.equal(await filters.count(),4);
      assert.equal(snapshots-prior,1);
      assert.equal(await articles.locator("time").count(),0);
      assert.equal(await articles.first().getByText(en?"Member access confirmed":"เข้าใช้งานระบบสมาชิกสำเร็จแล้ว").count(),1);
      assert.equal(await articles.nth(5).getByText(en?"No confirmed access yet":"ยังไม่พบการเข้าใช้งาน").count(),1);
      const cancel=en?"Cancel registration":"ยกเลิกการลงทะเบียน";
      assert.equal(await articles.nth(1).getByText(cancel).count(),0);
      assert.equal(await articles.nth(3).getByText(cancel).count(),1);
      assert.equal(await articles.nth(51).getByText(cancel).count(),1);
      assert.equal(await registry.getByText(en?"Not included in access counts":"ไม่นับในสรุปการเข้าใช้งาน").count(),4);
      assert.equal(await articles.nth(1).getByText(en?"No confirmed access yet":"ยังไม่พบการเข้าใช้งาน").count(),1);
      const capture=async label=>{
        await page.evaluate(async()=>{
          await document.fonts.ready;
          const top=window.scrollY+document.getElementById("registry-title").getBoundingClientRect().top-84;
          window.scrollTo({top,behavior:"instant"});
        });
        assert.ok(await page.evaluate(()=>document.getElementById("registry-title").getBoundingClientRect().top<innerHeight &&
          document.documentElement.scrollWidth<=innerWidth &&
          [...document.querySelectorAll('section[aria-labelledby="registry-title"] button')].every(b=>
            b.getBoundingClientRect().height>=44 && b.scrollWidth<=b.clientWidth+1)));
        if(output)await page.screenshot({path:join(output,width+"-"+lang+"-"+label+".png")});
      };
      await capture("all");
      await click(articles.nth(3).getByText(cancel));
      await page.getByRole("dialog").waitFor();
      await page.keyboard.press("Escape");
      for(const [index,count] of [[1,23],[2,24],[3,1]]){
        await click(filters.nth(index));assert.equal(await articles.count(),count);
        assert.equal(await filters.nth(index).getAttribute("aria-pressed"),"true");
        assert.equal(await page.locator('section[aria-labelledby="intake-title"] article').count(),1);
      }
      await capture("unknown");
      const copy=registry.getByRole("button",{name:en?"Copy all groups":"คัดลอกสรุปทุกกลุ่ม"});
      await click(copy);
      const working=registry.getByText(en?"Copying…":"กำลังคัดลอก…");
      assert.ok(await working.isDisabled());
      const summary=await page.evaluate(()=>window.copiedText);
      assert.equal(summary.match(/^\d+\. Demo /gm).length,48);
      assert.doesNotMatch(summary,/@|Demo (49|5\d)|finance|การเงิน|02:23|f1700000-/i);
      await page.evaluate(()=>window.finishCopy(true));
      await registry.getByText(en?"Copied":"คัดลอกแล้ว").waitFor();
      await copy.waitFor({timeout:4000});
      await click(copy);await working.waitFor();await page.evaluate(()=>window.finishCopy(false));
      const fallback=registry.locator("textarea");
      assert.equal(await fallback.inputValue(),summary);
      await capture("fallback");
      refreshed=true;
      await click(registry.getByRole("button",{name:en?"Refresh":"รีเฟรช"}));
      await filters.nth(3).waitFor({state:"detached"});
      assert.equal(await articles.count(),52);assert.equal(await fallback.count(),0);
      assert.equal(reads-before,100);
      await click(filters.nth(1));assert.equal(await articles.count(),24);
      await capture("refreshed");
      await click(registry.getByText(en?"New registration":"ลงทะเบียนใหม่"));
      assert.equal(await page.getByRole("dialog").locator('select[name="level"]').inputValue(),"none");
      await page.keyboard.press("Escape");
      unavailable=true;
      await click(registry.getByRole("button",{name:en?"Refresh":"รีเฟรช"}));
      await filters.nth(3).filter({hasText:"48"}).waitFor();
      await click(filters.nth(3));assert.equal(await articles.count(),48);
      assert.equal(snapshots-prior,3);unavailable=false;
      console.log(width,lang,"PASS");
    }
    await ctx.close();
  }
  assert.deepEqual(errors,[]);
} catch (error) {
  console.error(error);
  process.exitCode=1;
} finally {
  await browser?.close();
  for(const srv of [server,db])if(srv?.listening){
    srv.closeAllConnections();await new Promise(resolve=>srv.close(resolve));
  }
  await app?.close();
  globalThis.fetch=fetchOriginal;
}
