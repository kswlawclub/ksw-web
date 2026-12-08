import assert from "node:assert/strict";
import { resolve } from "node:path";

// The shared harness supplies only a disposable DB, local object store and synthetic browser session.
export async function verifyReviewChanges({page,site,origin,input,title,btn,item,status,sql,objects,evidence}){
  assert.equal(origin,"http://127.0.0.1:49529");
  const back=page.getByRole("link",{name:/กลับหน้าผู้ดูแล/});
  const save=btn("บันทึกภาพ"), dialog=page.getByRole("dialog");
  const reachable=locator=>locator.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return r.top>=0 && r.bottom<=innerHeight && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  });
  for(const width of [375,1440]){
    await page.setViewportSize({width,height:width===375?812:900});
    await page.evaluate(()=>window.scrollTo(0,0));
    assert(await reachable(back),"Back link reachable below masthead");
    await back.focus();
    await back.evaluate(el=>el.scrollIntoView({block:"start"}));
    assert(await reachable(back),"Back link reachable at scroll target");
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:resolve(evidence,"library-"+width+".png")});
  }
  await page.setViewportSize({width:375,height:812});
  await btn("เพิ่มภาพ").click();
  assert(await reachable(save),"Save reachable immediately");
  await dialog.getByRole("textbox").fill(title);
  await dialog.locator("[name=file]").setInputFiles(input);
  await dialog.locator("[name=approved]").check();
  const fields=dialog.locator("fieldset").locator("..");
  const atTop=await fields.evaluate(el=>{el.scrollTop=0;return el.scrollHeight>el.clientHeight;});
  assert(atTop && await reachable(save),"Scrollable fields and unobscured Save with preview");
  await page.screenshot({path:resolve(evidence,"upload-375.png")});
  assert(await fields.evaluate(el=>{el.scrollTop=el.scrollHeight;return el.scrollTop>0;}));
  assert(await reachable(dialog.getByText(/การซ่อนจาก Gallery/)),"End of help text can be reached");
  assert(await reachable(save),"Save still reachable with fields scrolled to end");
  await save.click();await status("บันทึกภาพแล้ว");
  const id=sql("select id from gallery_items where media_state='ready'");
  assert.match(id,/^[0-9a-f-]{36}$/);
  await btn("ตำแหน่งร่าง").click();await item().click();
  await btn("บันทึกตำแหน่งร่าง").click();await status("บันทึกตำแหน่งร่างแล้ว");

  // Reproduce the deployed Gallery client's exact seven-field writes (no revision or state).
  const legacy={title:"Old client fixture",category:"other",image_url:"/images/gallery/matchday-01.jpg",
    thumbnail_url:"/images/gallery/team-photo-01.jpg",is_featured:false,is_active:true,sort_order:null};
  const snapshot=()=>sql("select jsonb_agg(to_jsonb(g) order by id) from gallery_items g");
  const before=snapshot();
  for(const [method,suffix] of [["POST",""],["PATCH","?id=eq."+id],["DELETE","?id=eq."+id]]){
    const res=await fetch(origin+"/rest/v1/gallery_items"+suffix,{method,headers:{
      apikey:"fixture-service","Content-Type":"application/json"},body:method==="DELETE"?undefined:JSON.stringify(legacy)});
    assert.equal(res.status,403);assert.equal((await res.json()).code,"42501");
  }
  assert.equal(snapshot(),before,"Legacy requests preserved rows, revisions and object pairs");
  const chosen=()=>sql("select asset_id from media_draft_slots where slot='home.hero'");
  assert.equal(chosen(),id);
  await btn("ภาพในคลัง").click();await item().click();
  await dialog.locator("[name=is_active]").check();await save.click();await status("บันทึกภาพแล้ว");
  const gallery=()=>fetch(site+"/gallery").then(r=>r.text());
  const html=await gallery();assert(html.includes(title)&&html.includes("Legacy fixture"));
  const oldObjects=[...objects.keys()];
  const oldURL=sql("select image_url from gallery_items where media_state='ready'");
  await item().click();await dialog.locator("[name=file]").setInputFiles(input);
  await dialog.locator("[name=is_active]").uncheck();await save.click();await status("บันทึกภาพแล้ว");
  assert.equal(chosen(),id);assert.equal(objects.size,4);
  assert(oldObjects.every(k=>objects.has(k)));assert.notEqual(sql("select image_url from gallery_items where media_state='ready'"),oldURL);
  const hidden=await gallery();assert(!hidden.includes(title)&&hidden.includes("Legacy fixture"));
  console.log("PASS legacy service-role POST/PATCH/DELETE: 403 / 42501, referenced row unchanged; current create/edit/replace and public Gallery; Back 375/1440; Save 375 before/after scrolling");
}
