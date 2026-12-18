// Mounted only by the isolated loopback harness in --admin-center mode.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

export function registerRows(res,u,list){
  const q=u.searchParams,start=Number(q.get("offset")??0),limit=Number(q.get("limit")??20);
  let rows=list.map(l=>({classification:"unknown",team_count:0,group_count:null,progress:{finished:0,total:0},...l}));
  for(const key of ["id","classification","competition_type","season_status","is_published"]){
    const op=q.get(key);
    if(op?.startsWith("eq."))rows=rows.filter(l=>String(l[key])===op.slice(3));
    if(op?.startsWith("neq."))rows=rows.filter(l=>String(l[key])!==op.slice(4));
  }
  const search=q.get("search_text");
  if(search)rows=rows.filter(l=>[l.name,l.season,l.slug].join(" ").toLowerCase().includes(search.slice(7,-1).toLowerCase()));
  if(q.get("order")?.startsWith("name"))rows.sort((a,b)=>a.name.localeCompare(b.name));
  res.setHeader("Content-Range",start+"-"+Math.max(start,Math.min(start+limit,rows.length)-1)+"/"+rows.length);
  res.end(JSON.stringify(rows.slice(start,start+limit)));
  return true;
}

export async function handleFixture({req,res,u,table,leagues}) {
  const origin = req.headers.origin;
  if (origin && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) {
    res.setHeader("access-control-allow-origin",origin);
    res.setHeader("access-control-allow-headers", "apikey,authorization,content-type,x-client-info,accept-profile,prefer");
  }
  if (req.method === "OPTIONS") {res.end(); return true;}
  if (table === "admin_competition_register") return registerRows(res,u,leagues);
  if (table === "club_members" && req.method === "GET") {
    res.end(JSON.stringify([{id:"00000000-0000-4000-8000-000000000088",nickname:"ทดสอบ",is_active:true,membership_type:"ordinary",club_role:"member",lineup_enabled:false}]));
    return true;
  }
  if (table !== "leagues" || !["POST","PATCH"].includes(req.method)) return false;
  let raw = ""; for await (const chunk of req) raw += chunk;
  const data = JSON.parse(raw);
  await delay(250);
  if (req.method === "POST") {
    const row = {...data,id:randomUUID(),created_at:"2026-01-01T00:00:00Z"};
    leagues.push(row);res.statusCode=201;res.end(JSON.stringify({id:row.id}));
  } else {
    const row = leagues.find(l => "eq."+l.id === u.searchParams.get("id"));
    assert(row,"fixture update must target a known record");Object.assign(row,data);res.statusCode=204;res.end();
  }
  return true;
}

export async function actualThai(ctx,p,selector) {
  await p.locator(selector).first().waitFor();
  await p.evaluate(()=>document.fonts.ready);
  const cdp = await ctx.newCDPSession(p);
  try {
    await cdp.send("DOM.enable");await cdp.send("CSS.enable");
    const {root}=await cdp.send("DOM.getDocument");
    const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:root.nodeId,selector});
    assert(nodeId,selector);
    const {fonts}=await cdp.send("CSS.getPlatformFontsForNode",{nodeId});
    assert(fonts.some(f=>f.isCustomFont && f.glyphCount>0 && /plex.*thai/i.test(f.postScriptName)),selector+": "+JSON.stringify(fonts));
  } finally {await cdp.detach();}
}

export async function checkAdminCenter({p,ctx,base,password,leagues,visit,choose,capture}) {
  const width = w=>p.setViewportSize({width:w,height:w<600?844:900});
  const button = (parent,name)=>parent.getByRole("button",{name,exact:true});
  const editor=p.locator(".mc-form-dialog");
  const fits = async selector => {
    for (const box of await p.locator(selector).evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length).map(n=>{const r=n.getBoundingClientRect();return [r.left,r.right,innerWidth]})))
      assert(box[0]>=-1 && box[1]<=box[2]+1,selector+" clipped "+box.join(","));
  };
  await width(1440);
  await visit("/","th");await choose("en");
  for (const path of ["/admin/competitions","/admin/members/access"]) await visit(path,"th","/admin/login");
  assert.equal(await p.locator(".mc-side,footer").count(),0);await actualThai(ctx,p,"main h1");
  await p.locator("input[type=password]").fill(password);await p.locator("main form button").click();await p.waitForURL(base+"/admin");
  await actualThai(ctx,p,".mc-heading h1");await capture("desktop-dashboard");
  assert.equal(await p.locator(".ov-metric").count(),4);
  await p.locator(".mc-collapse").click();assert.equal(await p.locator(".mc-rail .mc-nav a:visible").count(),8);await p.locator(".mc-collapse").click();
  await p.locator('.mc-side a[href="/admin/competitions"]').click();
  await p.locator(".cc-row").first().waitFor();await capture("desktop-register");
  assert.equal(await editor.isVisible(),false);
  await p.locator(".mc-heading .mc-primary").click();await actualThai(ctx,p,".mc-form-head h2");await actualThai(ctx,p,".mc-form-dialog label");
  await capture("desktop-form");await p.keyboard.press("Escape");
  await choose("en");
  const rows=p.locator(".cc-row");
  const count=n=>p.waitForFunction(n=>n?document.querySelectorAll(".cc-row").length===n:!!document.querySelector(".cc-list>p"),n);
  await p.locator(".cc-search input").fill("Cup");await count(1);
  await p.locator(".cc-filters select").first().selectOption("league");await count(0);
  await p.locator(".cc-search input").fill("");await count(1);
  await p.locator(".cc-filters select").first().selectOption("");
  await p.locator(".cc-filters select").nth(1).selectOption("completed");await count(1);
  await rows.first().locator(".cc-go button").click();await button(p.locator(".cc-dialog"),"Edit").click();assert(await editor.locator('input[pattern]').isDisabled());await p.keyboard.press("Escape");
  await p.locator(".cc-filters select").nth(1).selectOption("");
  await p.locator(".cc-filters select").nth(2).selectOption("hidden");await count(0);
  await p.locator(".cc-filters select").nth(2).selectOption("all");
  for (const i of [2,1]) {
    await rows.first().locator(".cc-go button").click();
    const target=p.locator(".cc-actions button").nth(i);
    const prompt=p.waitForEvent("dialog").then(d=>d.dismiss());await target.click();await prompt;
  }
  const before=leagues.length;
  await p.locator(".mc-heading .mc-primary").click();
  await editor.locator('button[type=submit]').click();assert(await editor.locator("input:invalid").count()>0);
  const name=editor.locator("input").first();
  await name.fill("Fixture rehearsal");
  const keep=p.waitForEvent("dialog").then(d=>d.dismiss());await p.keyboard.press("Escape");await keep;
  assert.equal(await name.inputValue(),"Fixture rehearsal");
  const discard=p.waitForEvent("dialog").then(d=>d.accept());await button(editor,"Cancel").click();await discard;
  assert.equal(await editor.isVisible(),false);assert.equal(leagues.length,before);
  await p.locator(".mc-heading .mc-primary").click();await name.fill("Fixture rehearsal");
  await editor.locator('button[type=submit]').click();await editor.locator('button[type=submit]:disabled').waitFor();
  await editor.waitFor({state:"hidden"});assert.equal(leagues.length,before+1);
  const created=leagues.at(-1);assert.equal(created.slug,"fixture-rehearsal");assert.equal(created.is_published,false);
  const row=rows.filter({has:p.getByRole("heading",{name:"Fixture rehearsal",exact:true})});
  await row.locator(".cc-go button").click();await button(p.locator(".cc-dialog"),"Edit").click();await name.fill("Fixture revised");await editor.locator('button[type=submit]').click();
  await editor.waitFor({state:"hidden"});assert.equal(created.name,"Fixture revised");assert.equal(leagues.length,before+1);
  await choose("th");
  for(const w of [320,390,1280,1440]) {
    await width(w);await visit("/admin/competitions","th");await rows.first().waitFor();
    await fits(".mc-heading button,.cc-go button,.cc-go a,.cc-filters select:visible");
    if(w===390){await capture("mobile-register");await p.locator(".mc-menu").click();await capture("mobile-drawer");
      await p.keyboard.press("Escape");assert(await p.locator(".mc-menu").evaluate(el=>el===document.activeElement));
      await p.locator(".mc-menu").click();await p.locator('.mc-drawer a[href="/admin/members"]').click();await p.waitForURL(base+"/admin/members");
      assert.equal(await p.locator(".mc-drawer").isVisible(),false);
      await p.goBack();await rows.first().waitFor();await p.goForward();await p.reload();assert.equal(await p.locator(".mc-top").count(),1);}
  }
  for(const path of ["/admin/teams","/admin/members","/admin/members/access","/admin/members/registration","/admin/gallery","/admin/sponsors","/admin/analytics","/admin/system/competition-test","/admin/finance",...leagues.slice(0,2).map(l=>"/admin/competitions/"+l.id)]){
    await visit(path,"th");assert.equal(await p.locator(".mc-side:visible").count(),1,path);
    assert.equal(await p.locator("footer").count(),0,path);
    if(path==="/admin/gallery"){await actualThai(ctx,p,".mc-heading h1");await capture("desktop-gallery");}
    if(path==="/admin/members/registration") await actualThai(ctx,p,"main th");
  }
  await width(320);
  for(const path of ["/admin","/admin/teams","/admin/members","/admin/members/access","/admin/members/registration","/admin/gallery","/admin/sponsors","/admin/analytics","/admin/finance", "/admin/competitions/"+leagues[1].id]) {
    await visit(path,"th");await fits(".mc-menu,.mc-tools > a,.mc-tools form button");
  }
  await visit("/admin/matches","th","/admin/competitions");
  await p.locator(".mc-tools form button").click();await p.waitForURL(base+"/admin/login");
  await visit("/admin/finance","th","/admin/login");
  for(const path of ["/lineup-builder","/club-finance"]) await visit(path,"th","/member");
  await visit("/","en");assert(await p.locator("footer").count()>0);
  console.log("PASS shell, auth redirects, locales, rail/drawer/history, all Admin entries, filtered register, confirmations, add/edit/pending, real Thai glyphs, 4 viewport widths.");
}
