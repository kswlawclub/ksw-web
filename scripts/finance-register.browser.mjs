// In-memory backend for the existing loopback Next browser harness; no external target.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { actualThai } from "./admin-center.browser.mjs";

const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const month=today.slice(0,7), date=month+"-01";
const nextYear=String(Number(month.slice(0,4))+1);
const ordinary=randomBytes(32).toString("hex"),viewer=randomBytes(32).toString("hex");
const digest=v=>createHash("sha256").update(v).digest("hex");
const samples=[
  ["income","เงินสมทบกิจกรรมชมรม","เงินสมทบกิจกรรมฝึกซ้อม"],
  ["expense","ค่าเช่าสนามกีฬา","ค่าใช้สนามฝึกซ้อม"],
  ["expense","ค่าอุปกรณ์กีฬาและเครื่องแต่งกาย","อุปกรณ์สำหรับวันแข่งขัน"],
  ["income","เงินสนับสนุนทั่วไป","เงินสนับสนุนกิจกรรม"],
];
const record=(kind,category,description,i)=>({entry_id:randomUUID(),request_id:randomUUID(),operation:"post",revision:1,kind,category,description,
  business_date:date,amount_satang:15000+(i%9)*125,private_note:"PRIVATE_NOTE",reason:"PRIVATE_REASON",actor:"PRIVATE_ACTOR",evidence_revision:null,
  recorded_at:new Date(Date.parse(date+"T05:00:00Z")+i*1000).toISOString()});
const seed={...record("opening","ยอดตั้งต้น","ยอดเปิดบัญชีจำลอง",0),amount_satang:1250000};
const movements=Array.from({length:1034},(_,i)=>record(...samples[i%4],i));
movements.at(-1).category="PRIVATE_LEGACY";
const revised={...movements[22],revision:2,request_id:randomUUID(),operation:"correct",description:"ปรับยอดค่าอุปกรณ์"};
movements[22].description="SUPERSEDED_TEXT";
const cancelled={...movements[23],revision:2,request_id:randomUUID(),operation:"cancel"};
const future={...record("expense","ค่าเดินทาง","เดินทางไปร่วมกิจกรรม",0),business_date:nextYear+"-01-01",amount_satang:999999999999};
const history=[seed,...movements,revised,cancelled,future];
let reads=0;
const attempts=[];
export async function fixture(req,res,table){
  if(table==="club_access_current"){
    let raw="";for await(const c of req)raw+=c;
    const h=JSON.parse(raw).p_digest;
    res.end(JSON.stringify(h===digest(viewer)?{finance_read:true}:h===digest(ordinary)?{finance_read:false}:null));return true;
  }
  if(table==="club_cashbook_history"){reads++;res.end(JSON.stringify(history));return true;}
  if(table==="club_cashbook" && req.method==="POST"){
    let raw="";for await(const c of req)raw+=c;
    attempts.push(JSON.parse(raw));
    if(attempts.length===1){res.statusCode=400;res.end(JSON.stringify({code:"fixture"}));}
    else {res.statusCode=201;history.push({...attempts.at(-1),recorded_at:new Date().toISOString(),actor:"PRIVATE_ACTOR"});res.end();}
    return true;
  }
  return false;
}

export async function verify({p,ctx,base,password,visit,choose,capture}){
  const admin="/admin/finance",member="/club-finance";
  const hide=["PRIVATE_",seed.entry_id,movements[0].entry_id,movements[0].request_id,"SUPERSEDED_TEXT","evidence_revision","private_note","/admin/finance/evidence"];
  for(const token of ["",ordinary,viewer])for(const rsc of [false,true]){
    const response=await fetch(base+member+"?period=all",{headers:{...(token?{cookie:"ksw-member-session="+token}:{}),...(rsc?{RSC:"1"}:{})},redirect:"manual"});
    const permitted=token===viewer;
    assert.equal(response.status,permitted?200:307);
    assert.match(response.headers.get("cache-control"),/private.*no-store/);
    assert.match(response.headers.get("x-robots-tag"),/noindex/);
    if(!permitted)assert.equal(new URL(response.headers.get("location"),base).pathname,"/member");
    const content=await response.text();
    for(const marker of hide)assert(!content.includes(marker),marker);
    if(permitted){assert(content.includes("หมวดอื่น (รายการเดิม)"));assert(content.includes(samples[0][2]));}
    else assert(!content.includes(samples[0][2]));
  }
  await visit(admin,"th","/admin/login");await p.locator("input[type=password]").fill(password);await p.locator("main form button").click();await p.waitForURL(base+"/admin");
  const table=p.locator(".fin-table tbody tr"),dlg=p.getByRole("dialog");
  const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const top=()=>p.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  const stable=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
  async function interact(){
    const start=reads, picker=p.locator(".fin-filters select"), pager=p.locator(".fin-register .fin-pager");
    await pager.locator("button").last().click();assert.match(await pager.innerText(),/26–50/);
    await picker.first().selectOption("expense");assert.match(await pager.innerText(),/1–25/);
    assert(!(await picker.last().innerHTML()).includes("เงินสนับสนุนทั่วไป"));
    const category="ค่าเช่าสนามกีฬา";await picker.last().selectOption(category);await p.getByRole("searchbox").fill("ไม่พบรายการทดสอบ");
    assert.equal(await table.count(),0);assert.match(await pager.innerText(),/0–0/);
    assert.match(await p.locator(".fin-matches").innerText(),/0\.00/);
    await p.locator(".fin-reset").click();assert.equal(await table.count(),25);assert.equal(reads,start);
  }
  for(const locale of ["th","en"]){
    await visit(admin,"th");
    if(locale==="en")await choose("en");
    assert.equal(await p.locator("#statement-rows").innerText(),locale==="en"?"Transactions":"รายการรับ–จ่าย");
    for(const width of [320,390,1280,1440]){
      await p.setViewportSize({width,height:width<640?844:900});await stable();await fit();
      assert.equal(await table.count(),25);assert.equal(await p.locator(".fin-history li").count(),0);
      if(locale==="th")await actualThai(ctx,p,".mc-heading h1");
      await top();await stable();
      const shot=locale==="th"&&[390,1440].includes(width)||locale==="en"&&width===1280;
      const prefix=(width<640?"mobile":"desktop")+"-admin-"+locale;
      if(shot)await capture(prefix);
      if(shot&&width===390){await p.locator(".fin-register").evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));await stable();await capture(prefix+"-list");}
      await table.first().getByRole("button").click();await dlg.waitFor();
      assert(await dlg.locator("[name=reason]").evaluate(el=>el.required));
      assert(await dlg.locator("[name=confirmed]").evaluate(el=>el.required&&!el.checked));
      assert.equal(await dlg.locator("[name=operation]").inputValue(),"correct");
      await dlg.locator("[name=operation]").selectOption("cancel");assert.equal(await dlg.locator("[name=amount]").count(),0);
      await dlg.locator("[name=operation]").selectOption("correct");
      const box=await dlg.locator("footer button").boundingBox();assert(box.y>=0&&box.y+box.height<=(width<640?844:900));
      assert(await dlg.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      if(shot){await dlg.locator(".fin-body").evaluate(el=>el.scrollTop=0);await capture(prefix+"-editor");}
      await p.keyboard.press("Escape");await dlg.waitFor({state:"hidden"});
    }
    await interact();
  }
  const details=p.locator(".fin-history");await details.locator("summary").click();
  await details.locator("li").first().waitFor();
  assert.equal(await details.locator("li").count(),25);await details.locator("button").last().click();assert.match(await details.locator(".fin-pager").innerText(),/26–50/);
  await details.locator("summary").click();
  await p.locator(".fin-actions [data-kind=income]").click();await dlg.waitFor();
  const req=await dlg.locator("[name=request]").inputValue();
  await dlg.locator("[name=amount]").fill("42.09");await dlg.locator("[name=description]").fill("Synthetic receipt");
  await dlg.locator("[name=category]").selectOption(samples[0][1]);await dlg.locator("[name=confirmed]").check();
  await dlg.locator("footer button").click();await dlg.getByRole("alert").waitFor();
  assert.equal(await dlg.locator("[name=description]").inputValue(),"Synthetic receipt");
  await dlg.locator("footer button").click();await dlg.waitFor({state:"hidden"});
  assert.equal(attempts.length,2);assert.deepEqual(attempts[0],attempts[1]);
  assert.deepEqual([attempts[1].request_id,attempts[1].kind,attempts[1].amount_satang,attempts[1].category],[req,"income",4209,samples[0][1]]);
  await p.goto(base+member);await p.getByText("ตัวอย่างมุมมองสมาชิก · เฉพาะผู้ดูแล").waitFor();
  await ctx.clearCookies();await ctx.addCookies([{name:"ksw-member-session",value:viewer,url:base,httpOnly:true}]);
  await visit(member,"th");assert.equal(await p.locator(".fin-manage,main dialog,main form").count(),0);
  const current=await p.locator("#current-fund").locator("..").innerText();
  for(const width of [320,390,1280,1440]){
    await p.setViewportSize({width,height:width<640?844:900});await top();await stable();await fit();
    if([390,1440].includes(width)){const k=(width===390?"mobile":"desktop")+"-member-th";await capture(k);
      if(width===390){await p.locator(".fin-register").evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));await stable();await capture(k+"-list");}}
  }
  await interact();
  const period=p.locator("select[name=period]");
  async function settled(value){await p.waitForURL("**/club-finance?period="+value);await p.waitForFunction(v=>document.querySelector("select[name=period]").value===v && document.querySelector("#period-summary + p")?.textContent===document.querySelector("select[name=period] option:checked").textContent,value);}
  await period.selectOption(nextYear);await settled(nextYear);assert.equal(await table.count(),1);assert.match(await table.innerText(),/-/);
  for(const width of [320,390,1280,1440]){
    await p.setViewportSize({width,height:844});await fit();
    assert(await p.locator("main dd,.fin-amount,.fin-balance").evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)));
  }
  assert.equal(await p.locator("#current-fund").locator("..").innerText(),current);
  await period.selectOption("all");await settled("all");await p.reload();await settled("all");
  await p.goBack();await settled(nextYear);await p.goForward();await settled("all");
  console.log("PASS finance role boundaries + HTML/RSC privacy, period history, 1,000+ rows, client filtering, subtotal, pagination, admin retry and both viewports/locales");
}
