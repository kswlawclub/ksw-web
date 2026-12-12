// Synthetic PostgREST responses for the real protected Next route. No hosted credentials or data.
import assert from "node:assert/strict";
import { actualThai } from "./admin-center.browser.mjs";
import { bangkokDate, cashStatement, money } from "../src/lib/club-cashbook.ts";
import { analyticsRangeBounds } from "../src/lib/analytics/analytics-dashboard-math.ts";

const reads = [], failures = [];
let mode = "normal";
const today = bangkokDate(), month = today.slice(0,7);
const shift = offset => {
  const d = new Date(month + "-01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth()+offset); return d.toISOString().slice(0,10);
};
function entry(id,kind,date,amount,revision=1,operation="post") {
  return {entry_id:"PRIVATE_ENTRY_"+id,request_id:"PRIVATE_REQUEST",revision,operation,kind,business_date:date,
    amount_satang:amount,recorded_at:date+"T00:00:00Z",private_note:"PRIVATE_CASH_NOTE",actor:"PRIVATE_ACTOR"};
}
const ledger = [
  entry(1,"opening",shift(-1),120000),entry(2,"income",shift(-1),20000),
  entry(3,"income",today,2000),entry(3,"income",today,4000,2,"correct"),
  entry(4,"expense",today,3600),entry(4,"expense",today,3600,2,"cancel"),entry(5,"expense",today,500),
  entry(6,"income",shift(1),999999),
];
const people = [["ordinary","member",true],["extraordinary","staff",true],["ordinary","coach",true],
  ["extraordinary","assistant_coach",false],["ordinary","member",false]];
const partners = [true,false,true];
const events = [
  ["Spring invitational","upcoming",shift(1)],["Current club cup","active",shift(-1)],
  ["Archived cup","completed",shift(-1)],["Autumn cup","upcoming",shift(2)],
  ["Community tournament","upcoming",shift(3)],["Season finale","upcoming",null],["Later undated cup","upcoming",null],
].map(([name,season_status,start_date],i)=>({id:"00000000-0000-4000-8000-00000000000"+i,name,season_status,start_date,end_date:null}));
const projection = {club_members:"membership_type",sponsors:"id",analytics_events:"event_type,visitor_id",leagues:"id,name,season_status,start_date,end_date"};
export function handleFixture({req,res,u,table}) {
  if (!Object.hasOwn(projection,table) && table!=="club_cashbook_history") return false;
  const q=u.searchParams, offset=Number(q.get("offset")||0);
  reads.push({table,offset,time:performance.now()});
  function check(condition,label) { if (!condition) failures.push(table+": "+label); }
  function fail(){res.statusCode=403;res.end(JSON.stringify({message:"PRIVATE_DB_ERROR"}));return true;}
  function send(rows,count) {
    if (count!==undefined) res.setHeader("content-range", (rows.length ? offset+"-"+(offset+rows.length-1) : "*")+"/"+count);
    res.end(req.method==="HEAD" ? undefined : JSON.stringify(rows));return true;
  }
  check(req.method===(table==="sponsors"?"HEAD":table==="club_cashbook_history"?"POST":"GET"),"read-only method");
  if (projection[table]) check(q.get("select")===projection[table],"minimal projection");
  if (mode==="fail" || (mode==="partial" && table==="analytics_events" && offset>0)) return fail();
  if (table==="club_members" || table==="sponsors") {
    check(q.get("is_active")==="eq.true" && req.headers.prefer?.includes("count=exact"),"exact active filter");
    if (table==="sponsors") return send([],mode==="empty"?0:partners.filter(Boolean).length);
    const active = mode==="empty"?[]:people.filter(([, ,active])=>active).map(([membership_type])=>({membership_type}));
    if (mode==="large") return send(Array(100).fill(active[0]),157);
    return send(active,active.length);
  }
  if (table==="club_cashbook_history") return send(mode==="empty"?[]:mode==="zero"?[entry(1,"opening",today,0)]:ledger);
  if (table==="leagues") {
    check(q.get("season_status")==="in.(active,upcoming)" && q.get("limit")==="5" && q.get("order")==="start_date.asc.nullslast,id.asc","selection, order and limit");
    const selected=events.filter(e=>e.season_status!=="completed").sort((a,b)=>
      Number(!a.start_date)-Number(!b.start_date) || (a.start_date??"").localeCompare(b.start_date??"") || a.id.localeCompare(b.id));
    return send(mode==="empty"?[]:selected.slice(0,5));
  }
  const bounds=q.getAll("occurred_at"), start=bounds.find(x=>x.startsWith("gte."))?.slice(4), end=bounds.find(x=>x.startsWith("lt."))?.slice(3);
  check(end && start===analyticsRangeBounds(new Date(end),30).currentStart.toISOString(),"same Analytics window");
  check(q.get("order")==="occurred_at.asc,id.asc" && q.get("limit")==="1000","stable paging");
  check(offset>0 || req.headers.prefer?.includes("count=exact"),"exact first page count");
  const eventsInWindow = Array.from({length:1003},(_,i)=>({
    t:start,event_type:i<1000?"page_view":i===1000?"competition_view":i===1001?"sponsor_click":"other",
    visitor_id:"PRIVATE_VISITOR_"+(i%17),
  }));
  eventsInWindow.push({t:end,event_type:"page_view",visitor_id:"PRIVATE_END"},
    {t:"2000-01-01T00:00:00.000Z",event_type:"competition_view",visitor_id:"PRIVATE_BEFORE"});
  const filtered = mode==="empty"?[]:eventsInWindow.filter(e=>e.t>=start && e.t<end);
  return send(filtered.slice(offset,offset+600).map(({event_type,visitor_id})=>({event_type,visitor_id})),filtered.length);
}

export async function checkOverview({p,ctx,base,password,visit,choose,capture}) {
  const metric = k=>p.locator('[data-metric="'+k+'"]');
  const guest = await ctx.request.get(base+"/admin",{maxRedirects:0});
  assert([303,307,308].includes(guest.status()));assert.match(guest.headers().location,/\/admin\/login/);
  await visit("/admin","th","/admin/login");assert.deepEqual(reads,[]);
  const clientReads=[];p.on("request",r=>{if(r.url().includes(":49517/")) clientReads.push(r.method());});
  await p.locator("input[type=password]").fill(password);await p.locator("main form button").click();await p.waitForURL(base+"/admin");
  const admin=async(lang="en")=>{
    const main=await visit("/admin",lang);
    await p.waitForFunction(()=>{
      const main=document.querySelector(".ov-page");
      return main && main.querySelectorAll(".ov-value,.ov-state").length===4 &&
        main.querySelectorAll(".ov-events,.ov-activity,.ov-message").length===2 &&
        !/Loading…|กำลังโหลด…/.test(main.innerText);
    });
    return main;
  };
  const amounts=()=>p.locator(".ov-value").allTextContents();
  const privateFree = body=>assert.doesNotMatch(body,/PRIVATE_|private_note|lawyer_license_no|actor_id|request_id|visitor_id/);
  const expectedCash=money(cashStatement(ledger,month).closing);
  assert.equal(expectedCash,"1,435.00");
  for (const lang of ["th","en"]) {
    if (lang==="en") await choose(lang);
    for (const width of [320,390,768,1280,1440]) {
      await p.setViewportSize({width,height:width>=1280?900:844});
      const main=await admin(lang);
      assert.equal(await main.locator("h1").innerText(),lang==="th"?"ภาพรวมชมรม":"Club overview");
      assert.deepEqual(await amounts(),["3",expectedCash,"2","17"]);
      assert.deepEqual(await p.locator(".ov-activity dd").allTextContents(),["1,000","1","1"]);
      assert.equal(await main.locator("a").count(),5);
      assert.deepEqual(await main.locator("a").allTextContents(),["Current club cup","Spring invitational","Autumn cup","Community tournament","Season finale"]);
      const href=await main.locator("a").first().getAttribute("href");assert.equal(href,"/admin/competitions/"+events[1].id);
      assert.match(await main.innerText(),lang==="th"?/สามัญ 2 · วิสามัญ 1/:/Ordinary 2 · Extraordinary 1/);
      assert.match(await main.innerText(),lang==="th"?/ยังไม่ระบุวันที่/:/Dates not set/);
      const geometry=await p.locator(".ov-metrics").evaluate(el=>({cols:getComputedStyle(el).gridTemplateColumns.split(" ").length,
        fits:[...document.querySelectorAll("main *")].every(n=>!n.getClientRects().length || n.getBoundingClientRect().right<=innerWidth+1)}));
      assert.deepEqual(geometry,{cols:width>=1280?4:width>=460?2:1,fits:true});
      if (width===1440) assert.equal(await p.locator(".mc-side .mc-nav a:visible").count(),8);
      if (lang==="th" && (width===390 || width===1440)) {
        await actualThai(ctx,p,"main h1");await capture(width===390?"mobile-th":"desktop-th",{fullPage:true});
      }
      if(lang==="en" && width===390) {
        await capture("mobile-en",{fullPage:true});await p.locator(".mc-menu").click();
        assert.equal(await p.locator(".mc-drawer .mc-nav a:visible").count(),8);await p.keyboard.press("Escape");
      }
    }
  }
  reads.length=0;
  const t=performance.now();await admin();const elapsed=performance.now()-t;
  assert.deepEqual(reads.map(r=>r.table).sort(),["analytics_events","analytics_events","club_cashbook_history","club_members","leagues","sponsors"]);
  assert.deepEqual(reads.filter(r=>r.table==="analytics_events").map(r=>r.offset),[0,600]);
  console.log("Local fixture: 5 sources, 6 requests (1003 events / server cap 600). TTFB ms:",await p.evaluate(()=>Math.round(performance.getEntriesByType("navigation")[0].responseStart)),
    "navigation through visible content ms:",Math.round(elapsed));
  for (const rsc of [false,true]) {
    const reply=await p.evaluate(async rsc=>{
      const res=await fetch("/admin",{headers:rsc?{RSC:"1"}:{},redirect:"error"});
      return {type:res.headers.get("content-type"),cache:res.headers.get("cache-control"),body:await res.text()};
    },rsc);
    assert.match(reply.type,rsc?/text\/x-component/:/text\/html/);
    assert.match(reply.cache,/no-store/);privateFree(reply.body);
    assert(reply.body.includes(expectedCash),rsc?"authenticated RSC":"authenticated HTML");
  }
  mode="partial";await admin();assert.equal(await p.locator(".ov-activity dd").count(),0);
  assert.equal(await metric("analytics").locator(".ov-state").innerText(),"Unavailable");
  assert.deepEqual(await amounts(),["3",expectedCash,"2"]);assert.equal(await p.locator(".ov-events a").count(),5);
  mode="empty";await admin();assert.deepEqual(await amounts(),["0","0","0"]);
  assert.equal(await metric("finance").locator(".ov-state").innerText(),"Opening balance not set");
  assert.deepEqual(await p.locator(".ov-activity dd").allTextContents(),["0","0","0"]);
  assert.match(await p.locator("main").innerText(),/No current or upcoming competitions/);
  mode="zero";await admin();assert.equal(await metric("finance").locator(".ov-value").innerText(),"0.00");
  mode="large";await admin();assert.equal(await metric("members").locator(".ov-value").innerText(),"157");assert.equal(await metric("members").locator("small").count(),0);
  mode="fail";await admin();assert.deepEqual(await p.locator(".ov-state,.ov-message").allTextContents(),Array(6).fill("Unavailable"));
  assert.deepEqual(clientReads,[]);assert.deepEqual(failures,[]);
  console.log("PASS guest denial, aggregate-only HTML/RSC, fresh isolated failures/zeros, Bangkok ledger, active-only counts, paged analytics, competitions, TH/EN, actual Thai glyphs and five viewports.");
}
