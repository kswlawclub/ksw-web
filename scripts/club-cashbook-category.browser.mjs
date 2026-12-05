// Run after a loopback fixture build (same environment as club-cashbook-http.test.mjs).
// Open the printed local URL. In the focused select, use Space, End, Enter at each viewport.
import assert from "node:assert/strict";
import {createHmac, randomUUID} from "node:crypto";
import {once} from "node:events";
import {createServer} from "node:http";
import next from "next";

async function checkEditor() {
  const frame=document.querySelector("iframe");
  const check=(ok,label)=>{if(!ok)throw Error(label)};
  const wait=async(fn,label,ms=8000)=>{
    const end=Date.now()+ms;
    while(Date.now()<end){const result=fn();if(result)return result;await new Promise(r=>setTimeout(r,40))}
    throw Error(label);
  };
  const income=["เงินสนับสนุนทั่วไป","เงินสนับสนุนจากผู้สนับสนุน (Sponsor)","เงินสมทบกิจกรรมชมรม","เงินรางวัลการแข่งขัน","รายรับอื่น ๆ"];
  const expense=["ค่าเช่าสนามกีฬา","ค่าลงทะเบียนการแข่งขัน","ค่าอุปกรณ์กีฬาและเครื่องแต่งกาย","ค่าอาหารและเครื่องดื่ม","ค่าเดินทาง","ค่าใช้จ่ายในการจัดกิจกรรมชมรม","รายจ่ายอื่น ๆ"];
  for(const width of [1440,375]){
    frame.width=width;
    frame.src="/admin/finance";
    await wait(()=>frame.contentDocument?.querySelector("main table") && frame.contentDocument.querySelector('header a[href="/club-finance"]'),"hydrated fixture ledger");
    const d=frame.contentDocument,w=frame.contentWindow;
    const click=async label=>{
      const button=await wait(()=>Array.from(d.querySelectorAll("main button")).find(b=>(b.getAttribute("aria-label")||b.textContent)===label),"button "+label);
      button.click();
    };
    const dialog=()=>d.querySelector("dialog[open]");
    const select=(el,value)=>{el.value=value;el.dispatchEvent(new w.Event("change",{bubbles:true}))};
    const close=async()=>{await click("ปิด");await wait(()=>!dialog(),"close dialog")};
    const field=name=>dialog().querySelector('[name="'+name+'"]');
    await click("ตรวจสอบยอดตั้งต้น");await wait(dialog,"opening editor");
    check(field("category").value==="ยอดตั้งต้น","opening category");await close();
    await click("จัดการ Legacy fixture");await wait(dialog,"correction");
    check(field("category").value==="เงินบริจาคเดิม","preserve legacy");await close();
    await click("รายรับ");await wait(dialog,"new income");
    const cat=field("category"),kind=field("kind");
    const options=()=>Array.from(cat.options).slice(1).map(o=>o.value).join("|");
    check(options()===income.join("|")&&cat.value===""&&cat.validity.valueMissing,"income picker");
    select(cat,income[1]);select(kind,"expense");await wait(()=>options()===expense.join("|"),"expense picker");
    check(cat.value===""&&cat.validity.valueMissing,"clear incompatible selection");
    check(cat.labels.length===1&&cat.options[0].text==="เลือกหมวดหมู่","accessible placeholder");
    check(d.documentElement.scrollWidth<=w.innerWidth&&dialog().scrollWidth<=dialog().clientWidth,"viewport fit");
    const desc=field("description"),note=field("note");
    check(desc.labels[0].textContent==="รายการรับ–จ่าย"&&desc.required&&d.getElementById(desc.getAttribute("aria-describedby")).textContent==="ข้อมูลนี้จะแสดงให้สมาชิกเห็นเมื่อเปิดสิทธิ์","public description");
    check(note.labels[0].textContent==="หมายเหตุภายใน (ถ้ามี)"&&!note.required&&d.getElementById(note.getAttribute("aria-describedby")).textContent==="เฉพาะผู้ดูแลเท่านั้น","private note");
    frame.focus();cat.focus();document.title="KSW category keyboard "+width;
    await wait(()=>cat.value===expense.at(-1),"keyboard did not select Other",180000);
    const description="Fixture "+width;desc.value=description;note.value="PRIVATE_NOTE_FIXTURE";field("amount").value="1";
    const form=cat.form;check(!form.checkValidity()&&!field("confirmed").checked,"confirmation required");
    field("confirmed").click();check(form.checkValidity(),"valid confirmed form");form.requestSubmit();
    await wait(()=>!dialog()&&d.querySelector("tbody")?.textContent.includes(description),"saved row refresh");
    const filter=Array.from(d.querySelectorAll("main select")).find(s=>Array.from(s.options).some(o=>o.text==="ทุกหมวด"));
    select(filter,expense.at(-1));await wait(()=>!d.querySelector("tbody").textContent.includes("Legacy fixture"),"filter excludes legacy");
    check(d.querySelector("tbody").textContent.includes(description),"filter finds persisted Other");
    select(filter,"เงินบริจาคเดิม");await wait(()=>d.querySelector("tbody").textContent.includes("Legacy fixture"),"filter retains legacy");
    frame.src="about:blank";await wait(()=>!frame.contentDocument?.querySelector("main"),"reset viewport");
  }
}

const fixture="http://127.0.0.1:49517",host="ksw-category-"+randomUUID()+".localhost",secret=randomUUID();
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:fixture,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture-only",
  SUPABASE_SERVICE_ROLE_KEY:"fixture-only",KSW_ADMIN_PASSWORD:randomUUID(),KSW_ADMIN_SESSION_SECRET:secret,NEXT_TELEMETRY_DISABLED:"1"});
const nativeFetch=globalThis.fetch,allowed=new Set([fixture]);
globalThis.fetch=(input,init)=>{
  assert(allowed.has(new URL(input instanceof Request?input.url:input).origin),"External network not permitted");
  return nativeFetch(input,init);
};
const date=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const rows=["opening","income"].map((kind,i)=>({kind,entry_id:randomUUID(),request_id:randomUUID(),revision:1,operation:"post",
  business_date:date,amount_satang:i*500,category:i?"เงินบริจาคเดิม":"ยอดตั้งต้น",description:i?"Legacy fixture":"Opening fixture",
  actor:"shared_admin",private_note:"",reason:"",recorded_at:new Date().toISOString(),evidence_revision:null}));
const db=createServer(async(q,r)=>{
  r.setHeader("Content-Type","application/json");
  if(q.headers.apikey!=="fixture-only"){r.writeHead(403);return r.end("{}")}
  if(q.url==="/rest/v1/rpc/club_cashbook_history")return r.end(JSON.stringify(rows));
  if(q.method==="POST"&&q.url==="/rest/v1/club_cashbook"){
    let body="";for await(const chunk of q)body+=chunk;
    rows.push({...JSON.parse(body),actor:"shared_admin",recorded_at:new Date().toISOString()});
    r.writeHead(201);return r.end();
  }
  r.writeHead(404);r.end("{}");
});
const app=next({dev:false,hostname:host}),route="/"+randomUUID();let base,finish;
const done=new Promise(resolve=>{finish=resolve});
const site=createServer(async(q,r)=>{
  if(q.headers.host!==new URL(base).host){r.writeHead(403);return r.end()}
  if(q.url===route){
    const exp=String(Date.now()+360000);
    r.setHeader("Set-Cookie","ksw-admin-session="+exp+"."+createHmac("sha256",secret).update(exp).digest("hex")+"; HttpOnly; SameSite=Strict; Path=/; Max-Age=360");
    r.setHeader("Content-Type","text/html; charset=utf-8");r.setHeader("Cache-Control","no-store");
    return r.end('<title>KSW category fixture</title><iframe height="810" title="Synthetic editor"></iframe><script>('+checkEditor.toString()+')().then(()=>report("PASS"),e=>report(e.message));function report(value){document.title="KSW category "+value;fetch(location.pathname+"/result",{method:"POST",body:value})}</script>');
  }
  if(q.url===route+"/result"&&q.method==="POST"&&q.headers.origin===base){
    let value="";for await(const chunk of q)value+=chunk;r.end("ok");finish(value);return;
  }
  r.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'");
  return app.getRequestHandler()(q,r);
});
let timer;
try{
  db.listen(49517,"127.0.0.1");await once(db,"listening");await app.prepare();
  site.listen(0,"127.0.0.1");await once(site,"listening");base="http://"+host+":"+site.address().port;allowed.add(base);
  console.log("Local fixture:",base+route);
  timer=setTimeout(()=>finish("fixture timed out"),350000);
  assert.equal(await done,"PASS");
  assert.deepEqual(rows.slice(2).map(r=>[r.description,r.category,r.private_note,r.operation,r.amount_satang]),[1440,375].map(w=>["Fixture "+w,"รายจ่ายอื่น ๆ","PRIVATE_NOTE_FIXTURE","post",100]));
  console.log("PASS: desktop/mobile category editor, keyboard, confirmation, in-memory persistence and saved-value filters.");
}catch(error){
  console.error(error.message);process.exitCode=1;
}finally{
  clearTimeout(timer);for(const s of [site,db])if(s.listening){s.closeAllConnections();await new Promise(resolve=>s.close(resolve))}
  await app.close();globalThis.fetch=nativeFetch;
}
