import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

export async function verifyBrowser({base,fixture,admin,sql,until}) {
  for (const url of [base,fixture]) assert.equal(new URL(url).hostname,"127.0.0.1");
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
  const browser=await chromium.launch({headless:true, executablePath:process.env.KSW_CHROMIUM,
    args:["--disable-background-networking","--disable-sync","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  try {
    const out="docs/evidence/issue-13";
    mkdirSync(out,{recursive:true});
    for (const width of [1440,375,320]) {
      const touch=width<500, viewport={width,height:touch?812:900};
      const context=async()=>{
        const ctx=await browser.newContext({viewport,hasTouch:touch,isMobile:touch,serviceWorkers:"block"});
        await ctx.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
        await ctx.routeWebSocket("**/*",ws=>ws.close());
        return ctx;
      };
      const ac=await context(), vc=await context();
      try {
        await ac.addCookies([{name:"ksw-admin-session",value:admin.split("=")[1],url:base,httpOnly:true}]);
        const a=await ac.newPage(), v=await vc.newPage();
        const activate=async el=>{if(touch) await el.tap(); else {await el.focus();await el.press("Enter");}};
        const snap=async(p,name)=>{
          assert.deepEqual(await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[width,width],name+" overflow");
          await p.screenshot({path:out+"/"+width+"-"+name+".png",animations:"disabled"});
        };
        const nav=async(p,role,finance)=>{
          const toggle=p.getByRole("button",{name:"Toggle navigation"});
          if(touch) await activate(toggle);
          const n=p.locator("header nav:visible");
          await n.getByRole("link",{name:role,exact:true}).waitFor();
          assert.equal(await n.getByRole("link",{name:"Club Finance",exact:true}).count(),Number(finance));
          if(role!=="Admin") assert.equal(await n.getByRole("link",{name:"Admin",exact:true}).count(),0);
          await snap(p,"nav-"+(role==="Admin"?"admin":finance?"allowed":role==="บัญชีสมาชิก"?"denied":"public"));
          if(touch) await activate(toggle);
        };
        const addr="view"+width+"@example.invalid", manage="/admin/members/access";
        await a.goto(base+"/club-finance");
        await a.getByText(/เฉพาะผู้ดูแล/).first().waitFor();
        await nav(a,"Admin",true);
        await a.goto(base+manage);
        await a.getByRole("combobox",{name:/^บุคคล/}).selectOption("viewer");
        await a.getByLabel("อีเมลที่ตรวจสอบเจ้าของแล้ว").fill(addr);
        await a.getByLabel(/อนุญาตให้อ่าน/).check();
        await activate(a.getByRole("button",{name:"เปิดสิทธิ์เข้าสู่ระบบ"}));
        const row=a.locator("form").filter({has:a.getByText(addr,{exact:true})});
        await row.getByLabel("สิทธิ์ใช้งาน").waitFor();
        if(touch) {
          assert.ok(await row.locator("strong").evaluate(el=>el.offsetHeight < 40),"short synthetic email must fit on a line");
          await row.scrollIntoViewIfNeeded();
        }
        await snap(a,"editor");
        await v.goto(base+"/club-finance");
        await v.getByRole("heading",{name:"เข้าสู่ระบบสมาชิก"}).waitFor();
        await nav(v,"เข้าสู่ระบบสมาชิก",false);
        const login=async(stage)=>{
          const mailbox=async()=> (await (await fetch(fixture+"/mail/api/v1/messages")).json()).messages;
          const old=new Set((await mailbox()).map(m=>m.ID));
          const email=v.getByLabel("อีเมลที่ลงทะเบียน");
          await email.fill(addr);
          const send=v.getByRole("button",{name:"รับรหัสทางอีเมล"});
          await email.press("Tab"); assert.ok(await send.evaluate(el=>el===document.activeElement));
          await activate(send); await v.getByLabel("รหัสจากอีเมล").waitFor();
          if(stage==="allowed") await snap(v,"otp");
          const id=await until(async()=> (await mailbox()).find(m=>!old.has(m.ID)&&m.To.some(t=>t.Address===addr))?.ID,"local mailbox");
          const msg=await (await fetch(fixture+"/mail/api/v1/message/"+id)).json();
          const code=msg.HTML.match(/test code:\s*(\d+)/)?.[1];assert.ok(code);
          await email.fill(addr); await email.press("Tab");
          const field=v.getByLabel("รหัสจากอีเมล");
          assert.ok(await field.evaluate(el=>el===document.activeElement));
          await field.fill(code); await activate(v.getByRole("button",{name:"ยืนยันรหัส"}));
        };
        await login("allowed");
        await v.waitForURL(base+"/club-finance");
        await v.getByText(/เงินกองกลางคงเหลือปัจจุบัน/).first().waitFor();
        assert.equal(await v.getByText(/เฉพาะผู้ดูแล/).count(),0);
        await nav(v,"บัญชีสมาชิก",true);
        const saved=(await vc.cookies(base)).filter(c=>c.name==="ksw-member-session");
        assert.equal(saved.length,1);
        assert.ok(saved[0].httpOnly && saved[0].secure && saved[0].sameSite==="Lax");
        const remaining=saved[0].expires-Date.now()/1000;
        assert.ok(remaining>179*86400 && remaining<=180*86400);
        const reopened=await context();
        try {
          await reopened.addCookies(saved);
          const tab=await reopened.newPage();await tab.goto(base+"/club-finance");
          await tab.getByText(/เงินกองกลางคงเหลือปัจจุบัน/).first().waitFor();
          await reopened.clearCookies();await tab.reload();await tab.waitForURL(base+"/member");
        } finally {await reopened.close();}
        await v.goto(base+"/member");await activate(v.getByRole("button",{name:"ออกจากบัญชีสมาชิก"}));
        await v.getByRole("heading",{name:"เข้าสู่ระบบสมาชิก"}).waitFor();
        await v.goto(base+"/club-finance");await v.waitForURL(base+"/member");
        sql("set role auth_owner; delete from auth.users where email='"+addr+"'");
        await a.reload();
        await row.getByLabel("ยืนยันอีเมลเดิม").fill(addr);
        await row.getByLabel("ตรวจสอบว่าเป็นบุคคลเดิมแล้ว").check();
        await snap(a,"recovery");
        await activate(row.getByRole("button",{name:"กู้คืนการผูกบัญชี"}));
        const mode=row.getByLabel("สิทธิ์ใช้งาน");await mode.waitFor();assert.equal(await mode.inputValue(),"revoke");
        const previous=await row.locator('[name="revision"]').inputValue();
        await mode.selectOption("login");await activate(row.getByRole("button",{name:"บันทึกสิทธิ์"}));
        await until(async()=>await row.locator('[name="revision"]').inputValue()!==previous,"separate login grant");
        await login("denied");
        await v.getByText("บัญชีนี้ยังไม่มีสิทธิ์อ่านข้อมูลการเงิน").waitFor();
        await v.goto(base+"/club-finance");await v.waitForURL(base+"/member");
        await nav(v,"บัญชีสมาชิก",false);await snap(v,"denied");
        console.log("PASS browser viewport",width,"OTP, Admin, finance allow/deny, recovery, menu, logout");
      } finally {await vc.close();await ac.close();}
    }
  } finally {await browser.close();}
}
