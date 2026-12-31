// Run against a production build compiled with the same loopback fixture URL.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import next from "next";
import sharp from "sharp";
import { knockoutFixture, runReview } from "./localization-review-fixture.mjs";
import { checkSelector } from "./localization-selector-fixture.mjs";

const dialogs = process.argv.includes("--dialog-inventory") ? await import("./dialog-inventory.browser.mjs") : null;
const center = process.argv.includes("--public-center") ? await import("./public-competition-center.browser.mjs") : process.argv.includes("--competition-center") ? await import("./competition-center.browser.mjs") : null;
const organizer=process.env.KSW_CUP_BROWSER==="1"?await import("./standard-cup.browser.mjs"):null;
const review = process.argv.includes("--review");
const selectorOnly = process.argv.includes("--selector");
const typographyOnly = process.argv.includes("--navigation-type");
const freshness = process.argv.includes("--performance-freshness");
const perf = freshness || process.argv.includes("--performance") ? await import("./performance-fixture.mjs") : null;

const adminColors = process.argv.includes("--admin-colors");
const memberAdmin = process.argv.includes("--member-export") ? await import("./member-export.browser.mjs") :
  process.argv.includes("--member-birth-year") ? await import("./member-birth-year.browser.mjs") :
  process.argv.includes("--member-profile-card") ? await import("./member-profile-card.browser.mjs") :
  process.argv.includes("--member-age-columns") ? await import("./member-age-columns.browser.mjs") :
  process.argv.includes("--member-profile-scroll") ? await import("./member-profile-scroll.browser.mjs") : process.argv.includes("--member-admin-uat") ? await import("./member-admin-uat.browser.mjs") : process.argv.includes("--member-admin") ? await import("./member-admin.browser.mjs") : null;
const filterPanels = process.argv.includes("--filter-panels");
const teamAdmin = filterPanels ? await import("./filter-panels.browser.mjs") :
  process.argv.includes("--team-center") ? await import("./team-center.browser.mjs") : null;
const sponsorAdmin = process.argv.includes("--sponsor-admin") ? await import("./sponsor-admin.browser.mjs") : null;
const overview = process.argv.includes("--club-overview") ? await import("./club-overview.browser.mjs") : null;
const management = adminColors || process.argv.includes("--admin-center") ? await import("./admin-center.browser.mjs") : null;
const fixture = "http://127.0.0.1:49517", password = randomUUID();
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: fixture, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture-only",
  SUPABASE_SERVICE_ROLE_KEY:perf || process.argv.includes("--public-center") ? "fixture-server-only" : "fixture-only", KSW_MEMBER_ACCESS_ENABLED:"true", KSW_ADMIN_PASSWORD:password, KSW_ADMIN_SESSION_SECRET:randomUUID(), NEXT_TELEMETRY_DISABLED:"1" });
const localOrigins = new Set([fixture]), fetchOriginal = globalThis.fetch;
globalThis.fetch = (input, init) => {
  assert(localOrigins.has(new URL(input instanceof Request ? input.url : input).origin), "Non-fixture request");
  return fetchOriginal(input, init);
};
const types = ["league", "cup", "friendly", "tournament"];
const leagues = types.map((type,i) => ({
  id:"00000000-0000-4000-8000-00000000000"+i, name:"Fixture "+type, slug:"fixture-"+type, competition_type:type,
  season_status:"active", is_active:true, is_published:true, season:"Season 6", created_at:"2026-01-01T00:00:00Z"
}));
leagues.push(...["council","standard","completed"].map((variant,i)=>({...leagues[1],id:"00000000-0000-4000-8000-00000000001"+i,slug:"fixture-"+variant,name:"Fixture "+variant, season_status:variant==="completed"?"completed":"active"})));
const photo = { id:randomUUID(), title:"Home", image_url:"/team-logos/ksw-lc.png", category:"training", is_active:true, is_featured:true, sort_order:1 };
const financeHistory=[];
const financeRegister = process.argv.includes("--finance-register") ? await import("./finance-register.browser.mjs") : null;
const db=createServer(async (req,res)=>{
  const u=new URL(req.url,fixture), table=u.pathname.split("/").at(-1);
  res.setHeader("Content-Type","application/json");
  if (memberAdmin?.preferences && table==="club_lineup_preferences") return memberAdmin.preferences(req,res);
  if (!perf && table==="club_lineup_preferences" && req.method==="GET") {
    res.setHeader("Content-Range","*/0");
    return res.end("[]");
  }
  if (dialogs && await dialogs.fixture(req,res,u,table,leagues)) return;
  if (center && await center.fixture(req,res,u,table,leagues)) return;
  if (organizer && await organizer.fixture(req,res,u,table,leagues))return;
  if (teamAdmin && await teamAdmin.fixture(req,res,u,table,leagues)) return;
  if (memberAdmin && await memberAdmin.fixture(req,res,u,table)) return;
  if (financeRegister && await financeRegister.fixture(req,res,table)) return;
  if (sponsorAdmin && await sponsorAdmin.handleFixture({req,res,u,table})) return;
  if (overview && overview.handleFixture({req,res,u,table})) return;
  if (management && await management.handleFixture({ req, res, u, table, leagues })) return;
  if (perf && await perf.cupRequest(req,res,table)) return;
  if (perf?.shouldFail(table)) {res.statusCode=503;return res.end(JSON.stringify({message:"Fixture unavailable"}));}
  if (perf && req.method==="POST" && table==="analytics_events") {
    let body="";for await (const chunk of req) body+=chunk;
    perf.noteEvent(JSON.parse(body));res.statusCode=201;return res.end();
  }
  if(!["GET","HEAD"].includes(req.method) && !["club_cashbook_history","club_access_admin_list"].includes(table)) {res.statusCode=405;return res.end("[]");}
  let rows=[];
  if(table==="gallery_items")rows=[photo];
  if(table==="club_cashbook_history")rows=financeHistory;
  if(table==="competition_knockout_configs"){
    const cup=leagues.slice(4).find(l=>u.searchParams.get("competition_id")==="eq."+l.id);
    if(cup)rows=[{competition_id:cup.id,template_key:cup.slug==="fixture-standard"?"ksw_standard":"council_two_division",entrant_count:8,bracket_capacity:8,status:"reviewed"}];
  }
  if(table==="competition_knockout_partitions" && u.searchParams.get("competition_id")==="eq."+leagues[4].id){
    rows=["division_1","division_2"].map(partition_key=>({partition_key,status:"reviewed",entrant_count:4,bracket_capacity:4}));
  }
  if(table==="leagues"){
    rows=leagues.filter(r=>["id","slug","name","season","competition_type"].every(k=>!u.searchParams.has(k)||u.searchParams.get(k)==="eq."+r[k]));
  }
  if (review) rows = knockoutFixture(table, u, leagues[5].id) ?? rows;
  if (perf) {
    rows = await perf.projectRows(table, u, leagues, rows);
    res.setHeader("Content-Range","*/"+rows.length);
  }
  res.end(JSON.stringify(req.headers.accept?.includes("vnd.pgrst.object") ? rows[0]??null : rows));
});
let app,server,browser;
try{
  db.listen(49517,"127.0.0.1");await once(db,"listening");
  app=next({dev:false,hostname:"127.0.0.1"});await app.prepare();
  server=createServer(app.getRequestHandler());server.listen(0,"127.0.0.1");await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port;localOrigins.add(base);
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE||"playwright");
  browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-sync","--disable-background-networking","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:selectorOnly||Boolean(organizer || center || dialogs || filterPanels),serviceWorkers:"block",reducedMotion:"reduce"});
  ctx.setDefaultTimeout(8000);
  await ctx.route("**/api/analytics/events",r=>r.fulfill({status:204}));
  await ctx.route("**/*",r=>new URL(r.request().url()).origin===base || ((management || sponsorAdmin) && new URL(r.request().url()).origin===fixture) ? r.fallback() : r.abort());
  const p=await ctx.newPage(), errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  async function visit(path,locale,expected=path){
    const response=await p.goto(base+path,{waitUntil:"domcontentloaded"});
    assert.equal(new URL(p.url()).pathname,expected,path);
    assert.equal(response.status(),200,path);
    assert.match(await response.text(),new RegExp('<html[^>]*lang="'+locale+'"'),"Initial HTML: "+path);
    await p.waitForFunction(l=>document.documentElement.lang===l,locale);
    const main=p.locator("main").first();await main.waitFor();
    assert(!(await main.innerText()).includes("Application error"),path);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+" width");
    return main;
  }
  async function audit(main,path,language) {
    if(language!=="en"||!process.env.KSW_COPY_AUDIT)return;
    const text=await main.innerText();
    for(const line of [...new Set(text.split("\n").filter(s=>/[\u0e00-\u0e7f]/.test(s)))])console.log("COPY",path,line);
  }
  async function choose(value){
    await p.locator('header button[aria-haspopup="menu"]').click();
    await p.locator(`header [role="menuitemradio"][lang="${value}"]`).click();
    await p.waitForFunction(v=>document.documentElement.lang===v,value);
  }
  async function capture(name, options = {}, page = p){
    if(!process.env.KSW_QA_OUTPUT)return;
    await mkdir(process.env.KSW_QA_OUTPUT,{recursive:true});await page.evaluate(()=>document.fonts.ready);
    await sharp(await page.screenshot(options)).webp({quality:83}).toFile(join(process.env.KSW_QA_OUTPUT,name+".webp"));
  }
  async function checkAdminChoices() {
    const picker=p.locator('header button[aria-haspopup="menu"]');await picker.click();
    assert.equal(await p.getByRole("menuitemradio").count(),2);
    await p.keyboard.press("Escape");
  }
  if (dialogs) {
    await dialogs.verify({p,ctx,base,password,visit,capture});
  } else if (center) {
    await center.verify({p,ctx,base,password,visit,choose,capture,leagues});
  } else if (organizer) {
    await organizer.verify({p,ctx,password,base,visit,capture});
  } else if (teamAdmin) {
    await teamAdmin.verify({p,ctx,base,password,visit,choose,capture,leagues});
  } else if (memberAdmin) {
    await memberAdmin.verify({p,ctx,base,password,visit,choose,capture});
  } else if (financeRegister) {
    await financeRegister.verify({p,ctx,base,password,visit,choose,capture});
  } else if (sponsorAdmin) {
    await sponsorAdmin.checkSponsors({p,ctx,base,password,visit,choose,capture});
  } else if (overview) {
    await overview.checkOverview({p,ctx,base,password,visit,choose,capture});
  } else if (adminColors) {
    const { checkAdminColors } = await import("./admin-center-colors.browser.mjs");
    await checkAdminColors({p,base,password,leagues,visit,choose,capture});
  } else if (management) {
    await management.checkAdminCenter({p,ctx,base,password,leagues,visit,choose,capture});
  } else if (perf) {
    if (freshness) await perf.verifyFreshness({ browser, base });
    else await perf.measureRoutes({ browser, base, password });
  } else if (typographyOnly) {
    const { checkNavigationType } = await import("./navigation-typography.mjs");
    await checkNavigationType({p,ctx,visit,choose,password,base});
  } else if (selectorOnly) {
    await checkSelector({p,base,password,visit,choose,capture});
  } else if (review) {
    await runReview({ p, ctx, base, fixture, leagues, financeHistory, password, visit, choose, capture });
  } else {
  await visit("/","th");await choose("en");await visit("/","en");
  assert.equal(await p.locator("main h1").innerText(),"Khlong Sam Wa Lawyers Club");
  for(const [lang,width] of [["en",1440],["zh-Hans",390],["th",320]]){
    await p.setViewportSize({width,height:width===1440?900:844});await choose(lang);
    for(const path of ["/","/team","/gallery","/partners","/competitions",...leagues.map(l=>"/competitions/"+l.slug)]){
      const main=await visit(path,lang);await audit(main,path,lang);
      if(lang!=="th")assert.doesNotMatch(await main.innerText(),/ยืนยันสายแล้ว|ยังไม่มีโปรแกรมรอบน็อกเอาต์|สรุปแชมป์|ผลสรุปกำลังจัดเตรียม/,path);
      if(path==="/gallery"){assert((await main.innerText()).includes("Home"),"Original image title");await capture("gallery-"+lang);}
      if(path==="/team"&&lang==="zh-Hans"){
        const cdp=await ctx.newCDPSession(p);await cdp.send("DOM.enable");await cdp.send("CSS.enable");
        const {root}=await cdp.send("DOM.getDocument");const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:root.nodeId,selector:"main h1"});
        const {fonts}=await cdp.send("CSS.getPlatformFontsForNode",{nodeId});assert(fonts.some(f=>f.glyphCount>0&&/pingfang|cjk|heiti|yahei|hiragino|songti/i.test(f.postScriptName+" "+f.familyName)),"CJK glyph fallback: "+JSON.stringify(fonts));await cdp.detach();
      }
      if(path.includes("/competitions/"))assert((await main.innerText()).includes("Fixture "+path.split("-").at(-1)),path);
    }
    await visit("/seasons/thai-lawyers-league-season-6",lang,"/competitions/fixture-league");
    console.log("PASS public routes/competition variants, archive redirect and width:",lang,width);
  }
  await choose("zh-Hans");await visit("/admin/gallery","th","/admin/login");
  await checkAdminChoices();
  await choose("en");await p.locator('input[type=password]').fill("wrong");await p.locator("form button").click();
  await p.getByText("Wrong password. Please try again.").waitFor();
  await p.locator('input[type=password]').fill(password);await p.locator("form button").click();await p.waitForURL(base+"/admin");
  // The Studio still uses the public language preference, but now requires access.
  await visit("/lineup-builder","zh-Hans");
  for(const [lang,label] of [["th","คู่มือแผนการเล่น"],["en","Formation Guide"],["zh-Hans","阵型指南"]]){
    await choose(lang);await p.getByRole("button",{name:label,exact:true}).click();
    await p.getByRole("dialog").waitFor();await p.keyboard.press("Escape");
  }
  await visit("/admin","en");
  for(const [lang,width] of [["en",1440],["th",390]]){
    await p.setViewportSize({width,height:width===1440?900:844});await choose(lang);
    for(const path of ["/admin","/admin/teams","/admin/members","/admin/members/access","/admin/gallery","/admin/sponsors","/admin/analytics","/admin/system/competition-test","/admin/competitions",...leagues.map(l=>"/admin/competitions/"+l.id),"/admin/finance"]){
      const main=await visit(path,lang);await audit(main,path,lang);await checkAdminChoices();
      if(lang==="en" && path.startsWith("/admin/competitions/"))assert.doesNotMatch(await main.innerText(),/[ก-ฮ]/,"Untranslated fixture workspace: "+path);
      if(path==="/admin/members/access"){
        await main.getByRole("button",{name:lang==="en"?"New registration":"ลงทะเบียนใหม่"}).click();
        const dialog=p.getByRole("dialog");await dialog.waitFor();
        assert.equal(await dialog.locator('select[name="level"]').inputValue(),"none");
        await p.keyboard.press("Escape");
      }
      if(path==="/admin/gallery"){
        await main.getByRole("button",{name:lang==="en"?"Edit Home":"แก้ไข Home",exact:true}).click();
        assert.equal(await p.locator("#gallery-editor input").filter({visible:true}).first().inputValue(),"Home");
      }
      if(path==="/admin/finance"){
        await main.getByRole("button",{name:lang==="en"?"Set opening balance":"ตั้งยอดเริ่มต้น"}).click();
        const d=p.getByRole("dialog");await d.waitFor();assert.equal(await d.locator("[name=kind]").inputValue(),"opening");
        assert.equal(await d.locator("[name=category]").inputValue(),"ยอดตั้งต้น");await capture("finance-"+lang);await p.keyboard.press("Escape");
      }
    }
    console.log("PASS authenticated Admin pages, finance dialog and original form values:",lang,width);
  }
  const businessDate=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  for(const [kind,amount,description] of [["opening",100000,"Fixture opening"],["income",2345,"Fixture income"]])financeHistory.push({entry_id:randomUUID(),revision:1,request_id:randomUUID(),operation:"post",kind,business_date:businessDate,amount_satang:amount,description,category:"Fixture category",private_note:"",reason:"",actor:"Fixture",evidence_revision:null,recorded_at:businessDate+"T08:00:00Z"});
  for(const lang of ["en","th"]){await choose(lang);const main=await visit("/admin/finance",lang);const view=await main.innerText();for(const expected of ["Fixture income","1,023.45","23.45"])assert(view.includes(expected),lang+" finance "+expected);}
  console.log("PASS synthetic opening balance and receipt agree across TH/EN");
  await visit("/admin/matches","th","/admin/competitions");
  await visit("/club-finance","th");assert.equal(await p.locator('header [aria-haspopup="menu"]').count(),0);
  await visit("/","zh-Hans");await visit("/member","th");assert.equal(await p.locator('header [aria-haspopup="menu"]').count(),0);
  await ctx.addCookies([{url:base,name:"ksw-public-language",value:"invalid"}]);await visit("/","th");

  console.log("PASS locale persistence, protected routes, invalid-cookie fallback and browser error checks");
  }
  assert.deepEqual(errors,[],"Browser errors");await ctx.close();
}catch(error){console.error(error);process.exitCode=1;}finally{
  await browser?.close();
  if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
  await app?.close();
  if(db.listening){db.closeAllConnections();await new Promise(r=>db.close(r));}
  globalThis.fetch=fetchOriginal;
}
