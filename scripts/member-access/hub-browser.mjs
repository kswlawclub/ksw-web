import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";

export async function verifyHubBrowser({base,fixture,sql,manageAccess,until,admin,external}) {
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(fixture,"http://127.0.0.1:49517");
  const id=randomUUID(),email="hub@example.invalid";
  sql("insert into club_members(id,nickname,is_active) values('"+id+"','ทดสอบ',true)");
  assert.equal((await manageAccess({target:id,email,level:"finance",verified:"on"})).ok,true);
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE||"playwright");
  const browser=await chromium.launch({channel:"chrome",headless:true,args:[
    "--disable-sync","--disable-background-networking","--no-proxy-server",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const addCookie=(ctx,pair)=>ctx.addCookies([{url:base,name:pair.split("=")[0],value:pair.split("=")[1]}]);
  async function context(){
    const ctx=await browser.newContext({serviceWorkers:"block",hasTouch:true,reducedMotion:"reduce",viewport:{width:390,height:844}});
    await ctx.route("**/*",route=>new URL(route.request().url()).origin===base ? route.continue():route.abort());
    ctx.setDefaultTimeout(9000);
    return ctx;
  }
  const hub=base+"/member/hub", mail=fixture+"/mail/api/v1/";
  async function nextMail(previous){
    const message=await until(async()=>{
      const {messages}=await (await fetch(mail+"messages")).json();
      return messages.find(m=>m.ID!==previous && m.To.some(t=>t.Address===email))?.ID;
    },"local-only member challenge");
    const {HTML}=await (await fetch(mail+"message/"+message)).json();
    const code=HTML.match(/test code:\s*(\d{6})/)?.[1];
    assert.ok(code);
    return {message,code};
  }
  try {
    const ctx=await context();
    const p=await ctx.newPage();
    const tap=name=>p.getByRole("button",{name,exact:true}).tap();
    const input=p.locator('input[name="code"]');
    await p.goto(hub);
    await p.waitForURL(base+"/member?step=hub");
    await p.locator('input[name="email"]').fill(email);
    await tap("รับรหัสทางอีเมล");
    await input.waitFor();
    const first=await nextMail();
    await input.fill(first.code==="000000"?"000001":"000000");
    await tap("ยืนยันรหัส");
    await p.waitForURL(base+"/member?step=retry");
    const stale=await ctx.newPage();
    await stale.goto(base+"/member");
    await stale.locator('input[name="code"]').waitFor();
    await delay(1150);
    await tap("ขอรหัสใหม่");
    await p.waitForURL(base+"/member?step=code");
    const second=await nextMail(first.message);
    await stale.getByRole("button",{name:"เปลี่ยนอีเมล",exact:true}).tap();
    await stale.waitForURL(base+"/member?step=expired");
    await stale.close();
    await input.fill(second.code);
    await tap("ยืนยันรหัส");
    await p.waitForURL(hub);
    await p.getByText(/ทนายทดสอบ/).waitFor();
    assert.equal(await p.locator("main input,main form").count(),0);
    const menu=p.getByRole("banner");
    const toggle=menu.locator("button[aria-expanded]:not([aria-haspopup])");
    await toggle.tap();
    await menu.locator('a[href="/member/hub"]:visible').waitFor();
    await toggle.tap();
    await p.evaluate(()=>document.fonts.ready);
    const output=process.env.KSW_QA_OUTPUT;
    for(const width of [320,390,768,1440]){
      await p.setViewportSize({width,height:width<390?720:width<768?844:960});
      const info=await p.evaluate(()=>({
        fits:document.documentElement.scrollWidth<=innerWidth,
        tools:[...document.querySelectorAll("main a")].map(el=>[el.getAttribute("href"),el.getBoundingClientRect().height>=44]),
        crest:[...document.querySelectorAll("main img")].every(img=>img.naturalWidth>0),
        clean:!/@|\d{6}/.test([...document.querySelectorAll("body > header,main")].map(el=>el.innerText).join(" ")),
      }));
      assert.deepEqual(info,{fits:true,tools:[["/member",true],["/lineup-builder",true],["/club-finance",true]],crest:true,clean:true});
      if(output){
        await mkdir(output,{recursive:true});
        const footer=await p.getByRole("contentinfo").boundingBox();
        const clip={x:0,y:0,width,height:Math.floor(footer.y)};
        await sharp(await p.screenshot({clip,animations:"disabled"})).webp({quality:90}).toFile(join(output,"hub-"+width+".webp"));
      }
    }
    await p.locator('main a[href="/member"]').focus();
    await p.keyboard.press("Enter");
    await p.waitForURL(base+"/member");
    await p.locator('main a[href="/member/hub"]').click();
    await p.waitForURL(hub);
    const returning=await ctx.newPage();
    await returning.goto(hub);
    await returning.getByText(/ทนายทดสอบ/).waitFor();
    await returning.close();
    await addCookie(ctx,admin);
    await p.setViewportSize({width:1280,height:900});
    await p.reload();
    await menu.locator('a[href="/admin"]:visible').waitFor();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.equal(await menu.locator('a[href="/member/hub"]:visible').count(),1);
    const tools=await ctx.newPage();
    await tools.setViewportSize({width:1280,height:900});
    for (const [locale,label] of [["th","ศูนย์สมาชิก"],["en","Member Hub"],["zh-Hans","会员中心"]]) {
      await ctx.addCookies([{url:base,name:"ksw-public-language",value:locale}]);
      await tools.goto(base+"/lineup-builder");
      const header=tools.getByRole("banner");
      await header.locator('a[href="/member/hub"]:visible').waitFor();
      assert.equal(await header.locator('a[href="/member/hub"]:visible').innerText(),label);
      assert.deepEqual(await header.locator('nav:visible a').evaluateAll(links=>links.map(a=>a.pathname)),
        ["/","/team","/gallery","/partners","/competitions","/member/hub","/lineup-builder","/club-finance","/admin"]);
      assert.ok(await header.evaluate(h=>{
        const box=selector=>h.querySelector(selector).getBoundingClientRect();
        return box('a[href="/"]').right<box("nav").left && box("nav").right<=box('[aria-haspopup="menu"]').left
          && h.scrollWidth<=innerWidth;
      }),locale+" desktop navigation fits");
    }
    await tools.close();
    console.log("PASS dual public shell TH/EN/ZH including Hub, account tools and Admin");
    sql("update club_access_grants set login_enabled=false,finance_read=false where member_id='"+id+"'");
    await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await p.waitForURL(base+"/member?step=hub");
    assert.equal(await p.getByText(/ทนายทดสอบ/).count(),0);
    await ctx.close();
    const viewer=await context();
    await addCookie(viewer,external);
    const q=await viewer.newPage();
    await q.goto(hub);
    await q.waitForURL(base+"/member?step=hub-unavailable");
    await q.getByText(/ยังเปิดศูนย์สมาชิกไม่ได้/).waitFor();
    await q.locator('main a[href="/club-finance"]').waitFor();
    assert.equal(await q.locator('a[href="/member/hub"]').count(),0);
    await viewer.close();
    console.log("PASS Chromium touch + keyboard, real local OTP retry/resend/stale tab, direct return, focus revocation, viewer fallback, 320/390/768/1280/1440");
  } finally { await browser.close(); }
}
