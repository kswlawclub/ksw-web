// Isolated --admin-colors mode: only the changed navigation and badge presentation.
import assert from "node:assert/strict";

async function samples(locator) {
  return locator.evaluateAll(elements => {
    const ctx = document.createElement("canvas").getContext("2d", {willReadFrequently:true});
    const rgb = css => {
      ctx.fillStyle = css; ctx.fillRect(0,0,1,1);
      return [...ctx.getImageData(0,0,1,1).data].slice(0,3);
    };
    const lum = color => rgb(color).map(n => n/255).map(n => n <= .04045 ? n/12.92 : ((n+.055)/1.055)**2.4)
      .reduce((n,x,i) => n+x*[.2126,.7152,.0722][i],0);
    return elements.map(el => {
      const style = getComputedStyle(el);
      let root = el;
      while (root.parentElement && getComputedStyle(root).backgroundColor === "rgba(0, 0, 0, 0)") root=root.parentElement;
      const bg = getComputedStyle(root).backgroundColor;
      const [lo,hi] = [lum(style.color),lum(bg)].sort((a,b)=>a-b);
      const b = el.getBoundingClientRect();
      return {rgb:rgb(style.color).join(","), contrast:(hi+.05)/(lo+.05), fits:b.width>0 && b.left>=0 && b.right<=innerWidth+1};
    });
  });
}

export async function checkAdminColors({p,base,password,leagues,visit,choose,capture}) {
  const states = [["active",true],["upcoming",false],["completed",false],["completed",true]];
  leagues.splice(0,leagues.length,...states.map(([season_status,is_published],i)=>({...leagues[i],season_status,is_published})));
  await visit("/admin/login","th");
  await p.locator("input[type=password]").fill(password);await p.locator("main form button").click();await p.waitForURL(base+"/admin");
  let minIcon=Infinity,minText=Infinity,minBadge=Infinity;
  let palette;
  async function nav(scope,hover=false) {
    const links=p.locator(scope+" .mc-nav a"), icons=links.locator("svg");
    const normal=await samples(icons);
    assert.equal(new Set(normal.map(x=>x.rgb)).size,8,"eight distinct module accents");
    const current=normal.map(x=>x.rgb);
    if(palette) assert.deepEqual(current,palette); else palette=current;
    assert.equal(await links.locator('xpath=self::*[@aria-current="page"]').count(),1);
    for(let i=0;i<normal.length;i++) {
      const link=links.nth(i);
      assert(await link.getAttribute("aria-label"));
      if(hover) await link.hover();
      const [icon]=await samples(link.locator("svg")), [label]=await samples(link);
      minIcon=Math.min(minIcon,normal[i].contrast,icon.contrast);
      minText=Math.min(minText,label.contrast);
      assert(icon.fits && label.fits && icon.rgb===normal[i].rgb && icon.rgb!==label.rgb);
    }
    await p.mouse.move(0,0);
  }
  async function badges(locale) {
    const chips=p.locator(".mc-state > span");
    await p.locator(".mc-row").first().waitFor();
    const labels=locale==="th"
      ? ["กำลังดำเนินอยู่","เผยแพร่แล้ว","ยังไม่เริ่ม","ซ่อนอยู่","จบการแข่งขัน","แข่งขันจบแล้ว · ซ่อนอยู่","จบการแข่งขัน","เผยแพร่แล้ว"]
      : ["Ongoing","Published","Upcoming","Hidden","Completed","Completed · Hidden","Completed","Published"];
    assert.deepEqual(await chips.allTextContents(),labels);
    const rendered=await samples(chips);
    assert.equal(new Set(rendered.map(x=>x.rgb)).size,5,"three season and two visibility colors");
    assert(rendered.every(x=>x.fits));minBadge=Math.min(minBadge,...rendered.map(x=>x.contrast));
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  for(const locale of ["th","en"]) {
    await p.setViewportSize({width:1440,height:900});
    if(locale==="en") await choose(locale);
    await visit("/admin/competitions",locale);await nav(".mc-side",true);await badges(locale);
    if(locale==="th") {
      await capture("desktop-register");
      await p.locator(".mc-primary").click();await capture("desktop-form");await p.keyboard.press("Escape");
    }
    await p.locator(".mc-collapse").click();await nav(".mc-side",true);
    if(locale==="en") await capture("desktop-rail-en");
    await p.locator(".mc-collapse").click();
    for(const w of [320,390]) {
      await p.setViewportSize({width:w,height:844});await badges(locale);
      if(w===390 && locale==="th") await capture("mobile-register",{fullPage:true});
      await p.locator(".mc-menu").click();await nav(".mc-drawer");
      if(w===390 && locale==="th") await capture("mobile-drawer");
      await p.keyboard.press("Escape");
    }
    if(locale==="th") {
      await p.setViewportSize({width:1440,height:900});
      await visit("/admin/gallery",locale);await capture("desktop-gallery");
      await visit("/admin",locale);await capture("desktop-dashboard");
    }
  }
  assert(minIcon>=3 && minText>=4.5 && minBadge>=4.5);
  console.log("PASS register and 8 module accents; TH/EN; expanded, hover, selected, rail and drawer; 320/390/1440px. Minimum contrast: icon",minIcon.toFixed(2),"nav text",minText.toFixed(2),"badge",minBadge.toFixed(2));
}
