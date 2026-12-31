// Isolated synthetic fixture for localization.browser.mjs --member-export.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { bangkokYearBE } from "../src/app/lineup-builder/tactical-age.ts";
import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_MAX_AGE, createAdminSessionValue } from "../src/lib/admin-auth.ts";

const rows = Array.from({length:26},(_,i)=>({
  id:randomUUID(), nickname:"ตัวอย่าง "+String(i+1).padStart(2,"0"),
  first_name:"สมาชิก", last_name:"ทดสอบ "+String(i+1).padStart(2,"0"),
  birth_year_be:2542-i, birth_day:20, birth_month:9,
  shirt_number:i===23?0:26-i, membership_type:i%2?"ordinary":"extraordinary",
  club_role:i%4===1?"staff":"member", is_active:i<23, lineup_enabled:false,
  lawyer_license_no:null, phone:null,created_at:"2026-01-01",updated_at:null,
  photo_url:i===0?"/team-logos/ksw-lc.png":i===1?"/fixture-missing.webp":null,
}));
let failure="", revision=randomUUID(), enabled=true, writes=0, reads=0;
const requests=[];
let registryReads=0;
const projectionRows = u=>u.searchParams.get("id").slice(4,-1).split(",");
function privateRead(u,res){
  const ids=projectionRows(u), fields=u.searchParams.get("select").split(",");
  requests.push({ids,fields});
  const values=ids.toReversed().map(id=>{
    const i=rows.findIndex(m=>m.id===id);
    const detail={id,updated_at:rows[i].updated_at,
      jersey_name:i===0?'MiX "ทดสอบ"':i===1?null:"KIT "+(i+1),
      contact_email:i===1?null:"mock"+(i+1)+"@example.test"};
    return Object.fromEntries(fields.map(field=>[field,detail[field]]));
  });
  if(failure==="version")values[0].updated_at="2026-12-31T12:00:00Z";
  if(failure==="truncated")values.pop();
  if(failure==="preference-race")revision=randomUUID();
  if(failure==="field")delete values[0].jersey_name;
  res.setHeader("Content-Range","*/"+values.length);
  res.end(JSON.stringify(values));
  return true;
}
export async function preferences(req,res){
  assert.equal(req.method,"GET");
  const ids=new URL(req.url,"http://localhost").searchParams.get("member_id");
  const data=ids.includes(rows[0].id)?[{member_id:rows[0].id,enabled,revision}]:[];
  res.setHeader("Content-Range",failure==="lineup"?"*/2":"*/"+data.length);
  res.end(JSON.stringify(data));
}
export async function fixture(req,res,u,table){
  if(table==="club_set_lineup_preference"){
    let data="";
    for await(const chunk of req)data+=chunk;
    const {p_member_id,p_enabled,p_expected_revision}=JSON.parse(data);
    assert.equal(p_expected_revision,revision);
    assert.equal(p_member_id,rows[0].id);
    enabled=p_enabled;
    revision=randomUUID();
    writes++;
    res.end(JSON.stringify({member_id:p_member_id,enabled,revision}));
    return true;
  }
  if(table==="club_member_football_ratings" && failure==="rating"){
    res.statusCode=400;
    res.end(JSON.stringify({message:"Unavailable fixture"}));
    return true;
  }
  if(table==="club_access_admin_list")registryReads++;
  if(table!=="club_members")return false;
  if(u.searchParams.get("id")?.startsWith("in.("))return privateRead(u,res);
  if(u.searchParams.has("id")){
    res.end(JSON.stringify({jersey_name:null,contact_email:null}));
    return true;
  }
  assert.equal(req.method,"GET");
  assert(!/jersey_name|contact_email/.test(u.searchParams.get("select")));
  reads++;
  if(failure==="read"){
    res.statusCode=400;
    res.end(JSON.stringify({message:"Unavailable fixture"}));
    return true;
  }
  res.setHeader("Content-Range","*/"+rows.length);
  res.end(JSON.stringify(rows));
  return true;
}

export async function verify({p,ctx,base,visit,password,capture,choose}){
  const path="/admin/members", legacy=path+"/registration", login="/admin/login";
  const open=p.locator(".mr-export-open"), dialog=p.locator(".mr-export");
  const download=dialog.locator("footer button"), list=p.locator(".mr-row");
  let files=0;
  p.on("download",()=>files++);
  // Route a synthetic object URL to a local, non-person test image.
  rows[0].photo_url="http://127.0.0.1:49517/storage/v1/object/public/member-photos/demo.png";
  await p.route(rows[0].photo_url,r=>r.fulfill({path:"public/team-logos/ksw-lc.png",contentType:"image/png"}));
  await p.route("**/fixture-missing.webp",r=>r.fulfill({status:404,body:""}));
  await visit(legacy,"th",login);
  await p.locator("input[type=password]").fill(password);
  await p.locator("main form button").click();
  await p.waitForURL(base+"/admin");
  const adminCookie=async()=>(await ctx.cookies()).find(c=>c.name===ADMIN_SESSION_COOKIE && c.domain===new URL(base).hostname);
  const signedIn=await adminCookie();
  assert(signedIn);
  await visit(legacy,"th",path);
  await list.first().waitFor();
  assert.equal(await p.locator("main h1").count(),1);
  assert.equal(await p.locator('a[href="'+legacy+'"]').count(),0);
  await p.locator(".mr-links a").click();
  await p.waitForURL(base+path+"/access");
  await p.goBack();
  await list.first().waitFor();
  await p.goForward();
  await p.waitForURL(base+path+"/access");
  await visit(path,"th");
  await list.first().waitFor();
  assert.equal(await list.count(),20);
  for(const i of [0,1,2]){
    const avatar=list.nth(i).locator(".mr-avatar");
    const check=async node=>{
      if(!i){
        const img=node.locator("img");
        await img.evaluate(el=>el.decode());
        assert.equal(await img.evaluate(el=>el.src),new URL(rows[0].photo_url,base).href);
        assert(await img.evaluate(el=>el.naturalWidth>0&&getComputedStyle(el).objectFit==="cover"&&el.clientWidth===el.clientHeight));
      } else await node.locator("svg").waitFor();
    };
    await check(avatar);
    await list.nth(i).locator(".mr-name").click();
    await check(p.locator(".mr-profile .mr-avatar"));
    await p.keyboard.press("Escape");
  }
  const buttons=dialog.locator(".mr-presets button"), bulk=dialog.locator(".mr-bulk button");
  const year=dialog.locator(".mr-reference select"), notice=dialog.locator(".mr-contact-note");
  const current=bangkokYearBE();
  const fit=async()=>assert(await dialog.evaluate(d=>{
    const box=d.getBoundingClientRect(),body=d.querySelector(".mr-body"),foot=d.querySelector("footer");
    return box.top>=-1 && box.bottom<=innerHeight+1 && d.scrollWidth<=d.clientWidth+1 &&
      body.scrollWidth<=body.clientWidth+1 && body.clientHeight>36 && foot.getBoundingClientRect().bottom<=innerHeight+1;
  }));
  for(const width of [1440,390,320]){
    await p.setViewportSize({width,height:width===320?460:860});
    await p.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
    await p.mouse.move(1,1);
    await capture("register-"+width);
    await open.click();
    await dialog.waitFor();
    assert.equal(await dialog.locator("input:checked[type=checkbox]").count(),8);
    assert.deepEqual(await dialog.locator(".mr-scope strong").allTextContents(),["23","26"]);
    await fit();
    assert.equal(await dialog.locator("input[type=checkbox]").count(),23);
    assert.deepEqual(await buttons.allTextContents(),["ทะเบียนมาตรฐาน","สั่งชุดกีฬา","สมัครแข่งขัน","จัดทีม"]);
    assert.equal(await year.count(),0);
    assert.equal(await notice.count(),0);
    await capture("export-"+width);
    let reachedLast=false;
    for(let i=0;i<35;i++){
      await p.keyboard.press("Tab");
      if(await dialog.locator('input[value="createdAt"]').evaluate(e=>e===document.activeElement)){
        reachedLast=true;
        if(width===320)assert(await dialog.locator(".mr-body").evaluate(e=>e.scrollHeight>e.clientHeight&&e.scrollTop>0));
      }
      assert(await dialog.evaluate(d=>d.contains(document.activeElement)||document.activeElement===document.body));
    }
    assert(reachedLast);
    await buttons.nth(3).click();
    assert.equal(await year.inputValue(),String(current));
    assert.equal(await year.locator("option").count(),11);
    await year.selectOption(String(current+1));
    assert((await dialog.locator("footer").innerText()).includes(String(current+1)));
    await fit();
    await dialog.locator(".mr-body").evaluate(el=>el.scrollTop=0);
    await p.mouse.move(1,1);
    await capture("team-"+width);
    await bulk.first().click();
    await notice.waitFor();
    await fit();
    await dialog.locator(".mr-body").evaluate(el=>el.scrollTop=el.scrollHeight);
    await capture("all-"+width);
    await dialog.locator('input[value="contactEmail"]').uncheck();
    assert.equal(await notice.count(),0);
    await buttons.first().click();
    assert.equal(await year.count(),0);
    await p.keyboard.press("Escape");
    await open.and(p.locator(":focus")).waitFor();
  }
  await p.setViewportSize({width:1280,height:900});
  const file=async count=>{
    const before=reads;
    const [item]=await Promise.all([p.waitForEvent("download"),download.click()]);
    assert.equal(reads,before+1);
    const saved=await adminCookie();
    assert(saved.value===signedIn.value && saved.expires===signedIn.expires,"Export must not renew the session");
    assert.match(item.suggestedFilename(),/ksw-members-registration-\d{4}-\d\d-\d\d\.csv/);
    const stream=await item.createReadStream(),chunks=[];
    for await(const chunk of stream)chunks.push(chunk);
    const raw=Buffer.concat(chunks);
    assert.equal(raw.subarray(0,3).toString("hex"),"efbbbf");
    const lines=raw.toString("utf8").slice(1).split("\r\n");
    assert.equal(lines.length,count+1);
    return lines;
  };
  await p.locator(".mr-pager button").last().click();
  assert.equal(await list.count(),3);
  await open.click();
  const accessBefore=registryReads;
  const preset=await file(23);
  assert.equal(requests.length,0);
  assert.equal(preset[0].split(",").length,8);
  assert(preset[1].includes("ตัวอย่าง 01") && preset.at(-1).includes("ตัวอย่าง 23"));
  for (const [index,count] of [[2,5],[3,4],[1,3]]) {
    await open.click();
    await buttons.nth(index).click();
    assert((await dialog.locator("footer").innerText()).includes(count+"/23"));
    assert.equal(await dialog.locator("input:checked[type=checkbox]").count(),count);
    if(index!==1)await year.selectOption("2570");
    const lines=await file(23);
    assert.equal(lines[0].split(",").length,count);
    if(index===1){
      assert.equal(lines[1],'"26","ตัวอย่าง 01","MiX ""ทดสอบ"""');
      assert.equal(lines[2],'"25","ตัวอย่าง 02","-"');
      assert.deepEqual(requests,[{ids:rows.slice(0,23).map(m=>m.id),fields:["id","updated_at","jersey_name"]}]);
    }else{
      assert.equal(requests.length,0);
      assert(lines[0].includes("2570"));
      assert(lines[1].endsWith('"28"'));
      if(index===3)assert(lines[1].includes('"จัดตัวได้"')&&lines[2].includes('"ไม่จัดตัว"'));
    }
  }
  await p.getByRole("tab").last().click();
  await open.click();
  await bulk.first().click();
  const inactive=await file(3);
  assert.equal(inactive[0].split(",").length,23);
  assert(inactive[1].includes('"ไม่ใช้งาน (จัดตัวไม่ได้)"') && inactive[1].includes("mock24@example.test"));
  assert.deepEqual(requests.at(-1),{ids:rows.slice(23).map(m=>m.id),fields:["id","updated_at","jersey_name","contact_email"]});
  assert(inactive[1].includes('"Inactive"')&&inactive[1].includes('"-","ตัวอย่าง 24"'));
  await open.click();
  await dialog.getByRole("radio").last().check();
  await bulk.last().click();
  assert(await download.isDisabled());
  await dialog.locator('input[value="nickname"]').check();
  const names=await file(26);
  assert.equal(names[0],'"ชื่อเล่น"');
  assert.equal(names[26],'"ตัวอย่าง 26"');
  await p.getByRole("tab").first().click();
  const filters=p.locator(".mr-filters"), select=filters.locator("select");
  await p.getByRole("searchbox").fill("ตัวอย่าง 0");
  await filters.locator("summary").click();
  await select.nth(0).selectOption("ordinary");
  await select.nth(1).selectOption("staff");
  await select.last().selectOption("shirtNo");
  await filters.locator("summary").click();
  await open.click();
  await dialog.getByRole("radio").last().check();
  await buttons.nth(1).click();
  assert(await dialog.getByRole("radio").last().isChecked());
  await buttons.first().click();
  await dialog.locator('input[value="contactEmail"]').check();
  await notice.waitFor();
  const filtered=await file(2);
  assert(filtered[1].includes("ตัวอย่าง 06") && filtered[2].includes("ตัวอย่าง 02"));
  assert(filtered[1].endsWith('"mock6@example.test"') && filtered[2].endsWith('"-"'));
  assert.deepEqual(requests.at(-1),{ids:[rows[5].id,rows[1].id],fields:["id","updated_at","contact_email"]});
  assert.equal(registryReads,accessBefore);
  console.log("PASS 23 keys, four presets, localized reference year, resolved status, contact opt-in, ID-scoped reads");
  await p.locator(".mr-reset").click();
  await filters.locator("summary").click();
  await select.nth(2).selectOption("yes");
  await filters.locator("summary").click();
  await open.click();
  assert((await file(1))[1].includes("ตัวอย่าง 01"));
  await p.locator(".mr-switch").first().click();
  await list.first().waitFor({state:"detached"});
  assert.equal(writes,1);
  await p.locator(".mr-reset").click();
  failure="rating";
  await p.reload();
  await p.locator(".mr-error").waitFor();
  await open.click();
  await file(23);
  console.log("PASS guards, bookmark, history, photos, keyboard, scopes, BOM, #181 resolved filter/save, ratings unavailable");
  const allowed=files;
  for(const mode of ["stale","read","lineup","version","truncated","field","preference-race"]){
    await open.click();
    await buttons.nth(1).click();
    const before=requests.length;
    failure=mode;
    if(mode==="stale")rows[0].first_name="เปลี่ยน";
    await download.click();
    await dialog.waitFor({state:"detached"});
    assert(await open.isDisabled());
    assert.equal(files,allowed);
    assert.equal(requests.length,before+(["stale","read","lineup"].includes(mode)?0:1));
    failure="";
    await p.reload();
    await list.first().waitFor();
  }
  await choose("en");
  await open.click();
  assert.deepEqual(await buttons.allTextContents(),["Standard register","Kit order","Competition entry","Team selection"]);
  await p.setViewportSize({width:320,height:460});
  await bulk.first().click();
  await fit();
  assert((await notice.innerText()).includes("contact email"));
  await year.selectOption("2569");
  await fit();
  const detailsBefore=requests.length;
  const now=Date.now;
  let value;
  try {
    Date.now=()=>now()-(ADMIN_SESSION_MAX_AGE+5)*1000;
    value=await createAdminSessionValue();
  } finally { Date.now=now; }
  await ctx.addCookies([{name:ADMIN_SESSION_COOKIE,value,url:base,secure:true,httpOnly:true}]);
  const before=reads;
  await download.click();
  await dialog.waitFor({state:"detached"});
  await p.goto(base+legacy);
  await p.waitForURL(base+login);
  assert.equal(reads,before);
  assert.equal(requests.length,detailsBefore);
  assert.equal(files,allowed);
  console.log("PASS no stale, failed, unresolved or expired downloads");
}
