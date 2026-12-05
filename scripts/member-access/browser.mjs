import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

export async function verifyBrowser({base,fixture,admin,sql,until,legacyMember}) {
  for (const url of [base,fixture]) assert.equal(new URL(url).hostname,"127.0.0.1");
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
  const browser=await chromium.launch({headless:true, executablePath:process.env.KSW_CHROMIUM,
    args:["--disable-background-networking","--disable-sync","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  try {
    const out="docs/evidence/issue-13-v12";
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
        const manage="/admin/members/access", addr="view"+width+"@example.invalid";
        const wrong="wrong"+width+"@example.invalid", corrected="correct"+width+"@example.invalid";
        const member=randomUUID();
        sql(`insert into public.club_members values('${member}','Browser fixture ${width}',true,now())`);
        await a.goto(base+"/club-finance");
        await a.getByText(/เฉพาะผู้ดูแล/).first().waitFor();
        await nav(a,"Admin",true);
        await a.goto(base+manage+"?status=saved");
        assert.equal(await a.locator("main [role=status]").count(),0,"a URL cannot claim success");
        const provision="เปิดสิทธิ์เข้าสู่ระบบ", correct="แก้ไขอีเมล", cancel="ยกเลิกการลงทะเบียน";
        const recover="กู้คืนการผูกบัญชี", change="กำหนดสิทธิ์", revoke="เพิกถอนสิทธิ์";
        const registry=a.locator("main");
        const result=(op,ok=true)=>registry.getByRole(ok?"status":"alert").filter({hasText:op+(ok?"สำเร็จ:":"ไม่สำเร็จ:")}).waitFor();
        const entry=address=>registry.getByRole("article",{name:address,exact:true});
        const open=async(row,op)=>{
          await activate(row.getByRole("button",{name:op,exact:true}));
          return row.getByRole("form",{name:op,exact:true});
        };
        const save=(form,op)=>activate(form.getByRole("button",{name:op,exact:true}));
        const provisionForm=registry.getByRole("form",{name:provision});
        const prepare=async(address,finance)=>{
          await provisionForm.getByRole("combobox",{name:/^บุคคล/}).selectOption(member);
          await provisionForm.getByLabel("อีเมลที่ตรวจสอบเจ้าของแล้ว").fill(address);
          await provisionForm.getByRole("combobox",{name:/^สิทธิ์เริ่มต้น/}).selectOption(finance);
        };
        const confirm=form=>form.locator('[name="confirmed"]').check();
        if(width===1440){
          const legacy="legacy-typo@example.invalid", fresh="replacement@example.invalid";
          const row=entry(legacy), reviewed="เปลี่ยนอีเมลทะเบียนเดิมหลังตรวจตัวสมาชิก";
          const attempt=async(form,op)=>{
            await form.locator('[name="old_email"]').fill(legacy);
            await form.locator('[name="new_email"]').fill(fresh);
            await form.locator('[name="verified"]').check();
            await confirm(form); await save(form,op);
          };
          await attempt(await open(row,correct),correct); await result(correct,false);
          const review=await open(row,reviewed);
          await review.locator('[name="identity_verified"]').check();
          await review.locator('[name="member_suffix"]').fill("00000000"===legacyMember.slice(-8)?"ffffffff":"00000000");
          await attempt(review,reviewed); await result(reviewed,false);
          await review.locator('[name="member_suffix"]').fill(legacyMember.slice(-8));
          await save(review,reviewed); await result(reviewed);
          await entry(fresh).getByText("ไม่มีสิทธิ์การเงิน",{exact:true}).waitFor();
          assert.equal(sql(`select retirement_basis from club_access_grants where email='${legacy}'`),"legacy_member_reverified");
        }
        const bind=async(row,address,evidence)=>{
          const form=await open(row,recover);
          await form.getByLabel("ยืนยันอีเมลเดิม").fill(address);
          await form.getByLabel(/ตรวจสอบว่าเป็นบุคคลเดิม/).check();
          await snap(a,evidence);
          await save(form,recover); await result(recover);
          await row.getByText("เข้าสู่ระบบไม่ได้",{exact:true}).waitFor();
          await row.getByText("ไม่มีสิทธิ์การเงิน",{exact:true}).waitFor();
          await row.getByText("ผูกบัญชีแล้ว",{exact:true}).waitFor();
        };
        const grant=async(row,mode)=>{
          const form=await open(row,change);
          await form.getByLabel("สิทธิ์ใช้งาน").selectOption(mode);
          await confirm(form); await save(form,change); await result(change);
        };
        await prepare(wrong,"off");
        await save(provisionForm,provision);
        assert.equal(await provisionForm.locator('[name="confirmed"]').evaluate(el=>el.validity.valueMissing),true);
        assert.equal(await provisionForm.getByLabel("อีเมลที่ตรวจสอบเจ้าของแล้ว").inputValue(),wrong);
        await confirm(provisionForm);

        // Hold only the real loopback action; resume it unchanged once pending UI is observed.
        let release, posts=0;
        const held=new Promise(resolve=>{release=resolve;});
        const route=url=>url.origin===base && url.pathname===manage;
        const gate=async r=>{
          if(r.request().method()==="POST" && r.request().headers()["next-action"]){
            posts++; await held;
          }
          await r.fallback();
        };
        await a.route(route,gate);
        try {
          await save(provisionForm,provision);
          await until(()=>posts===1,"held loopback admin action");
          const busy=provisionForm.getByRole("button",{name:"กำลังบันทึก…"});
          await busy.waitFor();
          assert.ok(await busy.isDisabled());
          assert.ok(await busy.locator("svg").isVisible(),"pending spinner");
          await snap(a,"pending");
          await provisionForm.evaluate(form=>form.requestSubmit());
          release();
          await result(provision);
          assert.equal(posts,1,"only one provision POST");
        } finally { release(); await a.unroute(route,gate); }
        const initial=entry(wrong);
        await initial.getByText("เข้าสู่ระบบได้",{exact:true}).waitFor();
        await initial.getByText("ไม่มีสิทธิ์การเงิน",{exact:true}).waitFor();
        const correction=await open(initial,correct);
        await correction.getByLabel(/พิมพ์อีเมลเดิม/).fill(corrected);
        await correction.getByLabel("อีเมลใหม่",{exact:true}).fill(corrected);
        await correction.getByLabel(/ผ่านช่องทางอื่น/).check();
        await confirm(correction); await save(correction,correct); await result(correct,false);
        assert.equal(await correction.locator('[name="old_email"]').inputValue(),corrected);
        assert.equal(await correction.locator('[name="new_email"]').inputValue(),corrected);
        assert.ok(await correction.locator('[name="verified"]').isChecked());
        assert.ok(await correction.locator('[name="confirmed"]').isChecked());
        await snap(a,"correction-feedback");
        await correction.getByLabel(/พิมพ์อีเมลเดิม/).fill(wrong);
        await save(correction,correct); await result(correct);
        await initial.waitFor({state:"detached"});
        const replacement=entry(corrected);
        await replacement.getByText("รอผูกบัญชี",{exact:true}).waitFor();
        await bind(replacement,corrected,"corrected-recovery");
        await grant(replacement,"finance");
        await replacement.getByText("อ่านการเงินได้",{exact:true}).waitFor();
        const revocation=await open(replacement,revoke);
        await confirm(revocation); await save(revocation,revoke); await result(revoke);
        await replacement.getByText("เข้าสู่ระบบไม่ได้",{exact:true}).waitFor();
        const cancellation=await open(replacement,cancel);
        await cancellation.getByLabel(/พิมพ์อีเมลเดิม/).fill(corrected);
        await confirm(cancellation); await save(cancellation,cancel);
        await replacement.waitFor({state:"detached"}); await result(cancel);
        await prepare(addr,"on"); await confirm(provisionForm);
        await save(provisionForm,provision); await result(provision);
        const row=entry(addr);
        await row.getByText("อ่านการเงินได้",{exact:true}).waitFor();
        assert.equal(sql(`select member_id from club_access_grants where email='${addr}'`),member);
        if(touch) {
          assert.ok(await row.getByRole("heading").evaluate(el=>el.offsetHeight < 40),"short synthetic email must fit on a line");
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
        await bind(row,addr,"recovery"); await grant(row,"login");
        await row.getByText("เข้าสู่ระบบได้",{exact:true}).waitFor();
        await row.getByText("ไม่มีสิทธิ์การเงิน",{exact:true}).waitFor();
        await login("denied");
        await v.getByText("บัญชีนี้ยังไม่มีสิทธิ์อ่านข้อมูลการเงิน").waitFor();
        await v.goto(base+"/club-finance");await v.waitForURL(base+"/member");
        await nav(v,"บัญชีสมาชิก",false);await snap(v,"denied");
        console.log("PASS browser viewport",width,"pending, validation, correction, cancellation, re-enrollment, revoke, OTP, finance allow/deny, recovery, menu, logout");
      } finally {await vc.close();await ac.close();}
    }
  } finally {await browser.close();}
}
