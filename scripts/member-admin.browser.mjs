// Synthetic register only. Requests are contained by the loopback browser harness.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import { actualThai } from "./admin-center.browser.mjs";

const rows=Array.from({length:127},(_,i)=>({
  id:randomUUID(),nickname:i%11===0?"Atlas":`Demo ${String(i+1).padStart(3,"0")}`,
  first_name:i%9===0?"Example Long Composite Given Name":"Sample",last_name:"Roster "+(i+1),
  membership_type:i%3?"ordinary":"extraordinary",club_role:["member","staff","coach","assistant_coach"][i%4],
  is_active:i<121,lineup_enabled:i%3!==0,birth_year_be:i%7?2545-i%30:null,birth_month:i%7?2:null,birth_day:i%7?14:null,
  shirt_number:i===98?909:i%13?i+1:null,phone:i%4?null:"000-000-0000",lawyer_license_no:i%4?null:"DEMO-ONLY",
  photo_url:i%5?null:"/team-logos/ksw-lc.png",created_at:"2025-01-01T00:00:00Z",updated_at:null
}));
let reads=0, rejectNext=false;
const writes=[], images=[];
export async function fixture(req,res,u,table) {
  if(u.pathname.startsWith("/storage/v1/object/member-photos/") && req.method==="POST"){
    const chunks=[];for await(const part of req)chunks.push(part);
    const info=await sharp(Buffer.concat(chunks)).metadata();
    images.push(info);res.end(JSON.stringify({Key:u.pathname}));return true;
  }
  if(table!=="club_members")return false;
  const id=u.searchParams.get("id")?.slice(3), row=rows.find(m=>m.id===id);
  if(req.method==="GET"){
    if(!id){reads++;res.setHeader("Content-Range","*/"+rows.length);}
    res.end(JSON.stringify(id?(req.headers.accept?.includes("vnd.pgrst.object")?row:[row]):rows));return true;
  }
  let raw="";for await(const part of req)raw+=part;
  const body=JSON.parse(raw);await delay(110);
  if(rejectNext){rejectNext=false;res.statusCode=400;res.end(JSON.stringify({message:"Synthetic rejected save"}));return true;}
  writes.push({method:req.method,body});
  if(req.method==="PATCH" && row)Object.assign(row,body);
  else if(req.method==="POST")rows.push({...rows[0],...body,id:randomUUID()});
  else throw new Error("Unexpected synthetic member mutation");
  if(u.searchParams.has("select"))res.end(JSON.stringify(req.headers.accept?.includes("vnd.pgrst.object")?{id}:[{id}]));
  else {res.statusCode=204;res.end();}return true;
}
export async function verify({p,ctx,base,password,visit,choose,capture}){
  const path="/admin/members", list=p.locator(".mr-row"), dialog=p.getByRole("dialog"), tools=p.locator(".mr-tools");
  const search=tools.getByRole("searchbox"), tabs=p.getByRole("tab"), add=p.locator(".mc-heading .mc-primary");
  const button=(el,name)=>el.getByRole("button",{name,exact:true});
  const expectConfirm=async(fn,accept)=>{const seen=p.waitForEvent("dialog").then(d=>accept?d.accept():d.dismiss());await fn();await seen;};
  const wait=async(substr)=>p.locator(".mr-page > .mr-notice").filter({hasText:substr}).waitFor();
  await visit(path,"th","/admin/login");
  await p.locator("input[type=password]").fill(password);await p.locator("main form button").click();await p.waitForURL(base+"/admin");
  await visit(path,"th");await list.first().waitFor();
  assert.equal(await list.count(),20);assert.equal(await dialog.count(),0);
  assert.match(await tabs.first().innerText(),/121/);assert.match(await tabs.last().innerText(),/6/);
  await p.locator('.mr-links a[href="/admin/members/access"]').waitFor();
  await p.locator(".mr-export-open").waitFor();
  assert.equal(await p.locator('a[href="/admin/members/registration"]').count(),0);
  for(const lang of ["th","en"]){
    if(lang==="en")await choose("en");
    for(const width of [320,390,1280,1440]){
      await p.setViewportSize({width,height:width<600?844:900});
      await p.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
      const geometry=async(selector)=>{
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        assert(await p.locator(selector).evaluateAll(els=>els.filter(el=>el.getClientRects().length).every(el=>{
          const box=el.getBoundingClientRect();return box.left>=-1&&box.right<=innerWidth+1&&box.height>=43.9;
        })),selector+" "+lang+" "+width);
      };
      await geometry(".mr-name,.mr-links a,.mr-tabs button,.mr-actions button,.mr-reset,.mc-heading .mc-primary");
      if(lang==="th"&&width===390)await actualThai(ctx,p,".mc-heading h1");
      const snap=async kind=>{if(lang==="th"&&[390,1440].includes(width))await capture((width===390?"mobile":"desktop")+"-"+kind);};
      await p.evaluate(()=>document.activeElement?.blur());await snap("register");await list.first().locator(".mr-name").click();await dialog.waitFor();
      assert.equal(await dialog.locator("dl").count(),4);
      assert.equal(await dialog.locator("form").count(),0);assert.equal(await dialog.locator(".mr-profile-details dd").count(),8);
      assert.equal(await dialog.locator(".mr-profile-identity h3").innerText(),await list.first().locator(".mr-name strong").innerText());
      assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await geometry(".mr-dialog footer button,.mr-dialog-head button");await snap("profile");
      await dialog.locator("footer .mc-primary").click();assert.equal(await dialog.count(),1);
      await dialog.locator("input[name=nickname]").waitFor();assert(await dialog.locator("input[name=nickname]").evaluate(e=>e===document.activeElement));
      await geometry(".mr-dialog footer button,.mr-dialog-head button,.mr-file");await snap("editor");
      await p.keyboard.press("Escape");await p.locator(".mr-profile[open]").waitFor();await p.keyboard.press("Escape");await dialog.waitFor({state:"detached"});
      await p.waitForFunction(()=>document.activeElement?.classList.contains("mr-name"));
    }
  }
  const baseline=reads;
  await tabs.last().click();assert.equal(await list.count(),6);await tabs.last().press("Home");assert.equal(await list.count(),20);
  await button(p,"Next page").click();assert.match(await p.locator(".mr-pager").innerText(),/21–40/);
  const position=await list.first().innerText();await list.first().locator(".mr-name").click();
  await button(dialog,"Football Rating").click();await dialog.getByRole("heading",{name:/Football Rating/}).waitFor();assert.equal(await dialog.count(),1);
  await p.keyboard.press("Escape");await p.locator(".mr-profile[open]").waitFor();await p.keyboard.press("Escape");assert.equal(await list.first().innerText(),position);
  await search.fill("Sample Roster 99");assert.equal(await list.count(),1);await search.fill("#909");assert.equal(await list.count(),1);
  await search.fill("Atlas");assert((await list.count())>1);await search.fill("ทนายDemo 002");assert.equal(await list.count(),1);
  await button(p,"Reset filters and sort").click();
  await tools.locator("summary").click();const selects=tools.locator("select");
  await selects.nth(0).selectOption("extraordinary");await selects.nth(1).selectOption("coach");await selects.nth(2).selectOption("no");assert((await list.count())>0);
  assert((await list.allInnerTexts()).every(t=>t.includes("Extraordinary")&&t.includes("Coach")));
  for(const val of ["oldest","birthDate","nickname","shirtNo","recent","youngest"])await selects.nth(3).selectOption(val);
  await tools.locator("summary").click();await button(p,"Reset filters and sort").click();assert.equal(reads,baseline);
  // The last page has one row. Deactivating it must land on the last valid page.
  for(let i=0;i<6;i++) await button(p,"Next page").click();
  assert.equal(await list.count(),1);
  await expectConfirm(()=>button(list.first(),"Deactivate").click(),false);assert.equal(writes.length,0);
  await expectConfirm(()=>button(list.first(),"Deactivate").click(),true);
  await p.waitForFunction(()=>document.querySelector(".mr-pager b")?.textContent==="6 / 6");
  assert.equal(await list.count(),20);assert.deepEqual(writes.pop().body,{is_active:false});
  const idInput=dialog.locator("input[name=nickname]"), save=()=>dialog.getByRole("button",{name:"Save",exact:true}).click();
  await add.click();await save();assert(await idInput.evaluate(e=>!e.validity.valid));
  await idInput.fill("Synthetic Draft");await expectConfirm(()=>p.keyboard.press("Escape"),false);assert.equal(await idInput.inputValue(),"Synthetic Draft");
  await expectConfirm(()=>button(dialog,"Cancel").click(),true);assert.equal(writes.length,0);
  await add.click();await idInput.fill("Synthetic New");
  const input=dialog.locator("input[type=file]");
  await input.setInputFiles({name:"bad.txt",mimeType:"text/plain",buffer:Buffer.from("fixture")});await dialog.getByRole("alert").waitFor();
  const png=await sharp({create:{width:40,height:24,channels:3,background:"#37645a"}}).png().toBuffer();
  await input.setInputFiles({name:"synthetic.png",mimeType:"image/png",buffer:png});await dialog.locator('img[src^="blob:"]').waitFor();
  await dialog.locator("summary").nth(1).click();
  await dialog.locator("[name=shirtNumber]").fill("1.5");
  await dialog.locator("summary").nth(1).click();await save();
  const invalidState=await dialog.locator("[name=shirtNumber]").evaluate(el=>({focused:el===document.activeElement,open:el.closest("details").open,valid:el.validity.valid,step:el.validity.stepMismatch}));
  assert.deepEqual(invalidState,{focused:true,open:true,valid:false,step:true});
  await dialog.locator("[name=shirtNumber]").fill("");await dialog.locator("summary").nth(1).click();
  rejectNext=true;await save();await dialog.getByRole("alert").waitFor();assert.equal(await idInput.inputValue(),"Synthetic New");
  assert(await dialog.locator('img[src^="blob:"]').count());await save();await dialog.waitFor({state:"detached"});
  await wait("Member added");assert.equal(writes.length,1);assert.equal(images.length,1);
  assert(images.every(i=>i.format==="webp"&&i.width===900&&i.height===900));
  const fresh=writes[0].body;assert.equal(fresh.membership_type,"ordinary");assert.equal(fresh.club_role,"member");assert.equal(fresh.birth_day,null);assert.equal(fresh.birth_year_be,null);assert.equal(fresh.lineup_enabled,true);
  await search.fill("Synthetic New");await list.first().waitFor();
  await button(list.first(),"View details").click();await dialog.locator("footer .mc-primary").click();await dialog.locator("summary").last().click();
  await dialog.locator("input[type=checkbox]").last().uncheck();await expectConfirm(save,false);assert.equal(writes.length,1);
  await expectConfirm(save,true);await wait("outside");await list.waitFor({state:"detached"});assert.equal(writes.at(-1).body.is_active,false);assert(!Object.hasOwn(writes.at(-1).body,"lineup_enabled"));
  await p.locator(".mr-profile[open]").waitFor();await p.keyboard.press("Escape");
  await tabs.last().click();await list.first().waitFor();await button(list.first(),"Reactivate").click();await list.waitFor({state:"detached"});
  assert.deepEqual(writes.at(-1).body,{is_active:true});
  await tabs.first().click();await search.fill("Sample Roster 6");await button(list.first(),"View details").click();await dialog.locator("footer .mc-primary").click();
  const remove=button(dialog,"Remove Photo");await expectConfirm(()=>remove.click(),false);const count=writes.length;
  await expectConfirm(()=>remove.click(),true);await remove.waitFor({state:"detached"});assert.equal(writes.length,count+1);assert.deepEqual(writes.at(-1).body,{photo_url:null});
  await p.keyboard.press("Escape");await p.locator(".mr-profile[open]").waitFor();await p.keyboard.press("Escape");await dialog.waitFor({state:"detached"});assert.equal(writes.length,count+1);
  console.log("PASS: 127 synthetic rows; both locales at 320/390/1280/1440, profile/editor/rating, search/sort/filter/page, dirty/error/retry, photo and lifecycle.");
}
