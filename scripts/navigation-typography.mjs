import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

// Run via the existing loopback localization harness, without the access/SQL suite.
export async function checkNavigationType({p,ctx,visit,choose,password,base}) {
  const cdp=await ctx.newCDPSession(p), samples=[], out=process.env.KSW_QA_OUTPUT;
  const head="header.ksw-navigation-type", foot="footer.ksw-navigation-type";
  const trigger=head+' button[aria-haspopup="menu"]', toggle=head+' button[aria-expanded]:not([aria-haspopup])';
  await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
  if(out) await mkdir(out,{recursive:true});
  async function measure(label,selector,script,weight=600) {
    const el=p.locator(selector);await el.waitFor();
    await p.evaluate(()=>document.fonts.ready);
    const style=await el.evaluate(e=>[getComputedStyle(e).fontWeight,getComputedStyle(e).fontSynthesis]);
    assert.deepEqual(style,[String(weight),"none"],label);
    const {root}=await cdp.send("DOM.getDocument");
    const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:root.nodeId,selector});
    const {fonts}=await cdp.send("CSS.getPlatformFontsForNode",{nodeId});
    const used=fonts.filter(f=>f.glyphCount>0);
    const post=script==="th"?/^IBMPlexSansThai-(SmBld|SemiBold)$/:weight===600?/^IBMPlexSans-(SmBld|SemiBold)$/:/^IBMPlexSans(-Regular)?$/;
    const match=used.find(f=>script==="zh"?!f.isCustomFont && /pingfang|cjk|heiti|yahei|hiragino|songti/i.test(f.familyName+" "+f.postScriptName)
      : f.isCustomFont && post.test(f.postScriptName));
    assert(match,label+": "+JSON.stringify(used));
    samples.push({label,width:p.viewportSize().width,weight,rendered:match.postScriptName,glyphs:match.glyphCount});
  }
  async function capture(name,options) {
    if(out)await sharp(await p.screenshot({animations:"disabled",...options})).webp({quality:90}).toFile(join(out,name+".webp"));
  }
  async function nav(width,full,script="th") {
    await p.setViewportSize({width,height:width<600?844:900});
    const mobile=width<1280, section=mobile?head+" > nav":head+" > div > nav";
    if(mobile)await p.locator(toggle).click();
    const links=p.locator(section+' a[href^="/"]');
    await p.waitForFunction(({section,count})=>document.querySelectorAll(section+' a[href^="/"]').length===count,{section,count:full?8:5});
    await measure((full?"full":"guest")+" "+script+" primary",section+' a[href="/team"]',script);
    if(full)await measure("internal "+script,section+' a[href="/lineup-builder"]',script);
    const rects=await links.evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return [r.left,r.right,r.top,e.scrollWidth<=e.clientWidth];}));
    assert(rects.every(([x,right,,fits])=>x>=0 && right<=width && fits),"link fit");
    if(!mobile){
      assert(rects.every((r,i)=>Math.abs(r[2]-rects[0][2])<2 && (!i || rects[i-1][1]<=r[0])),"single row");
      assert(rects.at(-1)[1]<=(await p.locator(trigger).boundingBox()).x,"selector clearance");
    }
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(full && script==="th" && [390,1440].includes(width)){
      const r=await p.locator(head).boundingBox();await capture("typography-nav-"+width,{clip:r});
    }
    if(mobile)await p.locator(toggle).click();
  }
  async function menu(script,count,photo=false) {
    await measure("trigger "+script,trigger+" span",script==="zh"?"zh":"en");
    await p.locator(trigger).click();
    const menu=head+' [role="menu"]';
    assert.equal(await p.locator(menu+' button').count(),count);
    await measure("menu heading "+script,head+' div[id$="-heading"]',script);
    for(const [key,s] of [["th","th"],["en","en"],["zh-Hans","zh"]].slice(0,count)) {
      await measure("menu "+script+": "+key,menu+' button[lang="'+key+'"]',s);
    }
    const r=await p.locator(menu).locator("..").boundingBox();assert(r.x>=0 && r.x+r.width<=p.viewportSize().width);
    if(photo)await capture("typography-language-"+p.viewportSize().width,{clip:{x:0,y:0,width:p.viewportSize().width,height:Math.ceil(r.y+r.height+10)}});
    await p.keyboard.press("Escape");
  }
  try {
    // Cold direct entry: no Home/public page stylesheet has been loaded.
    await visit("/admin/login","th");await measure("direct Admin login selector",'.mc-top [aria-haspopup="menu"] span',"en");
    assert.equal(await p.locator(head+","+foot).count(),0);
    await visit("/","th");await nav(1440,false);await nav(320,false);
    await measure("footer primary Thai",foot+' nav a[href="/team"]',"th");
    await measure("footer member access",foot+' nav a[href="/member"]',"th");
    await measure("footer secondary",foot+' a[href^="mailto:"]',"en",400);
    if(out)await sharp(await p.locator(foot).screenshot()).webp({quality:90}).toFile(join(out,"typography-footer-320.webp"));
    await visit("/admin/login","th");await p.locator('input[type=password]').fill(password);
    await p.locator("form button").click();await p.waitForURL(base+"/admin");
    await visit("/admin","th");await p.setViewportSize({width:1280,height:900});
    await measure("Admin competition navigation",'.mc-side a[href="/admin/competitions"] span',"th");
    await visit("/lineup-builder","th");
    for(const width of [320,390,1280,1440]) {await nav(width,true);if([390,1440].includes(width))await menu("th",3,true);}
    for(const [locale,s] of [["en","en"],["zh-Hans","zh"]]){
      await choose(locale); await nav(1280,true,s);await nav(390,true,s);await menu(s,3);
    }
    await visit("/member","th");await measure("protected footer",foot+' nav a[href="/team"]',"en");
    assert.equal(await p.locator(trigger).count(),0);
    if(out)await writeFile(join(out,"typography-fonts.json"),JSON.stringify(samples,null,2)+"\n");
    console.log("PASS",samples.length,"rendered font samples:",[...new Set(samples.map(s=>s.rendered))].join(", "));
  } finally {await cdp.detach();}
}
