import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const photo="/team-logos/ksw-lc.png", login="long-login-address-for-the-profile@example.test";
const main={id:randomUUID(),nickname:"Atlas",first_name:"Example Composite",last_name:"Long Family Name",
  membership_type:"ordinary",club_role:"coach",is_active:true,lineup_enabled:false,photo_url:photo,
  birth_year_be:2538,birth_month:2,birth_day:14,shirt_number:18,phone:"000-000-0000",lawyer_license_no:"DEMO-014",
  jersey_name:"A.EXAMPLE",contact_email:"long-contact-address-for-the-profile@example.test",created_at:"2026-01-15T08:00:00Z",updated_at:null};
const sparse={...main,id:randomUUID(),nickname:"Maple",first_name:null,last_name:"Legacy",membership_type:"extraordinary",club_role:"member",
  photo_url:null,birth_month:null,birth_day:null,shirt_number:null,phone:null,lawyer_license_no:null,jersey_name:null,contact_email:null};
const rows=[main,sparse,...Array.from({length:12},(_,i)=>({...sparse,id:randomUUID(),nickname:"Demo "+(i+1),birth_year_be:2548}))];
let brokenDetail=false, hold;
export async function fixture(req,res,u,table) {
  if(!["club_members","club_access_admin_list"].includes(table))return false;
  const q=u.searchParams,id=q.get("id")?.slice(3),single=req.headers.accept?.includes("vnd.pgrst.object");
  const send=v=>{res.end(JSON.stringify(v));return true;};
  if(table==="club_access_admin_list")return send(q.get("member_id")==="eq."+main.id?[{member_id:main.id,email:login,status:"eligible"}]:[]);
  const columns=q.get("select")||"",privateRead=columns.includes("contact_email");
  if(req.method==="GET"){
    if(privateRead){assert(id);assert.equal(columns,"contact_email,jersey_name");if(hold)await hold;if(brokenDetail){res.statusCode=503;return send({message:"Fixture unavailable"});}}
    const data=rows.filter(r=>!id||r.id===id).map(r=>Object.fromEntries(columns.split(",").map(s=>s.trim()).filter(k=>k in r).map(k=>[k,r[k]])));
    res.setHeader("Content-Range","*/"+data.length);return send(single?data[0]:data);
  }
  assert.equal(req.method,"PATCH");assert.equal(id,main.id);
  let raw="";for await(const chunk of req)raw+=chunk;Object.assign(main,JSON.parse(raw));
  if(columns)return send(single?{id}:[{id}]);res.statusCode=204;res.end();return true;
}

export async function verify({p,ctx,base,password,visit,choose,capture}) {
  const path="/admin/members",dialog=p.locator(".mr-profile[open]"),body=dialog.locator(".mr-body");
  const opener=name=>p.locator(".mr-row").filter({has:p.locator(".mr-name strong",{hasText:name})}).locator(".mr-actions button").first();
  const baseline=process.argv.includes("--before");
  const cdp=await ctx.newCDPSession(p);
  await p.clock.setFixedTime(new Date("2026-05-01T06:00:00Z"));
  await visit(path,"th","/admin/login");await p.locator("input[type=password]").fill(password);
  await p.locator("main form button").click();await p.waitForURL(base+"/admin");await visit(path,"th");
  for(const lang of ["th","en"]){
    if(lang==="en")await choose(lang);
    for(const [w,h] of [[320,390],[390,844],[1280,425],[1440,900]]){
      if(baseline&&![390,1440].includes(w))continue;
      await p.setViewportSize({width:w,height:h});
      await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:w<600});
      const trigger=opener("Atlas");await trigger.evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
      const origin=await p.evaluate(()=>scrollY);await trigger.click();
      await dialog.getByText(login,{exact:true}).waitFor();await p.evaluate(()=>document.fonts.ready);
      if([390,1440].includes(w))await capture((baseline?"before":"after")+"-"+lang+"-"+w);
      const box=await dialog.boundingBox(),range=await body.evaluate(e=>e.scrollHeight-e.clientHeight);
      console.log(JSON.stringify({stage:baseline?"before":"after",lang,w,h,width:box.width,height:box.height,scrollRange:range}));
      if(!baseline)await checkCard({p,dialog,body,cdp,w,h,box,range,origin,lang});
      await p.keyboard.press("Escape");await dialog.waitFor({state:"detached"});
      await trigger.and(p.locator(":focus")).waitFor();assert.equal(await p.evaluate(()=>scrollY),origin);
    }
  }
  if(!baseline)await checkReturns({p,dialog,opener,path,visit});
  await cdp.detach();
}

async function checkCard({p,dialog,body,cdp,w,h,box,range,origin,lang}) {
  const th=lang==="th", contents=await body.innerText(), ages=body.locator(".mr-age-pair");
  assert(box.y>=0 && box.y+box.height<=h+1 && box.x+box.width<=w);
  if(w>=640)assert(box.width>=420&&box.width<=440&&w-box.x-box.width<=20);
  if(h>=800)assert(range===0&&box.height<h-24,"expected a content-height profile");
  const fields=dialog.locator(".mr-profile-details > div");
  assert.equal(await fields.count(),8);
  assert.deepEqual(await fields.locator("dd").allTextContents(),[main.nickname,"14/02/2538",main.jersey_name,main.lawyer_license_no,
    main.phone,new Date(main.created_at).toLocaleDateString(lang),main.contact_email,login+(th?"อีเมลและสิทธิ์":"Email and access")]);
  assert.equal(contents.split(main.first_name+" "+main.last_name).length,2);assert.equal(contents.split("ทนายAtlas").length,2);
  assert.equal(await body.locator("[data-tone=coach],[data-tone=ordinary],[data-tone=active],[data-tone=off]").count(),4);
  assert.equal(await body.locator(".mr-profile-shirt dd").textContent(),"#18");
  const img=body.locator(".mr-avatar img");assert.equal(await img.evaluate(i=>i.src),new URL(photo,p.url()).href);
  assert(await img.evaluate(i=>i.complete&&i.naturalWidth>0&&i.clientWidth>=44&&i.clientWidth<=48));
  assert.deepEqual(await ages.locator("dt [aria-hidden]").allTextContents(),th?["อายุเต็ม","2569","2570"]:["Attained","2026","2027"]);
  assert.deepEqual(await ages.locator("dd").allTextContents(),th?["31 ปี 2 ด. 17 วัน","31 ปี","32 ปี"]:["31 yr 2 mo 17 d","31 yr","32 yr"]);
  assert.deepEqual(await ages.locator("div[title]").evaluateAll(es=>es.slice(1).map(e=>e.title.match(/\d{4}/)[0])),th?["2569","2570"]:["2026","2027"]);
  const metrics=await ages.locator(":scope > div").evaluateAll(es=>es.map(e=>{
    const b=e.getBoundingClientRect(),dt=e.querySelector("dt").getBoundingClientRect(),dd=e.querySelector("dd");
    return {top:b.top,left:b.left,right:b.right,stacked:dt.bottom<=dd.getBoundingClientRect().top+.5,color:getComputedStyle(dd).color};
  }));
  assert(metrics.every((m,i)=>m.stacked&&m.top===metrics[0].top&&(!i||m.left>=metrics[i-1].right-.5)));
  assert.deepEqual(metrics.map(m=>m.color),["rgb(57, 115, 157)","rgb(35, 121, 73)","rgb(138, 101, 27)"]);
  assert(await dialog.evaluate(d=>{
    const rect=e=>e.getBoundingClientRect(), cells=[...d.querySelectorAll(".mr-profile-details > div")].map(rect);
    return cells.every((b,i)=>!(i%2)||(Math.abs(b.y-cells[i-1].y)<1&&b.left>cells[i-1].right)) &&
      [...d.querySelectorAll(".mr-profile-details dd,.mr-age-pair dd,.mr-body")].every(e=>e.scrollWidth<=e.clientWidth+1) &&
      [...d.querySelectorAll("button,a")].every(e=>rect(e).height>=43.9&&rect(e).width>=43.9) &&
      document.documentElement.scrollWidth<=innerWidth;
  }));
  const scroll=()=>body.evaluate(e=>e.scrollTop);
  const b=await body.boundingBox(),x=b.x+b.width*.55,y=b.y+b.height*.7;
  if(w>=640){await p.mouse.move(4,Math.round(h/2));await p.mouse.wheel(0,500);await delay(100);}
  if(range>0)for(let i=0;i<12&&await scroll()<range-1;i++){
    if(w<640){await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      for(let j=1;j<=6;j++){await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y-b.height*.45*j/6}]});await delay(18);}
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }else{await p.mouse.move(x,y);await p.mouse.wheel(0,500);}
    await delay(120);
  }
  assert.equal(await p.evaluate(()=>scrollY),origin);assert(Math.abs(await scroll()-range)<=1);
  assert(await dialog.evaluate(d=>{const rect=e=>e.getBoundingClientRect(),f=rect(d.querySelector("footer"));
    return rect(d.querySelector(".mr-profile-status")).bottom<=f.top+1&&f.bottom<=innerHeight+1&&rect(d.querySelector("header")).top>=0;}));
  if(h<500){
    assert(range>0,"short screen must actually exercise scrolling");
    await dialog.locator("[data-action=edit]").click();await p.locator(".mr-dialog [name=nickname]").waitFor();
    await p.keyboard.press("Escape");await dialog.getByText(login,{exact:true}).waitFor();
    assert(await dialog.locator("[data-action=edit]").evaluate(e=>e===document.activeElement));
    assert(Math.abs(await scroll()-range)<=2);assert.equal(await p.locator("dialog[open]").count(),1);
  }
}

async function checkReturns({p,dialog,opener,path,visit}) {
  const view=opener("Atlas"), editor=p.locator("dialog[open] form"),close=()=>p.keyboard.press("Escape");
  await view.click();await dialog.locator("[data-action=rating]").click();
  await p.getByRole("dialog").getByRole("heading",{name:/Football Rating/}).waitFor();await close();await dialog.waitFor();
  assert(await dialog.locator("[data-action=rating]").evaluate(e=>e===document.activeElement));
  await dialog.locator("[data-action=edit]").click();
  await editor.locator("details:has([name=jersey_name]) summary").click();
  await editor.locator("[name=jersey_name]").fill("A.UPDATED");await editor.getByRole("button",{name:"Save",exact:true}).click();
  await dialog.getByText("A.UPDATED",{exact:true}).waitFor();assert.equal(await p.locator("dialog[open]").count(),1);
  await dialog.locator("[data-action=edit]").click();
  const confirmed=p.waitForEvent("dialog").then(d=>d.accept());
  await editor.locator(".mr-remove").click();await confirmed;await editor.locator(".mr-remove").waitFor({state:"detached"});
  await close();await dialog.waitFor();assert.equal(await dialog.locator(".mr-avatar img").count(),0);
  assert(await dialog.locator(".mr-avatar svg").isVisible());await close();
  // Simulate two already-saved states at the source. No uploads or storage requests.
  for(const url of ["/team-logos/ksw-lc.webp","/team-logos/missing-fixture.webp"]){
    main.photo_url=url;await visit(path,"en");await view.click();
    if(url.includes("missing"))await dialog.locator(".mr-avatar svg").waitFor();
    else {const img=dialog.locator(".mr-avatar img");await img.waitFor();assert.equal(await img.evaluate(i=>i.src),new URL(url,p.url()).href);}
    await close();
  }
  await opener("Maple").click();await dialog.getByText("Not linked",{exact:true}).waitFor();
  assert.equal(await dialog.locator(".mr-profile-details dd").nth(2).innerText(),"–");
  assert.equal(await dialog.locator(".mr-compact dd").first().innerText(),"–");assert(await dialog.getByText("Legacy",{exact:true}).isVisible());
  assert.equal(await dialog.getByText("Maple",{exact:true}).count(),1);await close();
  let unblock;hold=new Promise(resolve=>{unblock=resolve;});brokenDetail=true;
  try{await view.click();await dialog.getByText("Loading…",{exact:true}).first().waitFor();}finally{hold=null;unblock();}
  await dialog.getByText("Unavailable",{exact:true}).first().waitFor();
  assert.equal(await dialog.locator("a").getAttribute("href"),"/admin/members/access");
  await close();await dialog.waitFor({state:"detached"});await view.and(p.locator(":focus")).waitFor();
  console.log("PASS focus/scroll returns, Rating, saved details and saved photo replacement/removal, blank/loading/unavailable, missing image.");
}
