import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

export async function verifyIntakeBrowser({base,admin,form,legacy,access,sql,gate,until,rev,post,pair,manageAccess,received}) {
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE||"playwright");
  const browser=await chromium.launch({channel:"chrome",headless:true,args:[
    "--disable-sync","--disable-background-networking","--no-proxy-server",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const screenshots=process.env.KSW_QA_OUTPUT;
  const button=(p,name)=>p.getByRole("button",{name,exact:true});
  async function context(){
    const c=await browser.newContext({serviceWorkers:"block",hasTouch:true,reducedMotion:"reduce",viewport:{width:390,height:844}});
    await c.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    c.setDefaultTimeout(7000);
    return c;
  }
  const capture=async(p,key,width)=>{
    await p.setViewportSize({width,height:width>800?900:width===320?690:844});
    await p.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    assert.equal(await p.locator("main:visible").count(),1);
    assert.ok(await p.locator(".mc-top:visible").count()<=1);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,key+" fits "+width);
    if(screenshots){
      // Omit the existing public contact footer from the evidence.
      const footer=await p.locator("footer").first().boundingBox({timeout:300}).catch(()=>null);
      const clip=footer ? {x:0,y:0,width,height:Math.min(footer.y,p.viewportSize().height)} : undefined;
      await p.screenshot({path:join(screenshots,key+"-"+width+".png"),animations:"disabled",clip});
    }
  };
  try {
    if(screenshots)await mkdir(screenshots,{recursive:true});
    const guest=await context(), staff=await context();
    await staff.addCookies([{url:base,name:admin.split("=")[0],value:admin.split("=")[1]}]);
    const p=await guest.newPage(),a=await staff.newPage();
    const visit=async(page,path)=>{await page.goto(base+path,{waitUntil:"networkidle"});};
    const choose=async()=>{
      await p.getByRole("combobox").fill("สอง");
      await p.getByRole("option",{name:"ทนายตัวอย่าง สอง"}).tap();
      await p.locator("#mailbox").fill("example.two@example.invalid");
    };
    await visit(p,legacy);
    await p.getByRole("combobox").waitFor();
    await button(p,"ส่งคำขอ").click();
    await p.locator("form [role=alert]").waitFor();
    await visit(p,form);
    for(const w of [320,1440,390])await capture(p,"form",w);
    await p.getByRole("combobox").fill("ตัวอย่าง");
    await capture(p,"search",390);
    await choose();
    await visit(a,access);
    const share="https://kswlawyersclub.com/email";
    const copy=button(a,"คัดลอกลิงก์");
    // Verify both paths without touching the machine's clipboard.
    await a.evaluate(()=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:{
      writeText:async value=>{document.body.dataset.copied=value;}
    }}));
    await copy.tap();
    assert.equal(await a.locator("body").getAttribute("data-copied"),share);
    await a.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error("denied");};});
    await copy.tap();
    await a.getByText(share,{exact:true}).waitFor();
    await button(a,"ปิดรับคำขอ").click();
    await button(a,"เปิดรับคำขอ").waitFor();
    assert.equal(await copy.count(),0);
    assert.equal((await post(pair(gate()))).status,410,"closed even with current revision");
    await button(a,"เปิดรับคำขอ").click();
    await button(a,"ปิดรับคำขอ").waitFor();
    assert.notEqual(gate(),rev);
    assert.equal((await post(pair(rev))).status,410);
    const stale=p.waitForResponse(r=>r.url()===base+"/api/member/email-registration"&&r.request().method()==="POST");
    await button(p,"ส่งคำขอ").tap();
    assert.equal((await stale).status(),410);
    await p.getByText("แบบฟอร์มนี้ปิดรับแล้ว",{exact:false}).waitFor();
    await visit(p,form);
    await choose();
    const submitted=p.waitForResponse(r=>r.url()===base+"/api/member/email-registration"&&r.request().method()==="POST");
    await button(p,"ส่งคำขอ").tap();
    assert.equal((await submitted).status(),202);
    await p.getByText("ส่งคำขอแล้ว",{exact:true}).waitFor();
    assert.ok(!p.url().includes("example"));
    assert.doesNotMatch(await p.locator("main").innerText(),/example\.invalid/);
    await capture(p,"receipt",390);
    await visit(p,legacy);
    await choose();
    await button(p,"ส่งคำขอ").tap();
    await p.getByText("ส่งคำขอแล้ว",{exact:true}).waitFor();
    assert.equal(sql("select count(*) from ksw_access.email_requests where email='example.two@example.invalid'"),"1");
    await visit(a,access);
    const inbox=a.getByRole("region",{name:/คำขอแจ้งอีเมล/});
    await inbox.getByText("example.two@example.invalid").waitFor();
    for(const w of [320,1440,390]) await capture(a,"inbox",w);
    const request=email=>inbox.locator("article").filter({hasText:email});
    const count=async n=>assert.equal(await inbox.locator("h2 span").innerText(),String(n));
    const first=request("example.one@example.invalid");
    await count(2);
    assert.equal(await button(inbox,"ตรวจแล้ว").count(),0);
    assert.equal(await first.getByRole("button").count(),2);
    assert.match(await first.innerText(),/ทนายตัวอย่าง หนึ่ง/);
    await button(first,"ตรวจและลงทะเบียน").tap();
    const dialog=a.getByRole("dialog");
    await dialog.waitFor();
    assert.equal(await dialog.locator("input[readonly]").first().inputValue(),"ทนายตัวอย่าง หนึ่ง");
    assert.equal(await dialog.locator("input[name=email]").inputValue(),"example.one@example.invalid");
    assert.equal(await dialog.locator("input[name=email]").getAttribute("readonly"),"");
    const memberRadio=dialog.getByRole("radio",{name:"สมาชิกทั่วไป",exact:true});
    const financeRadio=dialog.getByRole("radio",{name:"สมาชิกที่ดูข้อมูลการเงินได้",exact:true});
    assert.equal(await dialog.getByRole("radio").count(),2);
    assert.equal(await memberRadio.isChecked(),true);
    assert.equal(await dialog.locator("input[name=email]").isEditable(),false);
    assert.equal(await dialog.locator("select").count(),0);
    assert.equal(await dialog.getByRole("checkbox").isChecked(),false);
    assert.equal(await a.locator("dialog[open]").count(),1);
    for(const w of [320,390,1440]){
      await a.setViewportSize({width:w,height:w===320?690:900});
      if (w===390) await capture(a,"default",w);
      await financeRadio.tap();
      assert.ok(await financeRadio.isChecked());
      await button(dialog,"เปิดสิทธิ์สมาชิกและดูข้อมูลการเงิน").waitFor();
      assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
      await capture(a,"editor",w);
      await memberRadio.tap();
      assert.ok(await memberRadio.isChecked());
    }
    await a.setViewportSize({width:390,height:844});
    await button(dialog,"เปิดสิทธิ์สมาชิกทั่วไป").tap();
    await dialog.getByRole("alert").waitFor();
    assert.equal(sql("select count(*) from public.club_access_grants"),"0");
    await dialog.getByRole("checkbox").check();
    await button(dialog,"เปิดสิทธิ์สมาชิกทั่วไป").click();
    await until(()=>sql("select state from ksw_access.email_requests where email='example.one@example.invalid'")==="completed","verified enrollment");
    await dialog.waitFor({state:"hidden"});
    await count(1);
    await button(request("example.two@example.invalid"),"ปฏิเสธ").tap();
    await inbox.getByText("ไม่มีคำขอรอตรวจ").waitFor();
    assert.equal(sql("select state from ksw_access.email_requests where email='example.two@example.invalid'"),"rejected");
    await count(0);
    await inbox.locator("summary").tap();
    await inbox.getByText(/legacy-reviewed@example.invalid/).waitFor();
    assert.equal(await inbox.locator("details button").count(),0);

    const finance=randomUUID(), existing=randomUUID();
    sql(`insert into club_members(id,nickname,is_active) values
      ('${finance}','ตัวอย่าง สาม',true),('${existing}','ตัวอย่าง สี่',true)`);
    const email="finance@example.invalid", known="existing@example.invalid";
    assert.ok((await manageAccess({target:existing,email:known,level:"member",verified:"on"})).ok);
    await received(pair(gate(),existing,known));
    await received(pair(gate(),finance,email));
    await visit(a,access);
    await count(2);
    await request(known).getByText(/เปิดสิทธิ์แล้ว/).waitFor();
    assert.equal(await button(request(known),"ตรวจและลงทะเบียน").count(),0);
    for(const w of [320,390,1440]){
      await a.evaluate(()=>window.scrollTo(0,0));
      await capture(a,"decisions",w);
      for(const opener of [button(a,"ลงทะเบียนใหม่"),button(request(known),"ดูทะเบียนสิทธิ์")]){
        await opener.tap();
        const select=dialog.locator("select[name=level]");
        assert.ok(await select.isEnabled());
        await select.tap();
        assert.ok(await select.evaluate(el=>document.activeElement===el));
        await select.selectOption("finance");
        assert.equal(await select.inputValue(),"finance");
        await button(dialog,"ปิดหน้าต่าง").tap();
      }
    }
    const registry=()=>sql("select jsonb_agg(to_jsonb(g) order by id) from club_access_grants g");
    const before=registry();
    await button(request(known),"ปิดคำขอ").tap();
    await request(known).waitFor({state:"hidden"});
    await count(1);
    assert.equal(registry(),before);
    await a.setViewportSize({width:320,height:690});
    await button(request(email),"ตรวจและลงทะเบียน").tap();
    assert.ok(await memberRadio.isChecked());
    await financeRadio.tap();
    await dialog.getByRole("checkbox").check();
    await button(dialog,"เปิดสิทธิ์สมาชิกและดูข้อมูลการเงิน").tap();
    await dialog.waitFor({state:"hidden"});
    await count(0);
    assert.equal(sql(`select count(*) from ksw_access.eligible where member_id='${finance}' and finance_read`),"1");
    assert.equal(sql(`select state from ksw_access.email_requests where email='${email}'`),"completed");
    console.log("PASS 320/390/1440, default and Finance selection, ordinary selectors, stale/closed, rejection, legacy review, exact match acknowledgement");
  } finally { await browser.close(); }
}
