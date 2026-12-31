// Loopback-only, synthetic names and contact details. Nothing here uses a hosted identity.
import assert from "node:assert/strict";
import {randomBytes,randomUUID,createHash} from "node:crypto";
const token=randomBytes(32).toString("hex"),digest=createHash("sha256").update(token).digest("hex");
const contact="contact-only@example.test", login="access-only@example.test", jersey="A.SAMPLE";
const rows=["Atlas","Maple","Cedar","River"].map((nickname,i)=>({
  id:randomUUID(),nickname,first_name:"Sample",last_name:"Roster",is_active:i!==3,lineup_enabled:i<2,
  membership_type:i%2?"extraordinary":"ordinary",club_role:["member","coach","staff","assistant_coach"][i],
  birth_year_be:2538,birth_month:9,birth_day:26,shirt_number:10+i,phone:null,lawyer_license_no:null,
  contact_email:i?null:contact,jersey_name:i?null:jersey,photo_url:null,created_at:"2026-01-01",updated_at:null
}));
const first=rows[0],writes=[];
let registryReads=0;
export async function fixture(req,res,url,table){
  const send=v=>{res.end(JSON.stringify(v));return true;};
  if(["club_access_current","club_access_tactical"].includes(table)){
    let body="";for await(const part of req)body+=part;
    const valid=JSON.parse(body).p_digest===digest;
    return send(table==="club_access_current"?(valid?{finance_read:false}:null):valid);
  }
  const q=url.searchParams, columns=q.get("select")||"", id=q.get("id")?.slice(3);
  if(table==="club_access_admin_list"){
    registryReads++;
    assert.equal(columns,"member_id,email,status");assert.equal(q.get("limit"),"2");
    return send(q.get("member_id")==="eq."+first.id?[{member_id:first.id,email:login,status:"eligible"}]:[]);
  }
  if(table!=="club_members")return false;
  if(req.method==="GET"){
    const batch=q.get("id")?.startsWith("in.(")?q.get("id").slice(4,-1).split(","):null;
    if(batch){
      assert.equal(columns,"id,updated_at,jersey_name,contact_email");
      assert.deepEqual(new Set(batch),new Set(rows.filter(r=>r.is_active).map(r=>r.id)));
    }else if(/contact_email|jersey_name/.test(columns)){assert(id);assert.equal(columns,"contact_email,jersey_name");}
    assert(!columns.includes("*") && columns.length);
    const selected=columns.split(",rating:")[0].split(",").map(c=>c.trim());
    const result=rows.filter(r=>(batch?batch.includes(r.id):!id||r.id===id)&&(!q.has("is_active")||r.is_active)&&(!q.has("lineup_enabled")||r.lineup_enabled))
      .map(r=>Object.fromEntries(selected.filter(c=>c in r).map(c=>[c,r[c]])));
    res.setHeader("Content-Range", "*/"+result.length);
    return send(req.headers.accept?.includes("vnd.pgrst.object")?result[0]:result);
  }
  assert.equal(req.method,"PATCH");assert.equal(id,first.id);
  let raw="";for await(const part of req)raw+=part;
  const fields=JSON.parse(raw);writes.push(fields);Object.assign(first,fields);
  return send(req.headers.accept?.includes("vnd.pgrst.object")?{id}:[{id}]);
}

function noCanaries(data){
  for(const value of [contact,login,jersey])assert(!data.includes(value),"private data outside detail");
}
export async function verify({p,ctx,base,password,visit,choose,capture}){
  for(const authenticated of [false,true]){
    const cookie=authenticated?{"cookie":"ksw-member-session="+token}:{};
    const api=await fetch(base+"/api/admin/session",{headers:cookie});assert.equal(api.status,200);
    const json=await api.text();noCanaries(json);assert.equal(JSON.parse(json).member,authenticated);
    for(const path of ["/team","/lineup-builder","/admin/members","/admin/members/registration"])
      for(const rsc of [false,true]){
        const response=await fetch(base+path,{headers:{...cookie,...(rsc?{RSC:"1"}:{})},redirect:"manual"});
        const accessible=path==="/team"||(path==="/lineup-builder"&&authenticated);
        assert.equal(response.status,accessible?200:307,path);const content=await response.text();noCanaries(content);
        if(accessible){assert.match(content,/Atlas/);if(rsc)assert.match(response.headers.get("content-type"),/text\/x-component/);}
      }
  }
  const path="/admin/members",row=p.locator(".mr-row").filter({has:p.getByRole("button",{name:/Atlas/})});
  const dialog=p.getByRole("dialog"), label=n=>dialog.locator('[name="'+n+'"]');
  await visit(path,"th","/admin/login");await p.locator("input[type=password]").fill(password);await p.locator("main form button").click();
  await p.waitForURL(base+"/admin");await visit(path,"th");await row.waitFor();
  const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
    [...document.querySelectorAll(".mr-row,.mr-dialog[open],.mr-chip")].filter(el=>el.getClientRects().length).every(el=>{
      const box=el.getBoundingClientRect();return box.left>=-1&&box.right<=innerWidth+1;
    })));
  for(const lang of ["th","en"]){
    if(lang==="en")await choose("en");
    for(const width of [320,390,1280,1440]){
      await p.setViewportSize({width,height:width<600?844:900});await fit();
      const snap=async kind=>{if([390,1440].includes(width))await capture(lang+"-"+width+"-"+kind);};
      const yearTerm=row.locator(".mr-compact dt .sr-only").nth(1);
      assert.match(await yearTerm.textContent(),lang==="th"?/^อายุตามปีเกิด ปี \d{4}$/:/^Age in \d{4} \(birth year\)$/);
      await snap("list");await row.locator(".mr-name").click();await dialog.getByText(contact,{exact:true}).waitFor();
      await dialog.getByText(login,{exact:true}).waitFor();await dialog.getByText(jersey,{exact:true}).waitFor();
      await fit();await snap("profile");await dialog.locator("footer .mc-primary").click();
      await dialog.locator('details:has([name=jersey_name]) > summary').click();
      await label("jersey_name").waitFor();await p.waitForFunction(()=>!document.querySelector("[name=jersey_name]").disabled);
      assert.equal(await label("jersey_name").inputValue(),jersey);
      await label("jersey_name").scrollIntoViewIfNeeded();await fit();await snap("editor");
      await p.keyboard.press("Escape");await p.locator(".mr-profile[open]").waitFor();await p.keyboard.press("Escape");await dialog.waitFor({state:"detached"});
    }
  }
  // Computed chip contrast, including hidden/inactive and assistant coach on the second tab.
  for(const tab of await p.getByRole("tab").all()){
    await tab.click();await p.locator(".mr-row").first().waitFor();
    assert(await p.locator(".mr-chip").evaluateAll(nodes=>nodes.every(el=>{
      const lum=css=>css.match(/\d+/g).slice(0,3).map(Number).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
        .reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);
      const s=getComputedStyle(el);return (lum(s.backgroundColor)+.05)/(lum(s.color)+.05)>=4.5;
    })));
  }
  await p.getByRole("tab").first().click();await row.getByRole("button",{name:"View details",exact:true}).click();await dialog.locator("footer .mc-primary").click();
  const group=key=>dialog.locator(`details:has([name=${key}]) > summary`);
  await group("jersey_name").click();
  const birthday=dialog.locator(".mr-age-pair dd").first(), initialAge=await birthday.innerText();
  await label("birthDay").selectOption("");assert.equal(await birthday.innerText(),"–");
  await label("birthDay").selectOption("26");assert.equal(await birthday.innerText(),initialAge);
  const shirt=label("jersey_name");await shirt.fill("");
  await shirt.pressSequentially("r.preecha");assert.equal(await shirt.inputValue(),"R.PREECHA");
  await ctx.grantPermissions(["clipboard-read","clipboard-write"],{origin:base});
  await p.evaluate(()=>navigator.clipboard.writeText("  Akadet ไทย  A-b.  "));
  await shirt.evaluate(el=>{el.focus();el.select();});await p.keyboard.press(process.platform==="darwin"?"Meta+v":"Control+v");
  await p.waitForFunction(()=>document.querySelector("[name=jersey_name]").value==="  AKADET ไทย  A-B.  ");
  await group("contact_email").click();await label("contact_email").fill("new-contact@example.test");
  await dialog.getByRole("button",{name:"Save",exact:true}).click();await p.locator(".mr-profile[open]").waitFor();
  assert.equal(writes.at(-1).jersey_name,"AKADET ไทย  A-B.");assert.equal(writes.at(-1).contact_email,"new-contact@example.test");
  await p.reload();await row.locator(".mr-name").click();await dialog.getByText("AKADET ไทย  A-B.",{exact:true}).waitFor();
  await dialog.getByText("new-contact@example.test",{exact:true}).waitFor();await dialog.getByText(login,{exact:true}).waitFor();
  await dialog.locator("footer .mc-primary").click();await group("jersey_name").click();await shirt.fill("");
  await group("contact_email").click();await label("contact_email").fill("");await dialog.getByRole("button",{name:"Save",exact:true}).click();
  await p.locator(".mr-profile[open]").waitFor();await p.keyboard.press("Escape");await dialog.waitFor({state:"detached"});assert.equal(first.jersey_name,null);assert.equal(first.contact_email,null);
  first.contact_email=contact;first.jersey_name=jersey;
  await visit(path+"/registration","en",path);await row.waitFor();
  const before=registryReads;
  for(const all of [false,true]){
    await p.locator(".mr-export-open").click();
    if(all)await p.getByRole("button",{name:"Select all (includes contact email)",exact:true}).click();
    const download=p.waitForEvent("download");await p.getByRole("button",{name:"CSV for Excel",exact:true}).click();
    const stream=await (await download).createReadStream();let csv="";for await(const chunk of stream)csv+=chunk;
    assert.match(csv,/Atlas/);
    if(all)assert(csv.includes(contact)&&csv.includes(jersey)&&!csv.includes(login));
    else noCanaries(csv);
    assert.equal(registryReads,before);
  }
  console.log("PASS private HTML/RSC/API and all-column CSV; TH/EN x four widths; chip contrast; real keyboard/paste/save/reload/clear");
}
