import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
export {fixture} from "./member-admin.browser.mjs";

// Snapshot the actual visible controls and scrolling element, not computed CSS alone.
async function metrics(p) {
  return p.locator(".mr-dialog[open]").evaluate(el=>{
    const rect=e=>e.getBoundingClientRect(), body=el.querySelector(".mr-body"), last=body.lastElementChild,
      head=rect(el.querySelector("header")), footer=rect(el.querySelector("footer")), b=rect(body);
    return {root:document.scrollingElement.scrollTop, scroll:body.scrollTop, range:body.scrollHeight-body.clientHeight,
      bottom:rect(last).bottom,footer:footer.top,head:head.bottom,visible:footer.bottom<=innerHeight+1&&head.top>=-1,
      contained:b.top>=head.bottom-1&&b.bottom<=footer.top+1, fits:el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,
      x:b.left+b.width*.75, y:b.top+Math.min(b.height,innerHeight-b.top)*.65, height:b.height};
  });
}
async function gesture(p,cdp,m,touch,x=m.x,y=m.y) {
  if(touch){
    const travel=Math.min(200,m.height*.4);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    for(let i=1;i<=6;i++){
      await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y-i*travel/6}]});await delay(18);
    }
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }else{await p.mouse.move(x,y);await p.mouse.wheel(0,850);}
  await delay(140);
}
export async function verify({p,ctx,base,password,visit,choose,capture}){
  const baseline=process.argv.includes("--baseline"),path="/admin/members", dialog=p.locator(".mr-dialog[open]"), rows=p.locator(".mr-row");
  const cdp=await ctx.newCDPSession(p);
  await visit(path,"th","/admin/login");await p.locator("input[type=password]").fill(password);
  await p.locator("main form button").click();await p.waitForURL(base+"/admin");await visit(path,"th");await rows.first().waitFor();
  for(const lang of ["th","en"])for(const [width,height,zoom] of [[320,568,1],[390,660,1],[1280,530,1],[1440,760,1.5]]){
    if(baseline && ((width<600)!==(lang==="th")))continue;
    const touch=width<600;
    if(lang==="en" && await p.locator("html").getAttribute("lang")!=="en")await choose("en");
    await p.setViewportSize({width,height});await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:touch});
    // Browser zoom reduces the CSS viewport and increases the device scale factor.
    await cdp.send("Emulation.setDeviceMetricsOverride",{width:Math.round(width/zoom),height:Math.round(height/zoom),
      deviceScaleFactor:zoom,mobile:false,screenWidth:width,screenHeight:height});
    if(!baseline && ((lang==="th"&&width===390)||(lang==="en"&&width===1280))){
      await p.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));await capture(width===390?"mobile-register":"desktop-register");
    }
    const trigger=rows.nth(5).locator(baseline?".mr-name":".mr-actions button").first();
    await trigger.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    const original=await p.evaluate(()=>document.scrollingElement.scrollTop);await trigger.click();
    const checkScroll=async kind=>{
      const initial=await metrics(p);
      if(!touch)await gesture(p,cdp,initial,false,4,Math.round(height/2));
      for(let i=0;i<14;i++){
        const m=await metrics(p);if(i&&m.range-m.scroll<2)break;
        await gesture(p,cdp,m,touch);
      }
      const end=await metrics(p);
      console.log(JSON.stringify({kind,width,height,zoom,input:touch?"touch":"wheel",original,background:end.root,contentStart:initial.scroll,contentEnd:end.scroll,range:end.range,lastVisible:end.bottom<=end.footer+1,footerVisible:end.visible}));
      if(!baseline){assert.equal(end.root,original);assert(end.contained&&end.fits&&end.visible);assert(end.bottom<=end.footer+1);
        if(end.range>2)assert(end.scroll>initial.scroll&&end.range-end.scroll<=2);}
    };
    if(!baseline){
      assert.equal(await p.locator("dialog[open]").count(),1);
      assert.equal(await rows.locator('[data-tone=member]').count(),0);
      assert(await rows.locator('[data-tone=ordinary]').count()>0);
      const ages=dialog.locator(".mr-age-pair");
      assert.equal(await ages.locator("dd").count(),3);
      assert.equal(await rows.nth(5).locator(".mr-age-pair dd").count(),3);
      const year=Number(new Intl.DateTimeFormat("en",{timeZone:"Asia/Bangkok",year:"numeric"}).format(new Date()));
      assert((await ages.locator("dt").last().innerText()).includes(String(year+1+(lang==="th"?543:0))));
      if(lang==="th" && width===390)await capture("mobile-profile");
    }
    await checkScroll("profile");const profileTop=(await metrics(p)).scroll;
    if(!baseline && lang==="en"&&width===1280)await capture("desktop-profile");
    await dialog.locator("footer .mc-primary").click();
    for(const summary of await dialog.locator("summary").all())await summary.click();
    await dialog.locator(".mr-body").evaluate(el=>el.scrollTop=0);
    await checkScroll("editor");
    if(!baseline){
      assert.equal(await dialog.locator("summary [data-tone=member]").count(),0);
      assert.equal(await dialog.locator("[name=clubRole] option[value=member]").count(),1);
      if((lang==="th"&&width===390)||(lang==="en"&&width===1280))await capture(width===390?"mobile-editor-bottom":"desktop-editor-bottom");
    }
    await p.keyboard.press("Escape");
    if(!baseline){
      await p.locator(".mr-profile[open]").waitFor();
      assert.equal(await p.locator("dialog[open]").count(),1);
      assert(await dialog.locator('[data-action=edit]').evaluate(el=>el===document.activeElement));
      const returned=await metrics(p);assert(Math.abs(returned.scroll-Math.min(profileTop,returned.range))<=2,JSON.stringify({profileTop,returned}));
      await p.keyboard.press("Escape");
    }
    await dialog.waitFor({state:"detached"});
    if(!baseline){await p.waitForFunction(()=>document.activeElement?.closest(".mr-actions"));
      assert(await trigger.evaluate(el=>el===document.activeElement));assert.equal(await p.evaluate(()=>scrollY),original);}
  }
  if(!baseline){
    await p.setViewportSize({width:1280,height:800});await cdp.send("Emulation.clearDeviceMetricsOverride");
    const search=p.getByRole("searchbox");await search.fill("Roster");
    await p.getByRole("button",{name:"Next page",exact:true}).click();
    const pager=p.locator(".mr-pager b"),page=await pager.innerText(), picked=rows.nth(3);
    const originalName=await picked.locator(".mr-name strong").innerText();
    const opener=picked.getByRole("button",{name:"View details",exact:true});
    await opener.click();await dialog.locator("footer .mc-primary").click();
    await dialog.locator("details:has([name=jersey_name]) summary").click();
    const year=dialog.locator("[name=birthYearBe]"), third=dialog.locator(".mr-age-pair dd").last();
    await year.selectOption("");assert.equal(await third.innerText(),"–");
    await year.selectOption("2538");assert.match(await third.innerText(),/\d+ yr/);
    await dialog.locator("[name=jersey_name]").fill("x.".repeat(19)+"ab");
    await dialog.locator("[name=firstName]").fill("Changed Fixture");
    await dialog.getByRole("button",{name:"Save",exact:true}).click();
    await p.locator(".mr-profile[open]").waitFor();assert.equal(await p.locator("dialog[open]").count(),1);
    await dialog.getByText("X.".repeat(19)+"AB",{exact:true}).waitFor();
    await dialog.locator(".mr-profile-identity p").filter({hasText:"Changed Fixture"}).waitFor();
    assert((await dialog.innerText()).includes(originalName));
    await dialog.getByRole("button",{name:"Football Rating",exact:true}).click();
    await p.getByRole("dialog").getByRole("heading",{name:/Football Rating/i}).waitFor();
    assert.equal(await p.locator("dialog[open]").count(),1);
    await p.keyboard.press("Escape");await p.locator(".mr-profile[open]").waitFor();
    await p.keyboard.press("Escape");await dialog.waitFor({state:"detached"});
    assert.equal(await search.inputValue(),"Roster");assert.equal(await pager.innerText(),page);
    // The candidate still permits direct Add and its own cancellation without an intermediate profile.
    const filters=p.locator(".mr-filters");await filters.locator("summary").click();
    const role=filters.locator("select").nth(1);
    for(const value of ["member","staff","coach","assistant_coach"]){
      await role.selectOption(value);await rows.first().waitFor();
      assert.equal(await rows.locator('[data-tone=member]').count(),0);
      if(value==="member")assert.equal(await rows.first().locator(".mr-class .mr-chip").count(),1);
      else assert.equal(await rows.locator('[data-tone="'+value+'"]').count(),await rows.count());
    }
    await filters.locator("summary").click();
    await p.setViewportSize({width:390,height:660});await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:true});
    await p.locator(".mc-heading .mc-primary").click();await dialog.locator("[name=nickname]").fill("Scroll draft");
    for(const summary of await dialog.locator("summary").all())await summary.click();
    await dialog.locator("[name=contact_email]").focus();
    // Reduced usable viewport, as when a software keyboard occupies part of the screen.
    await p.setViewportSize({width:390,height:370});await dialog.locator(".mr-body").evaluate(el=>el.scrollTop=0);
    const atStart=await metrics(p);
    for(let n=0;n<15;n++){const m=await metrics(p);if(m.range-m.scroll<2)break;await gesture(p,cdp,m,true);}
    const atEnd=await metrics(p);assert.equal(atEnd.root,atStart.root);assert(atEnd.scroll>0 && atEnd.range-atEnd.scroll<=2);
    assert(atEnd.visible && atEnd.contained && atEnd.bottom<=atEnd.footer+1);
    assert.equal(await dialog.locator("[name=nickname]").inputValue(),"Scroll draft");
    await p.setViewportSize({width:390,height:660});
    const decline=p.waitForEvent("dialog").then(d=>d.dismiss());await p.keyboard.press("Escape");await decline;
    assert.equal(await dialog.locator("[name=nickname]").inputValue(),"Scroll draft");
    const discard=p.waitForEvent("dialog").then(d=>d.accept());
    await p.keyboard.press("Escape");await discard;await dialog.waitFor({state:"detached"});
    assert.notEqual(await p.evaluate(()=>getComputedStyle(document.documentElement).overflowY),"hidden");
    console.log("PASS view/edit/cancel/save and Rating transitions, private detail refresh, filter/page preservation and direct Add");
  }
  await cdp.detach();
}
