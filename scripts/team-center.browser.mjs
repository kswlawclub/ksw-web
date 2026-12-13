import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";

const cup="00000000-0000-4000-8000-000000000001";
const names=["Arden Athletic","Birch City","Cobalt Sporting Club","Delta United","Eastbank FC","Fern Valley","Gold Coast","Harbour Eleven"];
const teams=Array.from({length:108},(_,i)=>({id:randomUUID(),name:i===2?"Cobalt Sporting Club Academy Development Squad":i<8?names[i]:"Training District "+String(i+1).padStart(3,"0")+" · "+names[i%8],
  short_name:i===2?"CSC ACADEMY":"FC-"+String(i+1).padStart(3,"0"),logo_url:i%5===0?"/team-logos/ksw-lc.png":null,
  is_active:i%7!==6,is_ksw:i%5===0,created_at:new Date(Date.UTC(2026,0,i+1)).toISOString(),classification:[null,"test","real"][i%3]}));
const rel=[{id:randomUUID(),team_id:teams[0].id,competition_id:cup,is_active:true,display_order:3},
  {id:randomUUID(),team_id:teams[1].id,competition_id:cup,is_active:false,display_order:7}];
let reads=0, uploads=0, saves=0, failNext=false;
function matched(row,q){
  return [...q].every(([k,v])=>!["id","team_id","competition_id","is_active","home_team_id","away_team_id","league_id"].includes(k)
    || (v.startsWith("eq.")?String(row[k])===v.slice(3):v.startsWith("in.")?v.slice(4,-1).split(",").includes(row[k]):false));
}
async function json(req){let body="";for await(const chunk of req)body+=chunk;return JSON.parse(body);}
export async function fixture(req,res,u,table,leagues){
  const q=u.searchParams,send=(v,code=200)=>{res.statusCode=code;res.end(JSON.stringify(v));return true;};
  if(u.pathname.startsWith("/storage/v1/object/team-logos/")&&req.method==="POST"){for await(const bytes of req)assert(bytes.length);uploads++;return send({Key:"fixture"});}
  if(table==="admin_save_classified_team"){
    saves++;const data=await json(req);if(failNext){failNext=false;return send({message:"fixture rejected",code:"P0001"},400);}
    const row=Object.fromEntries(Object.entries(data).map(([k,v])=>[k.slice(2),v]));
    if(row.create){assert(!teams.some(t=>t.id===row.id));teams.push({...row,created_at:"2026-12-01T00:00:00Z"});}
    else Object.assign(teams.find(t=>t.id===row.id),row);
    return send(row.id);
  }
  if(!["teams","matches","competition_teams","leagues"].includes(table))return false;
  const source=table==="teams"?teams:table==="leagues"?leagues:table==="competition_teams"?rel:[{id:1,league_id:cup,home_team_id:teams[0].id}];
  const rows=source.filter(t=>matched(t,q));
  if(req.method==="HEAD"){res.setHeader("content-range","0-0/"+rows.length);return send(null);}
  if(req.method==="GET"){
    const cols=q.get("select")||"", embed=cols.includes("team_admin_classifications");
    if(embed)reads++;
    const out=rows.map(t=>Object.fromEntries(cols.split(",").map(k=>k.trim()).filter(k=>k in t||k.startsWith("team_admin_classifications(")).map(k=>
      k.startsWith("team_admin_classifications(")?["team_admin_classifications",t.classification?{classification:t.classification}:null]:[k,t[k]])));
    return send(req.headers.accept?.includes("vnd.pgrst.object")?out[0]??null:out);
  }
  if(req.method==="PATCH"){
    const data=await json(req);assert(rows.length>0);
    if(table==="teams")assert(!Object.hasOwn(data,"classification"));
    for(const row of rows)Object.assign(row,data);return send(rows);
  }
  if(req.method==="POST"&&table==="competition_teams"){
    const data=await json(req);for(const row of data)rel.push({...row,id:randomUUID()});return send(data,201);
  }
  assert.fail("No deletion or unexpected write allowed in Team Center fixture");
}

export async function verify({p,ctx,base,password,visit,choose,capture,leagues}){
  const path="/admin/teams",D=p.getByRole("dialog"),list=p.locator(".tc-list"),row=n=>list.locator("li").filter({has:p.getByText(n,{exact:true})});
  const count=p.locator(".tc-count"),classFilter=p.locator(".tc-kind select"),search=p.locator(".tc-search input");
  const until=async(fn)=>{for(let i=0;i<60;i++){if(await fn())return;await delay(40);}assert.fail("Fixture state did not settle");};
  await visit(path,"th","/admin/login");await p.locator("input[type=password]").fill(password);await p.locator("main form button").click();
  await p.waitForURL(base+"/admin");await visit(path,"th");await row(teams[0].name).waitFor();
  const cdp=await ctx.newCDPSession(p);
  for(const lang of ["th","en"]){
    if(lang==="en")await choose("en");
    for(const [w,h] of [[320,540],[390,844],[1280,510],[1440,900]]){
      await p.setViewportSize({width:w,height:h});await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:w<600});
      await p.evaluate(()=>scrollTo(0,0));
      if(w===390||w===1440)await capture("register-"+lang+"-"+w);
      assert.equal(await list.locator("li").count(),20);assert(!(await list.innerText()).includes("Birch City\nFC-002"));
      const trigger=row(teams[0].name).locator(".tc-eye");await trigger.scrollIntoViewIfNeeded();const origin=await p.evaluate(()=>scrollY);await trigger.click();
      await D.locator(".tc-facts").waitFor();assert(await D.locator("img").evaluate(e=>e.complete&&e.naturalWidth>0&&getComputedStyle(e).objectFit==="contain"));
      if(w===390||w===1440)await capture("profile-"+lang+"-"+w);
      const initialReads=reads;
      await D.locator("footer button.mc-primary").click();const form=D.locator("form");assert.equal(await form.locator("[name=classification]").inputValue(),"");
      if(w===390||w===1440)await capture("editor-"+lang+"-"+w);
      // Exercise actual wheel/touch scrolling with a short visual viewport, not just a CSS check.
      if(w===320||w===1280){
        await p.setViewportSize({width:w,height:350});
        await p.waitForFunction(()=>parseFloat(document.querySelector(".tc-dialog").style.getPropertyValue("--tc-height"))<=351);
        const b=await D.locator(".tc-body").boundingBox();
        const range=await D.locator(".tc-body").evaluate(el=>el.scrollHeight-el.clientHeight);
        assert(range>0,JSON.stringify(await D.evaluate(d=>[d,...d.querySelectorAll(".tc-panel,.tc-body,form,fieldset,header,footer")].map(e=>[e.className,e.clientHeight,e.scrollHeight,getComputedStyle(e).maxHeight,getComputedStyle(e).getPropertyValue("--tc-height"),getComputedStyle(e).display]))));
        if(w<600){const x=b.x+30,y=b.y+b.height*.85;
          for(let i=0;i<5;i++){await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
            for(let j=1;j<=5;j++){await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y-b.height*.68*j/5}]});await delay(16);}
            await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await delay(45);}
        }else{await p.mouse.move(b.x+20,b.y+b.height/2);await p.mouse.wheel(0,800);}
        await until(async()=>await D.locator(".tc-body").evaluate(e=>e.scrollTop)>=range-1);
        assert.equal(await p.evaluate(()=>scrollY),origin);
        const f=await D.locator("footer").boundingBox();assert(f.y+f.height<=351);
        await p.setViewportSize({width:w,height:h});
      }
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.equal(reads,initialReads,"opening editor must never submit");await form.waitFor();
      await p.keyboard.press("Escape");await D.locator(".tc-facts").waitFor();await D.locator("footer button.mc-primary:focus").waitFor();
      await p.keyboard.press("Escape");await trigger.and(p.locator(":focus")).waitFor();assert.equal(await p.evaluate(()=>scrollY),origin);
    }
  }
  await cdp.detach();await p.setViewportSize({width:1280,height:900});
  let start=reads;
  assert.equal(await count.innerText(),"72 teams found");assert.deepEqual(await p.locator(".tc-summary dd").allTextContents(),["36","36","36"]);
  await classFilter.selectOption("test");assert.equal(await count.innerText(),"36 teams found");
  await classFilter.selectOption("unknown");assert.equal(await count.innerText(),"36 teams found");
  await classFilter.selectOption("real");assert.equal(await count.innerText(),"36 teams found");
  await classFilter.selectOption("all");await search.fill("FC-002");assert.equal(await list.locator("li").count(),1);
  await p.locator(".tc-filters summary").click();
  await p.locator(".tc-filters select").nth(0).selectOption("ksw");assert.equal(await list.locator("li").count(),0);
  await search.fill("");await p.locator(".tc-filters select").nth(1).selectOption("inactive");
  assert((await list.innerText()).includes("Inactive"));await p.locator(".tc-filters select").nth(2).selectOption("newest");
  await p.locator(".tc-filters summary").click();await p.locator(".tc-reset").click();
  await p.getByRole("button",{name:"Next page"}).click();assert.match(await p.locator(".tc-pager").innerText(),/2 of 4/);
  const open=list.locator(".tc-eye").first();await open.click();await D.locator("footer .mc-primary").click();
  await D.locator("[name=short_name]").fill("SAVED");await D.locator("[type=submit]").click();await D.getByText("SAVED",{exact:true}).waitFor();await p.keyboard.press("Escape");
  assert.match(await p.locator(".tc-pager").innerText(),/2 of 4/);assert.equal(reads,start+1);
  await p.locator(".tc-reset").click();const add=p.locator(".mc-heading button");await add.click();
  await D.locator("[name=name]").fill("Synthetic New");await D.locator("[name=short_name]").fill("NEW");
  await D.locator("[type=submit]").click();assert.equal(await D.locator("[name=classification]").evaluate(e=>e.validity.valueMissing),true);
  p.once("dialog",d=>d.dismiss());await p.keyboard.press("Escape");assert.equal(await D.locator("[name=name]").inputValue(),"Synthetic New");
  await D.locator("[name=classification]").selectOption("test");await D.locator("input[type=file]").setInputFiles("public/team-logos/ksw-lc.png");
  failNext=true;let calls=saves;await D.locator("[type=submit]").click();await D.getByRole("alert").waitFor();assert.equal(await D.locator("[name=name]").inputValue(),"Synthetic New");
  assert.equal(uploads,1);await D.locator("[type=submit]").dblclick();await D.waitFor({state:"detached"});
  assert.equal(saves,calls+2);assert.equal(uploads,1);assert.equal(teams.filter(t=>t.name==="Synthetic New").length,1);
  await search.fill("Synthetic New");assert.equal(await list.locator("li").count(),0);await classFilter.selectOption("test");
  await row("Synthetic New").locator(".tc-eye").click();await D.locator("footer .mc-primary").click();
  await D.locator("[name=classification]").selectOption("real");await D.locator("[type=submit]").click();await D.locator(".tc-facts [data-value=real]").waitFor();await p.keyboard.press("Escape");
  assert.equal(await list.locator("li").count(),0);
  for(const [t,msg] of [[teams[0],"matches"],[teams[1],"competition"]]){
    await classFilter.selectOption("all");await search.fill(t.short_name);await row(t.name).locator(".tc-eye").click();
    await D.locator("summary").click();p.once("dialog",d=>d.accept());await D.getByRole("button",{name:"Delete"}).click();
    await until(async()=> (await D.getByRole("alert").innerText()).includes(msg));await p.keyboard.press("Escape");
  }
  await visit(path+"?competition="+cup,"en",path);await p.getByRole("heading",{name:leagues[1].name}).waitFor();
  const assigned=p.locator("tbody tr").filter({hasText:teams[0].name});await assigned.waitFor();assert.match(await assigned.innerText(),/Order 3/);
  p.once("dialog",d=>d.accept());await assigned.getByRole("button",{name:"Remove from Competition"}).click();await p.getByText(/used by one or more matches/).waitFor();
  const available=p.getByRole("checkbox",{name:new RegExp(teams[1].short_name)});await available.check();
  const next=p.getByRole("checkbox",{name:new RegExp(teams[2].short_name)});await next.check();
  p.once("dialog",d=>d.accept());await p.getByRole("button",{name:"Assign Selected Teams"}).click();
  const reactivated=p.locator("tbody tr").filter({hasText:teams[1].name});await reactivated.waitFor();assert.match(await reactivated.innerText(),/Order 7/);
  p.once("dialog",d=>d.accept());await reactivated.getByRole("button",{name:"Remove from Competition"}).click();await available.waitFor();
  assert.equal(rel.find(t=>t.team_id===teams[1].id).is_active,false);assert(rel.some(t=>t.team_id===teams[2].id&&t.is_active));
  console.log("PASS: 108 teams, classification/search/filter/page and read counts; TH/EN x four widths; touch/wheel, backdrop, focus, logo retry and saved profile; contextual protections and multi-assign/reactivate/remove.");
}
