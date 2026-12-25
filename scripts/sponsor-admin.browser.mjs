// Synthetic loopback-only PostgREST/storage fixture, mounted by localization.browser.mjs.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { actualThai } from "./admin-center.browser.mjs";

const marks = new Map();
function svg(letters, color) {
  const path = "/example-logos/"+letters.toLowerCase()+".svg";
  marks.set(path, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 48"><path fill="'+color+'" d="M5 8h48l12 16-12 16H5z"/><text x="32" y="29" fill="white" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="bold">'+letters+'</text></svg>');
  return path;
}
const row = (name,tier,order,active,logo,website=null)=>({id:randomUUID(),created_at:"2026-01-01T00:00:00Z",name,tier,
  sort_order:order,is_active:active,logo_url:logo,website_url:website});
const legacy=row("Meridian Studio","partner",null,false,svg("MS","#365668"),"https://meridian.example/design");
const seed=[
  row("Northline Collective","main",1,true,svg("NC","#2e5864"),"https://northline.example"),
  legacy,
  row("Atelier Twelve","main",1,true,svg("A12","#574771"),"https://atelier.example"),
  row("ลานกีฬา สตูดิโอ","matchday",2,true,svg("LS","#735e42"),"https://sport.example/club"),
  row("Fieldwork Press","community",null,true,null),
  row("Riverfront Community Sports and Cultural Partnership","supporter",3,false,svg("RC","#416951"),"https://riverfront.example/partners/community-sports-program")
];
let data=[...seed],readFail=false,writeFail=false,uploadFail=false,reads=0;
const writes=[],uploads=[];
export async function handleFixture({req,res,u,table}) {
  const origin=req.headers.origin;
  if(origin && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) {
    res.setHeader("Access-Control-Allow-Origin",origin);
    res.setHeader("Access-Control-Allow-Headers","apikey,authorization,content-type,x-client-info,accept-profile,prefer");
  }
  if(req.method==="OPTIONS") {res.end();return true;}
  if(u.pathname.startsWith("/storage/v1/object/sponsor-logos/") && req.method==="POST") {
    const chunks=[];
    for await (const chunk of req) chunks.push(chunk);
    uploads.push({path:u.pathname, type:req.headers["content-type"], body:Buffer.concat(chunks)});
    res.statusCode=uploadFail?400:200;
    res.end(JSON.stringify(uploadFail?{message:"synthetic upload failure"}:{Key:u.pathname}));return true;
  }
  if(u.pathname.startsWith("/storage/v1/object/public/sponsor-logos/")) {
    res.setHeader("Content-Type","image/svg+xml");res.end('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"/>');return true;
  }
  if(table!=="sponsors") return false;
  if(req.method==="GET" || req.method==="HEAD") {
    reads++;await delay(150);res.statusCode=readFail?400:200;res.end(JSON.stringify(readFail?{message:"synthetic read failure"}:data));return true;
  }
  const id=u.searchParams.get("id")?.slice(3), index=data.findIndex(s=>s.id===id);
  let raw="";for await(const c of req) raw+=c;
  const body=raw?JSON.parse(raw):null;
  writes.push({method:req.method,id,body});
  await delay(250);
  if(writeFail){res.statusCode=400;res.end(JSON.stringify({message:"synthetic write failure"}));return true;}
  if(req.method==="POST")data.push({...row("","main",0,true,null),...body});
  else if(req.method==="PATCH" && index>=0)data[index]={...data[index],...body};
  else if(req.method==="DELETE" && index>=0)data.splice(index,1);
  else throw new Error("Unexpected sponsor fixture write");
  res.statusCode=req.method==="POST"?201:204;res.end();return true;
}

export async function checkSponsors({p,ctx,base,password,visit,choose,capture}) {
  await ctx.route(base+"/example-logos/*.svg", route=>route.fulfill({
    contentType:"image/svg+xml",body:marks.get(new URL(route.request().url()).pathname)
  }));
  const path="/admin/sponsors", rows=p.locator(".sp-row"), editor=p.getByRole("dialog");
  const item=name=>rows.filter({has:p.getByRole("heading",{name,exact:true})});
  const expectDialog=async (trigger,accept)=>{const done=p.waitForEvent("dialog").then(d=>accept?d.accept():d.dismiss());await trigger();await done;};
  const status=p.locator(".sp-feedback"), add=()=>p.locator(".sp-page .mc-primary").first().click();
  await visit(path,"th","/admin/login");
  await p.locator("input[type=password]").fill(password);await p.locator("main form button").click();await p.waitForURL(base+"/admin");
  await visit(path,"th");await rows.first().waitFor();
  if (process.argv.includes("--logo-optimization")) {
    const { checkLogos } = await import("./sponsor-logo.browser.mjs");
    return checkLogos({p,ctx,editor,rows,add,expectDialog,capture,choose,uploads,writes,
      failUpload:enabled=>{uploadFail=enabled;}});
  }
  if (process.argv.includes("--dialog-scroll")) {
    const { checkSponsorScroll } = await import("./dialog-scroll.browser.mjs");
    return checkSponsorScroll({ p, ctx, capture, choose, rows, expectDialog });
  }
  assert.equal(await editor.count(),0);assert.equal(await rows.count(),6);
  assert.deepEqual(await rows.locator("h3").allTextContents(),[seed[2],seed[0],seed[3],legacy,seed[5],seed[4]].map(s=>s.name));
  assert.equal(await item(legacy.name).locator(".sp-tier").textContent(),"Official Partner");
  assert.equal(await item(seed[4].name).locator(".sp-logo img").count(),0);
  const site=item(legacy.name).getByRole("link");assert.equal(await site.getAttribute("href"),legacy.website_url);
  assert.equal(await site.getAttribute("target"),"_blank");assert.equal(await site.getAttribute("rel"),"noopener noreferrer");
  for(const locale of ["th","en"]) {
    if(locale==="en") await choose("en");
    for(const width of [320,390,1280,1440]) {
      await p.setViewportSize({width,height:width<600?844:900});await rows.first().waitFor();
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const check=async selector=>{const ok=await p.locator(selector).evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length).every(n=>{
        const b=n.getBoundingClientRect();return b.x>=-1 && b.right<=innerWidth+1 && b.height>=43.9;}));assert(ok,selector+" "+width);};
      await check(".sp-row button,.sp-site,.sp-page .mc-primary");
      const photo=async suffix=>{if((locale==="th" && [390,1440].includes(width))||(locale==="en" && width===1280))
        await capture((width<600?"mobile":"desktop")+"-"+locale+"-"+suffix);};
      if(locale==="th") await actualThai(ctx,p,".mc-heading h1");
      await p.evaluate(async()=>{
        document.activeElement?.blur();
        window.scrollTo({top:0,behavior:"instant"});
        await Promise.all([...document.querySelectorAll(".sp-logo img")].map(img=>img.decode()));
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      });
      await photo("register");
      await item(legacy.name).locator(".sp-edit").click();await editor.waitFor();
      assert(await editor.getByRole("textbox").first().evaluate(el=>el===document.activeElement));
      await check(".sp-dialog footer button,.sp-dialog header button,.sp-dialog .sp-file");
      assert(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await photo("editor");await p.keyboard.press("Escape");
      await p.waitForFunction(()=>document.activeElement?.classList.contains("sp-edit"));
    }
  }
  const toggle=item(legacy.name).getByRole("switch");await toggle.click();await status.waitFor();await p.waitForFunction(()=>document.querySelector('button[role=switch][aria-label*="Meridian"]')?.getAttribute("aria-checked")==="true");
  const {id,created_at,...unchanged}=legacy;assert(created_at);
  assert.deepEqual(writes.at(-1),{method:"PATCH",id,body:{...unchanged,is_active:true}});
  const name=editor.getByLabel("Name",{exact:true}), manual=editor.getByLabel("Logo URL",{exact:true}), picker=editor.locator('input[type=file]');
  const save=()=>editor.locator('[type=submit]').click();
  await add();await name.fill("Unsaved fixture");await expectDialog(()=>p.keyboard.press("Escape"),false);assert.equal(await name.inputValue(),"Unsaved fixture");
  await expectDialog(()=>editor.getByRole("button",{name:"Cancel"}).click(),true);assert.equal(data.length,6);
  await add();await name.fill("Synthetic new");assert.equal(await editor.locator(".sp-preview img").count(),0);
  await manual.fill("/team-logos/ksw-lc.png");assert.equal(await editor.locator(".sp-preview img").getAttribute("src"),"/team-logos/ksw-lc.png");
  await picker.setInputFiles({name:"bad.txt",mimeType:"text/plain",buffer:Buffer.from("no")});assert.match(await editor.getByRole("alert").innerText(),/png/i);
  await picker.setInputFiles({name:"big.png",mimeType:"image/png",buffer:Buffer.alloc(2*1024*1024+1)});
  await editor.getByRole("alert").filter({hasText:/Cannot read/}).waitFor();
  await picker.setInputFiles({name:"identity.svg",mimeType:"image/svg+xml",buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"/>')});
  await editor.locator('.sp-preview img[src^="blob:"]').waitFor();
  uploadFail=true;await save();await editor.getByRole("alert").waitFor();assert.match(await editor.getByRole("alert").innerText(),/upload failed/i);
  assert.equal(await name.inputValue(),"Synthetic new");assert.equal(data.length,6);uploadFail=false;
  const count=writes.length;await save();await editor.locator('[type=submit]:disabled').waitFor();
  await editor.locator("form").evaluate(form=>form.requestSubmit());
  await editor.waitFor({state:"hidden"});await item("Synthetic new").waitFor();assert.equal(writes.length,count+1);
  const created=data.at(-1);assert.match(created.logo_url,/\/storage\/v1\/object\/public\/sponsor-logos\/synthetic-new-\d+\.svg$/);
  assert.deepEqual(writes.at(-1).body,{name:"Synthetic new",tier:"supporter",website_url:null,logo_url:created.logo_url,sort_order:null,is_active:true});
  assert.equal(uploads.length,2);
  await item(created.name).locator(".sp-edit").click();await editor.getByRole("button",{name:"Remove current logo"}).click();
  assert.equal(await editor.locator(".sp-preview img").count(),0);await editor.getByLabel("Display Order").fill("0");await name.fill("Revised fixture");
  writeFail=true;await save();await editor.getByRole("alert").waitFor();assert.equal(await name.inputValue(),"Revised fixture");writeFail=false;
  await save();await item("Revised fixture").waitFor();assert.equal(data.at(-1).logo_url,null);assert.equal(data.at(-1).sort_order,0);
  await item("Revised fixture").locator(".sp-edit").click();const remove=()=>editor.getByRole("button",{name:"Delete",exact:true}).click();
  await expectDialog(remove,false);assert.equal(data.length,7);assert(await editor.isVisible());await expectDialog(remove,true);
  await editor.waitFor({state:"hidden"});await item("Revised fixture").waitFor({state:"detached"});assert.equal(writes.at(-1).method,"DELETE");
  await p.waitForFunction(()=>document.activeElement===document.querySelector(".sp-page .mc-heading button"));
  readFail=true;await visit(path,"en");await p.locator(".sp-empty[role=alert]").waitFor();
  readFail=false;data=[];await p.getByRole("button",{name:"Retry"}).click();await p.getByText("No sponsors found.",{exact:true}).waitFor();assert(reads>1);
  console.log("PASS sponsor register and editor: guest denial, real actions against local fixture, tiers/order/nulls, full toggle payload, upload/validation/failures, drafts, duplicate submits, delete/cancel, TH/EN, four widths.");
}
