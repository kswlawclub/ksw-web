// Imported only by the loopback browser harness. Fixture delay models a remote data round trip.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadRatingModule as load } from "./lib/football-rating-test-support.mjs";
import * as tree from "../src/lib/competition-tree.ts";
import { writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const queries = [], latency = 180;
const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const teams = [1, 2, 3, 4].map(n => ({ id: id(100+n), name: "Fixture Team "+n, is_active: true }));
const members = Array.from({length:32}, (_,i) => ({
  id:id(200+i), nickname:"Fixture "+i, is_active:true, lineup_enabled:true, membership_type:"ordinary", club_role:"member",
}));
const photos = Array.from({length:24}, (_,i) => ({
  id:id(300+i), title:"Fixture Photo "+i, category:i===0?"team-photo":"matchday", is_active:true, is_featured:i<4,
  image_url:"/team-logos/ksw-lc.png?full="+i, thumbnail_url:"/team-logos/ksw-lc.png?thumb="+i,
}));
const day = new Intl.DateTimeFormat("en-CA", { timeZone:"Asia/Bangkok", year:"numeric", month:"2-digit", day:"2-digit" }).format(new Date());

// Use the same 36-team schedule as the isolated Cup suite. No hosted rows.
const cupId=id(900), slug="lawyers-cup-28-general";
const groups=Array.from("ABCDEFGH",(name,i)=>({id:id(910+i),competition_id:cupId,name,qualifiers_count:2}));
const entrants=groups.flatMap(({id:group_id,name},g)=>Array.from({length:g<4?5:4},(_,i)=>({
  team_id:id(1000+g*10+i), group_id, name:"Fixture "+name+(i+1),
})));
const badges=entrants.map((t,i)=>({id:t.team_id,name:t.name,is_ksw:i===0,logo_url:null,is_active:true}));
const draw={id:cupId,groups,teams:entrants,completed:false,snapshot:[],revision:1};
const schedule=load("src/lib/standard-cup-schedule.ts",{"@/lib/competition-tree":tree});
const codes=new Map(schedule.drawMap(draw).map(t=>[t.code,t.team_id]));
let nextId=2000;
const slots=schedule.prepareSchedule(draw,readFileSync("scripts/fixtures/standard-cup-87.txt","utf8").trim(),true,()=>id(nextId++))
  .map(s=>({...s,match:s.kind==="group"?{
    id:id(3000+s.ref),status:"scheduled",home_team_id:codes.get(s.home),away_team_id:codes.get(s.away),
    home_score:null,away_score:null,winner_team_id:null,penalty_home_score:null,penalty_away_score:null,
  }:null}));
const event={id:cupId,name:"Fixture General",slug,competition_type:"cup",is_published:true,is_featured:true,
  season_status:"active",is_active:true,start_date:day,end_date:day};
export async function cupRequest(req,res,table) {
  const denied=(table==="competition_groups" || (scenario.strict && table==="competition_league_configs"))
    && req.headers.apikey==="fixture-only";
  if (scenario.fail === table) {
    res.statusCode=403;
    res.end(JSON.stringify({code:"42501", message:"permission denied for "+table}));
    return true;
  }
  if(!denied && table!=="standard_cup_state") return false;
  const started=performance.now();
  if(!denied){
    assert.equal(req.headers.apikey,"fixture-server-only");
    let input=""; for await(const chunk of req) input+=chunk;
    assert.equal(JSON.parse(input).p_id,cupId);
  }
  await delay(latency);
  queries.push({table:denied?"denied_"+table:table,started,ended:performance.now()});
  if(denied)res.statusCode=403;
  res.end(JSON.stringify(denied?{code:"42501",message:"permission denied for table "+table}:
    {...draw,slots,revision:scenario.revision}));
  return true;
}

const history = ["opening", "income"].map((kind, i) => ({
  entry_id:id(500+i), revision:1, request_id:id(510+i), operation:"post", kind, business_date:day,
  amount_satang:i ? 2345 : 100000, description:"Fixture "+kind, category:"Fixture category",
  private_note:"", reason:"", actor:"Fixture", evidence_revision:null, recorded_at:day+"T08:00:00Z",
}));
const scenario = { strict:false, fail:null, revision:1, hideTournament:false, score:1, failGallery:false, hideFirstMember:false };
export const shouldFail = table => table === "gallery_items" && scenario.failGallery;
const eventTypes = new Set();
export const noteEvent = event => eventTypes.add(event.event_type);
export async function projectRows(table, url, leagues, rows) {
  const started=performance.now();
  const archive=leagues.map((l,i)=>({...l,season_status:[0,3,5,6].includes(i)?"completed":l.season_status}));
  if(table==="leagues") rows=[event,...archive.map(l=>({...l,is_featured:false}))];
  if(table==="leagues" && scenario.hideTournament) rows=rows.filter(l=>l.slug!=="fixture-tournament");
  if(table==="competition_knockout_configs") rows=archive.slice(4).map(l=>({
    competition_id:l.id,template_key:l.slug==="fixture-standard"?"ksw_standard":"council_two_division",
    entrant_count:8,bracket_capacity:8,status:"reviewed",
  }));
  if(table==="sponsors") rows=[{id:id(600),name:"Fixture Partner",tier:"main",sort_order:1,is_active:true,logo_url:"/team-logos/ksw-lc.png?sponsor=1"}];
  if(table==="club_cashbook_history") rows=history;
  if(table==="teams") rows=teams;
  if(table==="gallery_items") rows=photos;
  if(table==="club_members") rows=members.map((m,i)=>({...m, rating:null, is_active:!(i===0 && scenario.hideFirstMember)}));
  if(table==="competition_league_configs") rows=[{competition_id:archive[0].id,template_key:"standard_league",fixture_version:1}];
  if(table==="competition_teams") rows=archive.flatMap(l=>teams.map((t,i)=>({competition_id:l.id,team_id:t.id,teams:t,is_active:true,display_order:i})));
  if(table==="matches") rows=archive.map(l=>({id:id(400+archive.indexOf(l)),league_id:l.id,status:"finished",league_fixture_version:1,home_team_id:teams[0].id,away_team_id:teams[1].id,home_score:scenario.score,away_score:0,match_date:day}));
  if(table==="competition_knockout_configs") rows.push({competition_id:cupId,template_key:"ksw_standard",organizer_revision:1,qualification_status:"pending",entrant_count:16,bracket_capacity:16});
  if(table==="teams") rows=[...rows,...badges];
  if(table==="competition_groups") rows=groups;
  if(table==="competition_teams") rows.push(...entrants.map((t,i)=>({...t,competition_id:cupId,is_active:true,teams:badges[i]})));
  if(table==="matches") rows.push(...slots.flatMap(s=>s.match?[{...s.match,league_id:cupId,group_id:s.groupId,competition_stage:"group",match_date:s.start}]:[]));
  for(const [key,value] of url.searchParams){
    if(value.startsWith("eq.")) rows=rows.filter(r=>String(r[key])===value.slice(3));
    if(value.startsWith("in.(")) rows=rows.filter(r=>value.slice(4,-1).split(",").includes(String(r[key])));
  }
  await delay(latency);
  queries.push({table,started,ended:performance.now()});
  return rows;
}

const routes=["/","/team","/gallery","/partners","/competitions","/competitions/"+slug,"/competitions/fixture-league","/lineup-builder","/club-finance","/admin"];
const content = ['main img[fetchpriority="high"]','main article h3','main button img','main img[alt*="Fixture Partner"]',
  'main a[href="/competitions/fixture-tournament"]','main [data-state="scheduled"]','main #table',
  'main #studio-marker-0','main #current-fund','main a[href^="/admin/competitions/"]'];
export async function measureRoutes({browser,base,password}) {
  assert.equal(new URL(base).hostname,"127.0.0.1");
  const output=[], admin=await browser.newContext(), login=await admin.newPage();
  await login.goto(base+"/admin/login"); await login.locator("input[type=password]").fill(password);
  await login.locator("form button").click();await login.waitForURL(base+"/admin");
  const authenticated=await admin.storageState();await admin.close();
  for(let iteration=0;iteration<3;iteration++)for(const [i,route] of routes.entries()){
    if(process.env.KSW_PERF_ONLY && !process.env.KSW_PERF_ONLY.split(",").includes(route)) continue;
    console.log(iteration,route);
    const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
      storageState:i>=7?authenticated:undefined,serviceWorkers:"block",reducedMotion:"reduce"});
    try{
      await ctx.addInitScript(()=>{
        window.benchLCP=0;
        new PerformanceObserver(list=>{for(const e of list.getEntries())window.benchLCP=e.startTime;}).observe({type:"largest-contentful-paint",buffered:true});
        document.addEventListener("click",e=>{if(e.target.closest?.("a[href]"))window.benchStart=performance.now();},true);
      });
      ctx.setDefaultTimeout(6500);
      const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:40,downloadThroughput:1000000,uploadThroughput:375000});
      const queryStats=start=>{
        const reads=queries.filter(q=>q.started>=start);
        return {reads:reads.length,querySpan:reads.length?Math.round(Math.max(...reads.map(q=>q.ended))-Math.min(...reads.map(q=>q.started))):0,
          tables:reads.map(q=>q.table).sort().join(",")};
      };
      for(const visit of ["cold","warm"]){
        const start=performance.now();
        const res=visit==="cold"?await p.goto(base+route):await p.reload();
        assert.equal(res.status(),200);assert.equal(new URL(p.url()).pathname,route);
        await p.locator("main h1").first().waitFor();await p.locator(content[i]).first().waitFor({state:"attached"});
        await p.evaluate(async()=>{
          await document.fonts.ready;
          const visible=[...document.images].filter(img=>{const r=img.getBoundingClientRect();return r.width && r.height && r.bottom>0 && r.top<innerHeight;});
          await Promise.all(visible.map(img=>img.decode().catch(()=>{})));
        });
        await p.waitForFunction(()=>window.benchLCP>0);
        await delay(200); // Allow the visible image/font paint to reach the LCP observer.
        const metrics=await p.evaluate(()=>{
          const nav=performance.getEntriesByType("navigation")[0],entries=[nav,...performance.getEntriesByType("resource")];
          return {ttfb:Math.round(nav.responseStart),lcp:Math.round(window.benchLCP),requests:entries.length,bytes:entries.reduce((n,e)=>n+e.transferSize,0)};
        });
        output.push({route,iteration,visit,...metrics,...queryStats(start)});
      }
      // A full visit to the origin resets Next's router state; target assets remain browser-warm.
      const source=route.startsWith("/competitions/")?"/competitions":route==="/partners"?"/team":"/partners";
      await p.goto(base+source);const previous=await p.locator("main h1").first().innerText();
      let link;
      if(route.startsWith("/competitions/")) link=p.locator('main a[href="'+route+'"]').first();
      else {
        await p.locator('header button[aria-expanded]:not([aria-haspopup])').click();
        link=p.locator('header > nav a[href="'+route+'"]');
      }
      await link.waitFor();const start=performance.now();await link.click();
      await p.waitForFunction(({route,previous})=>location.pathname===route&&document.querySelector("main h1")?.innerText.trim()&&document.querySelector("main h1").innerText!==previous,{route,previous});
      await p.locator(content[i]).first().waitFor({state:"attached"});
      const ms=await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(Math.round(performance.now()-window.benchStart)))));
      assert(Number.isFinite(ms)); output.push({route,iteration,visit:"click",ms,...queryStats(start)});
    } finally {await ctx.close();}
  }
  assert.equal(output.length,(process.env.KSW_PERF_ONLY?.split(",").length ?? routes.length)*9);
  await writeFile(process.env.KSW_PERF_OUTPUT,JSON.stringify(output)+"\n"); console.log("PASS",output.length,"route samples");
}

export async function verifyFreshness({browser,base}) {
  assert.equal(new URL(base).hostname,"127.0.0.1");
  const ctx=await browser.newContext(), p=await ctx.newPage();
  try {
    const read=async path=>{await p.goto(base+path);return p.locator("main").innerText();};
    scenario.strict=true;
    await checkCompetitionReads(ctx,p,base,read);
    await read("/gallery");
    assert.equal(await p.getByRole("heading",{name:"Fixture Photo 0",exact:true}).count(),1);
    const cover=p.locator("main header picture img");
    await cover.waitFor();assert.match(await cover.evaluate(el=>el.currentSrc),/thumb=1$/);
    await p.locator("main button").filter({has:p.getByRole("heading",{name:"Fixture Photo 1",exact:true})}).click();
    assert.match(await p.locator('[role="dialog"] img').getAttribute("src"),/full=1$/);
    photos[0].is_active=false;await read("/gallery");
    assert.equal(await p.getByRole("heading",{name:"Fixture Photo 0",exact:true}).count(),0);
    await read("/");assert.equal(await p.locator('main img[alt="Fixture Photo 0"]').count(),0);
    photos[0].is_active=true;photos[0].title="Edited cover";await read("/");
    assert.equal(await p.locator('main img[alt="Edited cover"]').count(),1);
    scenario.failGallery=true;await read("/");assert.equal(await p.locator('main img[alt="Edited cover"]').count(),0);
    scenario.failGallery=false;await read("/");assert.equal(await p.locator('main img[alt="Edited cover"]').count(),1);
    await read("/team");assert.equal(await p.getByRole("heading",{name:"ทนายFixture 0",exact:true}).count(),1);
    scenario.hideFirstMember=true;await read("/team");assert.equal(await p.getByRole("heading",{name:"ทนายFixture 0",exact:true}).count(),0);
    const detail="/competitions/fixture-tournament";
    assert.match(await read(detail),/1 ประตูรวม/);
    scenario.score=7;assert.match(await read(detail),/7 ประตูรวม/);
    scenario.hideTournament=true;await read("/competitions");
    assert.equal(await p.locator('main a[href="'+detail+'"]').count(),0);
    assert.equal((await p.goto(base+detail)).status(),404);
    scenario.hideTournament=false;assert.match(await read(detail),/Fixture Team 1/);
    for(const [path,redirect] of [["/admin","/admin/login"],["/lineup-builder","/member"],["/club-finance","/member"],["/member/hub","/member"]]){
      await p.goto(base+path);assert.equal(new URL(p.url()).pathname,redirect);
    }
    for (const type of ["page_view","gallery_view","competition_view"]) assert(eventTypes.has(type),"missing fixture event: "+type);
    console.log("PASS changed score, unpublish/republish, inactive member, Gallery thumbnail/original, edited/hidden/error/recovered photo, four guest guards and analytics delivery");
  } finally {await ctx.close();}
}

async function checkCompetitionReads(ctx,p,base,read) {
  const path="/competitions/"+slug, league="/competitions/fixture-league";
  const overview=async()=>{
    await read(path);
    assert.deepEqual(await p.locator("main dd").allTextContents(),["36","80","64","0"]);
    assert.equal(await p.locator('main a[href*="view=team&team="]').count()>0,true);
  };
  await overview();
  const tables=queries.map(q=>q.table);
  assert.equal(tables.filter(t=>t==="standard_cup_state").length,1);
  for(const t of ["matches","competition_groups","competition_bracket_nodes","competition_knockout_partitions"])
    assert(!tables.includes(t),t);
  assert(tables.includes("sponsors"));
  scenario.fail="competition_teams";
  await overview();
  assert(queries.some(q=>q.table==="teams"));
  const unavailable=async (url,pattern=/โหลดข้อมูลการแข่งขันไม่ได้/)=>{
    assert.match(await read(url),pattern);
    assert.equal(await p.locator("main [data-ref], main #table, main #group-standings").count(),0);
  };
  scenario.fail="standard_cup_state";
  for (const [value,pattern] of [["en",/Competition data unavailable/],["zh-Hans",/无法加载赛事数据/],["th",/โหลดข้อมูลการแข่งขันไม่ได้/]]) {
    await ctx.addCookies([{url:base,name:"ksw-public-language",value}]);
    await unavailable(path,pattern);
  }
  scenario.fail="competition_knockout_configs";
  await unavailable(path);
  scenario.fail=null;
  scenario.revision=2;
  await unavailable(path);
  scenario.revision=1;
  await overview();
  for(const variant of ["cup","council","standard","completed"]) {
    const url="/competitions/fixture-"+variant;
    await read(url);
    assert(await p.locator("main h1").count(),variant);
    assert(!await p.locator('main[role="alert"]').count());
    scenario.fail="competition_groups";
    await unavailable(url);
    scenario.fail=null;
  }
  for (const table of ["competition_league_configs","matches","competition_teams"]) {
    scenario.fail=table;
    await unavailable(league);
  }
  scenario.fail=null;
  await read(league);
  assert.equal(await p.locator("main #table").count(),1);
  assert(!queries.some(q=>q.table.startsWith("denied_")));
  console.log("PASS organizer projection, badge fallback, TH/EN/ZH errors, revision mismatch, recovery, legacy/Council/Standard and league boundaries");
}
