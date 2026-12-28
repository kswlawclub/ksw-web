import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

export async function verifyActivityBrowser({sql,base,admin,fixture,until,manageAccess}) {
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(fixture,"http://127.0.0.1:49517");
  const person=randomUUID(),email="activity@example.invalid";
  sql(`insert into club_members(id,nickname,is_active,birth_year_be)
    values('${person}','สาธิต',true,2525)`);
  assert.ok((await manageAccess({target:person,email,level:"member",verified:"on"})).ok);
  const grants=()=>sql("select md5(jsonb_agg(to_jsonb(g) order by id)::text) from club_access_grants g");
  const original=grants();
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE||"playwright");
  const browser=await chromium.launch({channel:"chrome",headless:true,args:[
    "--disable-sync","--disable-background-networking","--no-proxy-server",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const out=process.env.KSW_QA_OUTPUT;
  const widths=[320,1440,390];
  const btn=(p,name)=>p.getByRole("button",{name,exact:true});
  async function open(staff=false) {
    const ctx=await browser.newContext({serviceWorkers:"block",hasTouch:true,reducedMotion:"reduce",
      viewport:{width:390,height:844},...(staff?{}:{userAgent:"Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36 Line/14.0"})});
    await ctx.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    ctx.setDefaultTimeout(8500);
    if(staff)await ctx.addCookies([{url:base,name:admin.split("=")[0],value:admin.split("=")[1]}]);
    const p=await ctx.newPage();
    await p.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{window.copied=text;}}}));
    return p;
  }
  async function capture(p,key) {
    for(const width of widths){
      await p.setViewportSize({width,height:width===1440?980:width===320?760:890});
      await p.evaluate(async()=>{window.scrollTo({top:0,behavior:"instant"});await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
      await p.waitForFunction(()=>window.scrollY===0);
      const layout=await p.evaluate(()=>({
        overflow:document.documentElement.scrollWidth-innerWidth,
        controls:[...document.querySelectorAll("main button,main input:not([type=radio],[type=checkbox]),main textarea,main summary,main label:has(>input[type=checkbox]),main label:has(>input[type=radio])")].filter(el=>el.offsetWidth &&
          (el.getBoundingClientRect().height<44 || el.scrollWidth>el.clientWidth+1))
          .map(el=>[el.name || el.tagName,el.offsetHeight,el.scrollWidth,el.clientWidth]),
      }));
      if(out){
        const bottom=await p.locator("main").evaluate(el=>el.getBoundingClientRect().bottom);
        await p.screenshot({path:join(out,key+"-"+width+".png"),animations:"disabled",
          fullPage:true,clip:{x:0,y:0,width,height:Math.floor(bottom)}});
      }
      assert.deepEqual(layout,{overflow:0,controls:[]},key+" controls fit "+width);
    }
  }
  async function checkCopy(ad) {
    const link=btn(ad,"คัดลอกลิงก์"),success=ad.locator("main button.bg-emerald-800");
    const size=b=>b.evaluate(el=>[el.offsetLeft,el.offsetTop,el.offsetWidth,el.offsetHeight]);
    await ad.evaluate(()=>{
      window.writes=0;
      navigator.clipboard.writeText=text=>new Promise(resolve=>{
        window.writes++;
        window.complete=()=>{window.copied=text;window.complete=null;resolve();};
      });
    });
    const names=["คัดลอกคำเชิญ","คัดลอกสรุป LINE","คัดลอกลิงก์"];
    for(const [i,name] of names.entries()){
      const control=btn(ad,name);
      const initial=await size(control);
      await control.focus();
      await control.press("Enter");
      await ad.waitForFunction(()=>!!window.complete);
      assert.equal(await control.getAttribute("aria-busy"),"true");
      assert.equal(await success.count(),0);
      await control.press("Enter");
      assert.equal(await ad.evaluate(()=>window.writes),i+1);
      assert.deepEqual(await size(control),initial);
      await ad.evaluate(()=>window.complete());
      await success.waitFor();
      assert.equal(await success.getAttribute("aria-label"),name);
      assert.equal(await success.locator("span:visible").innerText(),"คัดลอกแล้ว");
      assert.deepEqual(await size(control),initial);
      assert.ok(await control.evaluate(el=>document.activeElement===el));
    }
    await capture(ad,"copy");
    await success.waitFor({state:"hidden"});
    await ad.route("**/admin/activities/command",r=>r.fulfill({status:503}),{times:1});
    await btn(ad,names[1]).tap();
    await ad.getByText(/โหลดข้อความล่าสุดไม่ได้/).waitFor();
    assert.equal(await ad.evaluate(()=>window.writes),3);
    assert.equal(await success.count(),0);
    await link.tap();
    const selected=new URL(ad.url()).searchParams.get("id");
    await btn(ad,"กลับไปรายการ").tap();
    const cards=ad.locator('main [id^="activity-"]:not(#activity-new)');
    assert.match(await cards.first().innerText(),/ฟุตบอลชิงถ้วยสโมสร KSW/);
    await cards.nth(1).tap();
    assert.notEqual(new URL(ad.url()).searchParams.get("id"),selected);
    await ad.evaluate(()=>window.complete());
    assert.equal(await success.count(),0);
    await btn(ad,"กลับไปรายการ").tap();
    await ad.locator("#activity-"+selected).tap();
    await link.waitFor();
    assert.equal(await success.count(),0);
    await ad.evaluate(()=>navigator.clipboard.writeText=async text=>{window.copied=text;});
    await link.tap();
    await success.waitFor();
    console.log("PASS delayed clipboard, keyboard, button dimensions, duplicate, reset, failure and event switch");
  }

  async function checkEnglish(manage){
    const page=await open(true);
    await page.context().addCookies([{url:base,name:"ksw-admin-language",value:"en"}]);
    await page.goto(manage,{waitUntil:"networkidle"});
    const previous=page.locator('main [id^="activity-"]').filter({hasText:/2035.*07:00.*08:00/}).first();
    await previous.tap();
    await btn(page,"Copy LINE summary").tap();
    await page.locator("main button.bg-emerald-800").waitFor();
    await capture(page,"copy-en");
    await btn(page,"Edit details").tap();
    assert.equal(await page.locator('main [name="end-date"]').inputValue(),"08/01/2035");
    assert.equal(await page.locator('main [name="end-time"]').inputValue(),"08:00");
    await btn(page,"Back").tap();
    await btn(page,"All activities").tap();
    await btn(page,"New activity").tap();
    const input=name=>page.locator('main [name="'+name+'"]');
    await input("title").fill("Evening training");
    await input("start-date").fill("29022030");
    await input("start-time").fill("2400");
    await btn(page,"Save draft").tap();
    await page.getByText(/Enter a valid date/).waitFor();
    await input("start-date").fill("08012036");
    await input("start-time").fill("07.30");
    assert.equal(await input("start-time").inputValue(),"07:30");
    await btn(page,"Calendar · Activity start").tap();
    await page.keyboard.press("Escape");
    assert.equal(await input("start-date").inputValue(),"08/01/2036");
    await capture(page,"default-en");
    await btn(page,"Save draft").tap();
    await btn(page,"Edit").waitFor();
    const created=page.url();
    await btn(page,"All activities").tap();
    await page.getByRole("button",{name:/Drafts \d+/}).tap();
    await page.getByRole("button",{name:/Evening training/}).tap();
    await page.waitForURL(created);
    await btn(page,"Edit").tap();
    await input("start-time").fill("0000");
    await btn(page,"Save draft").tap();
    await btn(page,"Edit").waitFor();
    assert.equal(sql("select (cutoff=starts_at),ends_at is null,starts_at='2036-01-08T00:00+07' from ksw_access.activities where title='Evening training'"),"t|t|t");
    await page.context().close();
  }
  const mail=fixture+"/mail/api/v1/";
  async function nextMail(old) {
    const message=await until(async()=> (await (await fetch(mail+"messages")).json()).messages
      .find(m=>m.ID!==old&&m.To.some(t=>t.Address===email))?.ID,"local activity challenge");
    const {HTML}=await (await fetch(mail+"message/"+message)).json();
    const code=HTML.match(/test code:\s*(\d{6})/)?.[1];
    assert.ok(code);
    return {message,code};
  }
  try{
    if(out)await mkdir(out,{recursive:true});
    const ad=await open(true), p=await open();
    const manage=base+"/admin/activities";
    await checkEnglish(manage);
    await ad.goto(manage,{waitUntil:"networkidle"});
    await btn(ad,"เพิ่มกิจกรรม").tap();
    const input=name=>ad.locator('main [name="'+name+'"]');
    const title="ฟุตบอลกระชับมิตร KSW";
    await input("title").fill(title);
    assert.equal(await input("year").count(),0);
    await ad.getByRole("button",{name:/แข่งขัน.*แบ่งรุ่นอายุ/}).tap();
    const enter=async(key,date,time)=>{
      await input(key+"-date").fill(date);
      await input(key+"-time").fill(time);
    };
    assert.equal(await input("end-date").count(),0);
    assert.equal(await input("cutoff-date").count(),0);
    await enter("start","08012573","1730");
    await input("start-time").press("Enter");
    assert.equal(await input("start-time").inputValue(),"17:30");
    const calendar=btn(ad,"ปฏิทิน · วันและเวลาเริ่มกิจกรรม");
    await calendar.tap();
    const dialog=ad.getByRole("dialog");
    await dialog.getByRole("button",{name:/ที่ 8 มกราคม.*2573/}).waitFor();
    await btn(ad,"เดือนถัดไป").tap();
    await btn(ad,"เดือนก่อนหน้า").tap();
    await dialog.getByRole("combobox",{name:"ปี พ.ศ."}).selectOption("2030");
    for(const width of widths){
      await ad.setViewportSize({width,height:780});
      assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth));
      const [monthWidth,yearWidth]=await dialog.locator("select").evaluateAll(list=>list.map(el=>el.clientWidth));
      assert.ok(monthWidth>=108 && yearWidth>=70,"Month name and four-digit year fit");
      if(out){
        await ad.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        await dialog.screenshot({path:join(out,"calendar-"+width+".png"),animations:"disabled"});
      }
    }
    await dialog.locator('[tabindex="0"]').press("ArrowRight");
    await ad.keyboard.press("Enter");
    assert.equal(await input("start-date").inputValue(),"09/01/2573");
    assert.equal(await input("year").inputValue(),"2573");
    await input("year").fill("2570");
    await input("venue").fill("สนามฟุตบอลคลองสามวา");
    const pin="https://maps.app.goo.gl/Fixture123";
    const search=ad.getByRole("link",{name:"ค้นหาใน Google Maps"});
    assert.equal(new URL(await search.getAttribute("href")).searchParams.get("query"),await input("venue").inputValue());
    await input("map").fill("https://evil.invalid/maps");
    assert.equal(await btn(ad,"บันทึกร่าง").isDisabled(),true);
    await input("map").fill(pin);
    await enter("start","12012573","1730");
    assert.equal(await input("year").inputValue(),"2570");
    const duration=ad.getByText("ระบุวันและเวลาสิ้นสุดกิจกรรม",{exact:true});
    await duration.tap();
    await ad.getByText("วันและเวลาสิ้นสุดกิจกรรม",{exact:true}).waitFor();
    await enter("end","14012573","19:00");
    await ad.getByText("กำหนดวันเวลาเอง",{exact:true}).tap();
    await ad.getByText("วันและเวลาปิดรับลงชื่อ",{exact:true}).waitFor();
    await enter("cutoff","14012573","19.01");
    await ad.getByText(/เวลาปิดรับลงชื่อเกิน/).waitFor();
    await btn(ad,"บันทึกร่าง").tap();
    assert.equal(await input("map").inputValue(),pin);
    await enter("cutoff","12012573","2000");
    await ad.getByText("ปิดรับเมื่อเริ่มกิจกรรม",{exact:true}).tap();
    await ad.getByText(/ปิดรับ 12 ม.ค. 2573 17:30/).waitFor();
    await ad.getByText("กำหนดวันเวลาเอง",{exact:true}).tap();
    assert.equal(await input("cutoff-time").inputValue(),"20:00");
    await input("note").fill("นัดรวมทีมก่อนเริ่ม 30 นาที");
    await input("title").fill("ฟุตบอลชิงถ้วย KSW");
    await input("title").blur();
    await capture(ad,"draft");
    await ad.route("**/admin/activities/command",r=>r.fulfill({status:503}),{times:1});
    await btn(ad,"บันทึกร่าง").tap();
    await ad.getByText(/ยังยืนยันผลไม่ได้/).waitFor();
    assert.equal(await input("title").inputValue(),"ฟุตบอลชิงถ้วย KSW");
    assert.equal(await input("note").inputValue(),"นัดรวมทีมก่อนเริ่ม 30 นาที");
    assert.equal(await input("map").inputValue(),pin);
    assert.equal(await input("cutoff-time").inputValue(),"20:00");
    await btn(ad,"บันทึกร่าง").tap();
    await btn(ad,"แก้ไข").tap();
    assert.equal(await input("year").inputValue(),"2570");
    assert.equal(await input("end-date").inputValue(),"14/01/2573");
    assert.equal(await input("cutoff-date").inputValue(),"12/01/2573");
    assert.equal(await input("cutoff-time").inputValue(),"20:00");
    await input("title").fill("ฟุตบอลชิงถ้วยสโมสร KSW");
    await btn(ad,"บันทึกร่าง").tap();
    await btn(ad,"เผยแพร่และเปิดรับ").tap();
    await btn(ad,"คัดลอกลิงก์").waitFor();
    await checkCopy(ad);
    const id=sql("select id from ksw_access.activities where title='ฟุตบอลชิงถ้วยสโมสร KSW'");
    assert.match(id,/^[0-9a-f-]{36}$/);
    const url="/member/activities/"+id;
    assert.equal(await ad.evaluate(()=>window.copied),"https://kswlawyersclub.com"+url);
    await btn(ad,"คัดลอกคำเชิญ").tap();
    await ad.waitForFunction(()=>window.copied?.includes("ลงชื่อและดูข้อมูลล่าสุด"));
    const invitation=await ad.evaluate(()=>window.copied);
    assert.ok(invitation.includes(pin) && invitation.includes("2573") && invitation.endsWith(url));
    assert.doesNotMatch(invitation,/ปิดรับ|นัดรวมทีม/);
    const attendance=()=>sql(`select choice,version from ksw_access.activity_responses where activity_id='${id}' and member_id='${person}'`);
    await p.goto(base+url);
    await p.waitForURL(base+"/member?step=activity&id="+id);
    const code=p.locator('input[name="code"]');
    await p.locator('input[name="email"]').fill(email);
    await btn(p,"รับรหัสทางอีเมล").tap();
    await code.waitFor();
    const first=await nextMail();
    await code.fill(first.code==="000000"?"000001":"000000");
    await btn(p,"ยืนยันรหัส").tap();
    await p.waitForURL(base+"/member?step=retry");
    await delay(1200);
    await btn(p,"ขอรหัสใหม่").tap();
    await p.waitForURL(base+"/member?step=code");
    const next=await nextMail(first.message);
    await code.fill(next.code);
    await btn(p,"ยืนยันรหัส").tap();
    await p.waitForURL(base+url);
    await btn(p,"เข้าร่วม").waitFor();
    assert.equal(attendance(),"");
    assert.equal(await p.locator("main form").count(),0);
    assert.equal(await p.getByRole("link",{name:"เปิดแผนที่"}).getAttribute("href"),pin);
    await capture(p,"open");
    const selected=async choice=>{
      for(const text of ["เข้าร่วม","ไม่เข้าร่วม"]){
        const control=btn(p,text);
        assert.equal(await control.getAttribute("aria-pressed"),String(text===choice));
        const color=await control.evaluate(el=>getComputedStyle(el).backgroundColor);
        if(text!==choice)assert.equal(color,"rgb(255, 255, 255)");
        else if(text==="ไม่เข้าร่วม")assert.equal(color,"rgb(150, 63, 54)");
        else assert.match(await control.getAttribute("class"),/bg-emerald-800/);
      }
    };
    await selected(null);
    let confirmed=null;
    const respond=async (text,db)=>{
      let release;
      const pending=new Promise(resolve=>{ release=resolve; });
      await p.route("**/api/member/activities/*",async route=>{
        await pending;
        await route.continue();
      },{times:1});
      try {
        await btn(p,text).tap();
        await p.getByRole("status").filter({hasText:"กำลังบันทึก · "+text}).waitFor();
        assert.equal(await btn(p,text).getAttribute("aria-busy"),"true");
        assert.ok(await btn(p,"เข้าร่วม").isDisabled() && await btn(p,"ไม่เข้าร่วม").isDisabled());
        await selected(confirmed);
      } finally {release();}
      await p.getByText("บันทึกแล้ว · "+text,{exact:true}).waitFor();
      confirmed=text;
      await selected(text);
      assert.equal(attendance(),db);
    };
    await respond("เข้าร่วม","join|1");
    await respond("ไม่เข้าร่วม","decline|2");
    await respond("เข้าร่วม","join|3");
    await p.reload({waitUntil:"networkidle"});
    await selected("เข้าร่วม");
    await p.getByText("บันทึกแล้ว · เข้าร่วม",{exact:true}).waitFor();
    assert.equal(sql(`select count(*) from ksw_access.eligible where member_id='${person}' and not finance_read`),"1");
    console.log("PASS browser Admin create/edit/open and stable link, signed-out LINE-UA OTP retry/resend/return, member-only persisted join/decline/rejoin");

    const ages=[25,29,30,34,35,39,40,44,45,49,50,62,null,-1];
    const people=ages.map(()=>randomUUID());
    sql(`insert into club_members(id,nickname,is_active,birth_year_be,membership_type) values
      ${people.map((key,i)=>"('"+key+"','ตัวอย่าง "+(i+1)+"',true,"+(ages[i]===null?"null":2570-ages[i])+",'extraordinary')").join(",")};
      insert into ksw_access.activity_responses(activity_id,member_id,choice,version)
      select '${id}',id,'join',1 from club_members where nickname like 'ตัวอย่าง %';
      with other as (insert into club_members(id,nickname,is_active) values(gen_random_uuid(),'ไม่ต้องเผยแพร่',true) returning id)
      insert into ksw_access.activity_responses(activity_id,member_id,choice,version)
      select '${id}',id,'decline',1 from other;`);
    const snap=()=>JSON.parse(sql(`select e from jsonb_array_elements(club_activity_admin_list()) e where e->>'id'='${id}'`));
    const grouped=snap();
    assert.equal(grouped.joined,15);
    assert.equal(grouped.declined,1);
    assert.deepEqual(grouped.participants.map(o=>o.band??0).sort((a,b)=>a-b),[0,0,25,25,30,30,35,35,40,40,45,45,45,50,50]);
    sql(`begin;update ksw_access.activities set reference_be=2569 where id='${id}';
      do $$ begin if exists(select from jsonb_array_elements(club_activity_admin_list()) a,
      jsonb_array_elements(a->'participants') p where a->>'id'='${id}' and p->>'nickname'='ตัวอย่าง 1' and p->>'band' is not null)
      then raise exception 'under 25'; end if; end $$;rollback`);
    sql(`update club_members set is_active=false where id='${people[0]}'`);
    const masked=snap();
    assert.equal(masked.review,1);
    assert.equal(masked.joined,15);
    assert.equal(masked.participants.filter(row=>row.nickname===null && row.band===null).length,1);
    const {roster}=JSON.parse(sql(`select club_activity_roster('${id}',${masked.version})`));
    assert.equal(roster.filter(r=>!r.active).length,1);
    assert.ok(roster.some(r=>!r.active && r.choice==="join" && !r.eligible));
    assert.equal(roster.filter(r=>r.active && r.choice==="join").length,14);
    assert.ok(roster.some(r=>r.active && !r.eligible && r.choice==="decline"));
    assert.ok(roster.some(r=>r.active && r.eligible && r.choice===null));
    assert.equal(roster.length,Number(sql("select count(*) from club_members where is_active"))+1);
    assert.doesNotMatch(JSON.stringify(roster),/member_id|email|phone|birth_year|@example.invalid/);
    sql(`update club_members set is_active=true where id='${people[0]}'`);
    await btn(ad,"คัดลอกสรุป LINE").tap();
    await ad.waitForFunction(()=>window.copied?.includes("ข้อมูล ณ"));
    const summary=await ad.evaluate(()=>window.copied);
    assert.match(summary,/เข้าร่วม 15 คน/);
    assert.match(summary,/รอตรวจสอบรุ่นอายุ \(2\)/);
    assert.ok(summary.includes("ทนายสาธิต") && summary.endsWith("https://kswlawyersclub.com"+url));
    assert.match(summary,/1\. /);
    assert.doesNotMatch(summary,/@|2525|2545|example.invalid|ไม่เข้าร่วม|ไม่ต้องเผยแพร่|Synthetic/);
    await btn(ad,"ติดตามรายชื่อตามสถานะ").tap();
    await ad.locator("summary").filter({hasText:/มีสิทธิ์ · ยังไม่ตอบ/}).first().tap();
    await ad.getByText("รอตรวจสอบรุ่นอายุ (2)",{exact:true}).waitFor();
    await capture(ad,"admin");
    await p.goto(base+"/member/hub",{waitUntil:"networkidle"});
    const hubCard=p.locator('main a[href="'+url+'"]');
    await hubCard.waitFor();
    assert.match(await hubCard.textContent(),/คำตอบของฉัน: เข้าร่วม.*ผู้เข้าร่วม 15 คน/);
    await capture(p,"hub");
    await p.locator('main a[href="'+url+'"]').tap();
    await p.waitForURL(base+url);
    await p.getByText("รอตรวจสอบรุ่นอายุ (2)",{exact:true}).waitFor();
    assert.doesNotMatch(await p.locator("main").innerText(),/@|2525|2545|example.invalid|ไม่ต้องเผยแพร่|Synthetic/);
    await capture(p,"joined");
    await btn(ad,"แก้ไขรายละเอียด").tap();
    assert.equal(await input("cutoff-date").count(),0);
    await duration.tap();
    await ad.getByText(/เวลาปิดรับลงชื่อที่ล็อกไว้/).waitFor();
    await btn(ad,"บันทึกการแก้ไข").tap();
    await duration.tap();
    assert.equal(await input("end-time").inputValue(),"19:00");
    assert.equal(await input("year").count(),0);
    await input("venue").fill("สนามฟุตบอลคลองสามวา · สนาม 2");
    await btn(ad,"บันทึกการแก้ไข").tap();
    await ad.getByText(/โปรดแจ้งการเปลี่ยนแปลง/).waitFor();
    await btn(p,"ไม่เข้าร่วม").tap();
    await p.getByText(/ยังยืนยันผลไม่ได้/).waitFor();
    assert.equal(await btn(p,"ไม่เข้าร่วม").count(),0);
    await btn(p,"โหลดข้อมูลล่าสุด").waitFor();
    assert.equal(attendance(),"join|3");
    await p.reload({waitUntil:"networkidle"});
    await p.getByText(/รายละเอียดเปลี่ยนแปลง/).waitFor();
    await capture(p,"updated");
    ad.once("dialog",d=>d.accept());
    await btn(ad,"ปิดรับ").tap();
    await btn(ad,"ปิดรับ").waitFor({state:"hidden"});
    await btn(p,"ไม่เข้าร่วม").tap();
    await p.getByText(/ยังยืนยันผลไม่ได้/).waitFor();
    assert.equal(attendance(),"join|3");
    await p.reload({waitUntil:"networkidle"});
    assert.equal(await btn(p,"เข้าร่วม").count(),0);
    assert.match(await p.locator("main").innerText(),/ปิดรับแล้ว/);
    ad.once("dialog",d=>d.dismiss());
    await btn(ad,"ยกเลิกกิจกรรม").tap();
    ad.once("dialog",d=>d.accept());
    await btn(ad,"ยกเลิกกิจกรรม").tap();
    await btn(ad,"คัดลอกประกาศยกเลิก").waitFor();
    await p.reload({waitUntil:"networkidle"});
    assert.match(await p.locator("main").innerText(),/ยกเลิกกิจกรรมแล้ว/);
    assert.equal(await btn(p,"เข้าร่วม").count(),0);
    assert.equal(attendance(),"join|3");
    await capture(p,"canceled");
    await ad.evaluate(()=>navigator.clipboard.writeText=async()=>{throw Error("denied");});
    await btn(ad,"คัดลอกประกาศยกเลิก").tap();
    assert.match(await ad.locator("textarea[readonly]").inputValue(),/^ยกเลิกกิจกรรมแล้ว/);
    assert.equal(await ad.locator("main button.bg-emerald-800").count(),0);
    await ad.evaluate(()=>Object.defineProperty(navigator.clipboard,"writeText",{value:undefined}));
    await btn(ad,"คัดลอกลิงก์").tap();
    await ad.waitForFunction(()=>document.querySelector("main textarea[readonly]")?.value.startsWith("https://"));
    const fallback=ad.locator("main textarea[readonly]");
    assert.equal(await fallback.inputValue(),"https://kswlawyersclub.com"+url);
    await ad.waitForFunction(()=>{
      const el=document.activeElement;
      return el instanceof HTMLTextAreaElement && el.selectionStart===0 && el.selectionEnd===el.value.length;
    });
    assert.equal(await ad.locator("main button.bg-emerald-800").count(),0);
    assert.equal(grants(),original);
    console.log("PASS formal bands, underage, missing/invalid, no cap, manual fresh summary, Hub, closed stale tab and 320/390/1440 touch");
  } finally {await browser.close();}
}
