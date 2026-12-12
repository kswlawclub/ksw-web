import assert from "node:assert/strict";

export async function checkSelector({p,base,password,visit,choose,capture}) {
  const trigger = p.locator('header button[aria-haspopup="menu"]'), menu = p.getByRole("menu");
  const item = l => menu.locator(`[role="menuitemradio"][lang="${l}"]`);
  const labels = { th:"ภาษาไทย", en:"English", "zh-Hans":"简体中文" };
  async function geometry(width, admin, locale) {
    await p.setViewportSize({width,height:width===1440?900:844});
    const triggerBox = await trigger.boundingBox();
    assert(triggerBox.width >= 44 && triggerBox.height >= 44);
    assert.equal(await trigger.locator("svg[viewBox='0 0 30 20']").count(),1);
    assert.equal(await trigger.locator(".lucide-globe").count(),0);
    const hamburger=p.locator('header button[aria-expanded]:not([aria-haspopup])').last();
    if(await hamburger.isVisible()) assert(triggerBox.x+triggerBox.width <= (await hamburger.boundingBox()).x);
    const nav=p.locator("header nav").first();
    if(width===1440 && await nav.isVisible()) assert((await nav.boundingBox()).x+(await nav.boundingBox()).width <= triggerBox.x);
    if(width===1440) await trigger.click(); else await trigger.tap();
    await menu.waitFor();
    const options = admin ? ["th","en"] : ["th","en","zh-Hans"];
    assert.deepEqual(await menu.getByRole("menuitemradio").allTextContents(),options.map(l=>labels[l]));
    assert.equal(await menu.getByRole("menuitemradio",{checked:true}).getAttribute("lang"),locale);
    const heading=p.locator('[id="'+(await menu.getAttribute("aria-labelledby"))+'"]');
    assert((await heading.textContent()).endsWith(String(options.length)));
    assert.equal(await heading.locator("svg").count(),1);
    const bounds=await menu.locator("..").boundingBox();
    assert(bounds.x>=0 && bounds.x+bounds.width<=width && bounds.y>=triggerBox.y+triggerBox.height-1);
    assert(await menu.evaluate(el => {const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+12,b.y+12));}));
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await capture("selector-"+(admin?"admin":"public")+"-"+width);
    await p.keyboard.press("Escape");assert(await trigger.evaluate(el=>el===document.activeElement));
  }
  await visit("/gallery","th");
  for(const [width,locale] of [[320,"th"],[390,"zh-Hans"],[1440,"en"]]) {
    await choose(locale);await geometry(width,false,locale);
  }
  await capture("selector-desktop-closed");
  await trigger.focus();await p.keyboard.press("ArrowDown");
  assert(await item("en").evaluate(el=>el===document.activeElement));
  await p.keyboard.press("End");await p.keyboard.press("ArrowDown");await p.keyboard.press("ArrowUp");
  assert(await item("zh-Hans").evaluate(el=>el===document.activeElement));
  await p.keyboard.press("Home");await p.keyboard.press("Space");
  await p.waitForFunction(()=>document.documentElement.lang==="th");
  await trigger.click();await p.locator("main h1").first().click();assert(!(await menu.isVisible()));
  await trigger.focus();await p.keyboard.press("Enter");await p.keyboard.press("Tab");assert(!(await menu.isVisible()));
  let release,seen,requests=0;
  const hold=new Promise(r=>{release=r;}), submitted=new Promise(r=>{seen=r;});
  const delay=async route=>{
    if(route.request().method()==="POST" && route.request().headers()["next-action"]){
      requests++;seen();await hold;
    }
    await route.fallback();
  };
  await p.route("**/*",delay);
  try {
    await trigger.tap();await item("zh-Hans").tap();
    await Promise.race([submitted,p.waitForTimeout(7000).then(()=>{throw Error("No language action");})]);
    await p.waitForFunction(()=>document.querySelector('header [aria-haspopup="menu"]')?.getAttribute("aria-busy")==="true");
    await trigger.evaluate(el=>el.click());assert(!(await menu.isVisible()));
  } finally { release(); }
  await p.waitForFunction(()=>document.documentElement.lang==="zh-Hans");assert.equal(requests,1);
  await p.unroute("**/*",delay);
  await p.reload();assert.equal(await p.locator("html").getAttribute("lang"),"zh-Hans");
  await visit("/team","zh-Hans");await visit("/admin/login","th");
  await choose("en");await p.locator('input[type=password]').fill(password);await p.locator("form button").click();
  await p.waitForURL(base+"/admin");await visit("/admin","en");
  for(const [width,loc] of [[320,"th"],[390,"en"],[1440,"en"]]) { await choose(loc);await geometry(width,true,loc); }
  await p.reload();assert.equal(await p.locator("html").getAttribute("lang"),"en");
  await visit("/","zh-Hans");await visit("/member","th");assert.equal(await trigger.count(),0);
  await visit("/club-finance","th");assert.equal(await trigger.count(),0);
  console.log("PASS selector: flags, headings/counts, all choices, keyboard/touch/dismissal, pending, independent persistence, protected exclusion; public and authenticated Admin at 320/390/1440.");
}
