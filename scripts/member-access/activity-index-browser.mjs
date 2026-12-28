import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

// Only called from the disposable activity fixture, with real protected routes.
export async function verifyActivityIndex({sql,base,admin,member,a}) {
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,"http://127.0.0.1:49517");
  assert.equal(sql("select count(*) from ksw_access.activities"),"0");
  const out=process.env.KSW_QA_OUTPUT;
  if(out) await mkdir(out,{recursive:true});
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE||"playwright");
  const browser=await chromium.launch({channel:"chrome",headless:true,args:[
    "--disable-background-networking","--disable-sync","--no-proxy-server",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const index=base+"/admin/activities", hub=base+"/member/hub";
  const errors=[];
  async function open(cookie,en=false) {
    const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:850}});
    await context.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    context.setDefaultTimeout(7500);
    const [name,value]=cookie.split("=");
    await context.addCookies([{url:base,name,value},...(en?[{url:base,name:"ksw-admin-language",value:"en"}]:[])]);
    const page=await context.newPage();
    page.on("pageerror",error=>errors.push(error.name));
    return page;
  }
  async function visit(page,url) {
    const response=await page.goto(url,{waitUntil:"networkidle"});
    assert.equal(response.status(),200);
    await page.locator("main").waitFor();
  }
  const cards='main button[id^="activity-"]:not(#activity-new)';
  const feed='main a[href^="/member/activities/"]';
  async function screens(page,key,selector) {
    for (const width of [320,1440,390]) {
      await page.setViewportSize({width,height:width===1440?992:860});
      const geometry=await page.evaluate(async sel=>{
        window.scrollTo({top:0,behavior:"instant"});
        await document.fonts.ready;
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const nodes=[...document.querySelectorAll(sel)].filter(n=>n.getBoundingClientRect().height);
        const top=document.querySelector("body header").getBoundingClientRect().bottom;
        return {
          columns:new Set(nodes.map(n=>n.getBoundingClientRect().left)).size,
          fits:document.documentElement.scrollWidth<=innerWidth &&
            [...document.querySelectorAll("main button,main input,main a,main summary,main strong")].every(n=>
              !n.offsetWidth || (n.scrollWidth<=n.clientWidth+1 && (n.tagName==="STRONG" || n.offsetHeight>=44))),
          heading:document.querySelector("main h1").getBoundingClientRect().top>=top-1,
        };
      },selector);
      assert.deepEqual(geometry,{columns:selector===cards && width===1440?2:1,fits:true,heading:true},key+" "+width);
      if(out) await page.screenshot({path:join(out,key+"-"+width+".png"),animations:"disabled"});
    }
  }
  const ids=Array.from({length:6},()=>randomUUID());
  const button=(page,name)=>page.getByRole("button",{name});
  try {
    const ad=await open(admin), en=await open(admin,true), p=await open(a);
    const list=ad.locator(cards), links=p.locator(feed);
    await visit(ad,index);
    await ad.getByText("ยังไม่มีกิจกรรม",{exact:true}).waitFor();
    await visit(p,hub);
    await p.getByText("ยังไม่มีกิจกรรมที่กำลังจะมาถึง").waitFor();
    assert.doesNotMatch(await p.locator("main").innerText(),/ลงคะแนน/);
    process.env.KSW_ACTIVITY_CENTER_ENABLED="false";
    await visit(p,hub);
    await p.getByText("ยังไม่เปิดรับสมัครกิจกรรม").waitFor();
    process.env.KSW_ACTIVITY_CENTER_ENABLED="true";

    sql(`insert into ksw_access.activities(id,title,kind,status,venue,starts_at,cutoff)
      values ('${ids[0]}','ซ้อมฟุตบอลเย็นวันพุธ','ordinary','open','สนามฟุตบอลคลองสามวา','2031-12-24 18:00+07','2031-12-24 16:00+07');
      insert into ksw_access.activity_responses(activity_id,member_id,choice,version) values ('${ids[0]}','${member}','join',1)`);
    await visit(ad,index);
    assert.equal(await list.count(),1);
    assert.equal(await ad.locator("main article").count(),0);
    await button(ad,/ฉบับร่าง.*0/).tap();
    await ad.getByText("ยังไม่มีกิจกรรมในหมวดนี้").waitFor();
    await button(ad,/เร็ว ๆ นี้.*1/).tap();
    await visit(p,hub);
    assert.equal(await links.count(),1);
    assert.equal(await p.locator("main summary").count(),0);
    sql(`insert into ksw_access.activities(id,title,kind,status,venue,starts_at,ends_at,cutoff,reference_be)
      values ('${ids[1]}','ฟุตบอลกระชับมิตรส่งท้ายปี','formal','open','สนามกีฬาเขตคลองสามวา','2031-12-31 09:00+07','2032-01-02 17:30+07','2031-12-31 08:00+07',2574),
             ('${ids[2]}','ประชุมทีมก่อนเปิดฤดูกาล','ordinary','closed','ไม่ระบุสถานที่','2032-01-10 10:00+07',null,'2032-01-10 09:00+07',null);
      insert into ksw_access.activity_responses(activity_id,member_id,choice,version) values ('${ids[1]}','${member}','decline',1)`);
    await visit(p,hub);
    assert.equal(await links.count(),3);
    assert.equal(await p.locator("main summary").count(),0);
    sql(`insert into ksw_access.activities(id,title,kind,status,venue,starts_at,cutoff,canceled_at)
      values ('${ids[3]}','นัดกระชับมิตร','ordinary','closed','สนามหลัก','2032-01-11 15:00+07','2032-01-11 12:00+07',now()),
             ('${ids[4]}','ฝึกซ้อมและเตรียมทีมก่อนการแข่งขันฟุตบอลชิงถ้วยประจำปีของชมรมทนายความคลองสามวา','ordinary','open','สนามหลัก','2032-01-12 16:00+07',now()-interval '1 hour',null),
             ('${ids[5]}','ร่างกิจกรรมเดิม','ordinary','draft','สนามหลัก','2020-01-01','2020-01-01',null)`);
    await visit(p,hub);
    assert.equal(await p.locator(feed+":visible").count(),3);
    const paths=()=>links.evaluateAll(ns=>ns.map(n=>n.pathname));
    const detail=i=>"/member/activities/"+ids[i];
    assert.deepEqual(await paths(),[0,1,2,4].map(detail));
    for(const [i,choice] of ["เข้าร่วม","ไม่เข้าร่วม","ยังไม่ตอบ"].entries())
      assert.ok((await links.nth(i).textContent()).includes("คำตอบของฉัน: "+choice));
    assert.match(await links.nth(1).innerText(),/2574.*2575/s);
    assert.match(await links.nth(2).innerText(),/ปิดรับแล้ว/);
    assert.doesNotMatch(await links.nth(2).innerText(),/ไม่ระบุสถานที่/);
    await screens(p,"member",feed);
    const more=p.locator("main summary");
    assert.match(await more.innerText(),/ดูกิจกรรมทั้งหมด \(4\)/);
    await more.tap();
    assert.equal(await p.locator(feed+":visible").count(),4);
    assert.match(await links.nth(3).innerText(),/หมดเวลาลงชื่อ/);
    await more.press("Enter");
    assert.equal(await p.locator(feed+":visible").count(),3);
    const direct=base+detail(3);
    const guest=await fetch(direct,{redirect:"manual"});
    assert.equal(guest.status,307);
    assert.equal(new URL(guest.headers.get("location"),base).search,"?step=activity&id="+ids[3]);
    await visit(p,direct);
    await p.locator("main").getByText(/ยกเลิกกิจกรรมแล้ว/).first().waitFor();
    assert.equal(await p.locator("main button[aria-pressed]").count(),0);
    console.log("PASS empty, disabled, 1/3/4 Hub, saved answers, rollover, disclosure, guest redirect, direct canceled notice");

    sql(`insert into ksw_access.activities(id,title,kind,status,venue,starts_at,cutoff)
      select gen_random_uuid(),'Training '||i,'ordinary','open','สนามซ้อม','2022-01-01'::date+i,'2022-01-01'::date+i
      from generate_series(1,94) i`);
    await visit(ad,index);
    await visit(en,index);
    assert.equal(await list.count(),4);
    assert.equal(await ad.locator("main article,main ul,main textarea").count(),0);
    await screens(ad,"index-th",cards);
    await screens(en,"index-en",cards);
    await button(ad,/ฉบับร่าง.*1/).tap();
    assert.equal(await list.count(),1);
    await button(ad,/ย้อนหลัง.*95/).tap();
    assert.equal(await list.count(),95);
    assert.match(await list.first().innerText(),/ยกเลิกกิจกรรมแล้ว/);
    const search=ad.getByRole("textbox",{name:"ค้นหาชื่อกิจกรรม"});
    await search.fill("no match");
    await ad.getByText(/ไม่พบชื่อกิจกรรม/).waitFor();
    await button(ad,"ล้างคำค้นหา").tap();
    assert.equal(await list.count(),95);
    await search.fill("traiNING");
    assert.equal(await list.count(),94);
    const card=list.nth(24);
    await card.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await card.focus();
    const before=await ad.evaluate(()=>({id:document.activeElement.id,y:scrollY}));
    assert.ok(before.y>1000);
    await card.press("Enter");
    const url=index+"?id="+before.id.slice(9);
    await ad.waitForURL(url);
    const title=ad.locator("main article h1");
    await title.waitFor();
    assert.ok(await title.evaluate(el=>document.activeElement===el));
    const selected=await title.innerText();
    assert.equal(await list.count(),0);
    await ad.reload({waitUntil:"networkidle"});
    assert.equal(await title.innerText(),selected);
    const restored=async()=>{
      await ad.waitForURL(index);
      await ad.waitForFunction(({id,y})=>document.activeElement?.id===id && Math.abs(scrollY-y)<3,before);
      assert.equal(await search.inputValue(),"traiNING");
      assert.equal(await list.count(),94);
    };
    await ad.goBack();
    await restored();
    await ad.goForward();
    await ad.waitForURL(url);
    assert.equal(await title.innerText(),selected);
    await button(ad,"กลับไปรายการ").tap();
    await restored();
    console.log("PASS Admin 100, TH/EN cards, title search, scroll + focus after reload/back/forward");
    for(const bad of ["","invalid",randomUUID(),ids[0]+"&id="+ids[1]]){
      await visit(ad,index+"?id="+bad);
      await ad.getByText("ไม่พบกิจกรรมนี้").waitFor();
      assert.equal(await ad.locator("main article").count(),0);
    }
    await button(ad,"กลับไปรายการ").tap();
    await list.first().tap();
    await button(ad,"แก้ไขรายละเอียด").tap();
    const field=ad.locator('main input[name="title"]');
    await field.fill("Unsaved");
    ad.once("dialog",d=>d.dismiss());
    await ad.goBack();
    assert.equal(await field.inputValue(),"Unsaved");
    ad.once("dialog",d=>d.accept());
    await ad.goBack();
    assert.equal(await title.innerText(),"ซ้อมฟุตบอลเย็นวันพุธ");
    ad.once("dialog",d=>d.accept());
    await button(ad,/^ยกเลิกกิจกรรม$/).tap();
    await button(ad,"คัดลอกประกาศยกเลิก").waitFor();
    await button(ad,"กลับไปรายการ").tap();
    await button(ad,/ย้อนหลัง.*96/).waitFor();
    assert.equal(await list.count(),3);
    await button(ad,/ย้อนหลัง.*96/).tap();
    const canceled=ad.locator("#activity-"+ids[0]);
    assert.match(await canceled.innerText(),/ยกเลิกกิจกรรมแล้ว/);
    assert.match(await canceled.innerText(),/ผู้เข้าร่วม 1 คน/);
    await visit(p,hub);
    assert.deepEqual(await paths(),[1,2,4].map(detail));
    assert.equal(await more.count(),0);
    await visit(p,base+detail(0));
    assert.match(await p.locator("main").innerText(),/คำตอบก่อนยกเลิก · เข้าร่วม/);
    assert.equal(await p.locator("main button[aria-pressed]").count(),0);
    assert.deepEqual(errors,[]);
    console.log("PASS missing/invalid/duplicate URL, dirty editor, cancel retained detail + refreshed counts");
  } finally {
    await browser.close();
  }
}
