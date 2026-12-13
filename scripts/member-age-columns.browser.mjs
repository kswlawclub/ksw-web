import assert from "node:assert/strict";
export { fixture } from "./member-admin.browser.mjs";

function luminance(rgb) {
  const [r,g,b]=rgb.match(/\d+/g).slice(0,3).map(n=>Number(n)/255)
    .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b;
}

export async function verify({p,base,password,visit,choose,capture}) {
  const path="/admin/members", rows=p.locator(".mr-row"), search=p.getByRole("searchbox");
  await p.clock.install({time:new Date("2026-04-20T05:00:00Z")});
  await visit(path,"th","/admin/login");
  await p.locator("input[type=password]").fill(password);
  await p.locator("main form button").click();await p.waitForURL(base+"/admin");await visit(path,"th");
  const example=rows.filter({has:p.getByText("Sample Roster 38",{exact:true})});
  const compact=example.locator(".mr-compact"), headings=compact.locator("dt [aria-hidden]");
  for(const lang of ["th","en"]) {
    if(lang==="en")await choose("en");
    const th=lang==="th", now=th?"ปจบ.":"Now", year=th?2569:2026;
    await p.clock.setSystemTime(new Date("2026-04-20T05:00:00Z"));
    await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await search.fill("Sample Roster 38");await example.waitFor();
    assert.deepEqual(await headings.allTextContents(),[now,String(year).slice(-2),String(year+1).slice(-2)]);
    assert.deepEqual(await compact.locator("dd").allTextContents(),th?["31 ปี 2 ด.","31 ปี","32 ปี"]:["31 yr 2 mo","31 yr","32 yr"]);
    const labels=await compact.locator("dt .sr-only").allTextContents();
    assert.equal(labels[0],th?"อายุที่นับตามวันเกิด":"Age by birth date");
    assert(labels[1].includes(String(year)) && labels[2].includes(String(year+1)));
    assert.deepEqual(await compact.locator(":scope > div").evaluateAll(els=>els.map(e=>e.title)),labels);

    await search.fill("Sample Roster 8");
    const missing=rows.filter({has:p.getByText("Sample Roster 8",{exact:true})});
    await missing.waitFor();assert.deepEqual(await missing.locator(".mr-compact dd").allTextContents(),["–","–","–"]);
    await search.fill("");await p.waitForFunction(()=>document.querySelectorAll(".mr-row").length===20);
    for(const width of [320,390,1280,1440]) {
      await p.setViewportSize({width,height:width<600?844:900});await p.evaluate(()=>document.fonts.ready);
      const layout=await rows.evaluateAll(els=>els.map(row=>{
        const cell=row.querySelector(".mr-compact");
        const rect=e=>e.getBoundingClientRect();
        const box=rect(cell),parts=Array.from(cell.children);
        const center=r=>r.left+r.width/2;
        const positions=parts.map(el=>{
          const t=el.querySelector("dt [aria-hidden]"),d=el.querySelector("dd"),range=document.createRange();
          range.selectNodeContents(d);
          const r=rect(el),name=rect(t),v=range.getBoundingClientRect();
          return {top:r.top,width:r.width,center:center(r),left:r.left,right:r.right,ddTop:v.top,
            aligned:Math.abs(center(r)-center(v))<1.1 && Math.abs(center(r)-center(name))<1.1,
            fits:v.left>=r.left-.5 && v.right<=r.right+.5 && range.getClientRects().length===1,
            stacked:name.bottom<=v.top+1,colors:[getComputedStyle(t).color,getComputedStyle(d).color]};
        });
        return {positions,background:getComputedStyle(row).backgroundColor,contained:box.left>=0&&box.right<=innerWidth+1,
          pageFits:document.documentElement.scrollWidth<=innerWidth,cellEnd:box.right};
      }));
      let minRatio=Infinity;
      for(const row of layout) {
        const [a,b,c]=row.positions;
        assert(row.pageFits&&row.contained && a.top===b.top && b.top===c.top && a.width>b.width && Math.abs(b.width-c.width)<1);
        assert(a.right<=b.left+1 && b.right<=c.left+1 && c.right<=row.cellEnd+1);
        for(const col of row.positions) {
          assert(col.aligned&&col.fits&&col.stacked && Math.abs(a.ddTop-col.ddTop)<1.5,JSON.stringify({lang,width,col}));
          for(const color of col.colors) minRatio=Math.min(minRatio,(luminance(row.background)+.05)/(luminance(color)+.05));
        }
      }
      assert(minRatio>=4.5);console.log("PASS",lang,width,"20 age cells; minimum contrast",minRatio.toFixed(2));
      if(width===390||width===1440){
        await rows.first().evaluate((r,mobile)=>window.scrollTo({top:mobile?r.getBoundingClientRect().top+scrollY-88:0,behavior:"instant"}),width===390);
        await capture((width===390?"mobile-":"desktop-")+lang);
      }
    }
    await search.fill("Sample Roster 38");await example.waitFor();
    await example.locator(".mr-name").click();
    const dialog=p.locator("dialog[open]"),detail=dialog.locator(".mr-age-pair");
    assert.equal(await detail.locator("dd").first().innerText(),th?"31 ปี 2 ด. 6 วัน":"31 yr 2 mo 6 d");
    assert.deepEqual(await detail.locator("dt .sr-only").allTextContents(),labels);
    await p.keyboard.press("Escape");await dialog.waitFor({state:"detached"});

    await p.clock.setSystemTime(new Date("2026-12-31T16:59:50Z"));
    await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    assert.deepEqual(await headings.allTextContents(),[now,String(year).slice(-2),String(year+1).slice(-2)]);
    await p.clock.fastForward(11000);
    await headings.nth(2).filter({hasText:String(year+2).slice(-2)}).waitFor();
    assert.deepEqual(await headings.allTextContents(),[now,String(year+1).slice(-2),String(year+2).slice(-2)]);
    assert.deepEqual((await compact.locator("dd").allTextContents()).slice(1),th?["32 ปี","33 ปี"]:["32 yr","33 yr"]);
  }
}
