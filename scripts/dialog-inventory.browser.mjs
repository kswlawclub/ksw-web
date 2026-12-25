import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerRows } from "./admin-center.browser.mjs";
import { fixture as teamFixture } from "./team-center.browser.mjs";
import { fixture as financeFixture } from "./finance-register.browser.mjs";
import { keyboardViewport, swipe } from "./dialog-scroll.browser.mjs";

const caption = "บรรยากาศการฝึกซ้อมและกิจกรรมกระชับมิตรของชมรม · Community football training and friendly match highlights";
const photos = ["/portrait-fixture.svg", "/images/ksw-highlights/highlight-team-huddle.jpg"].map(image_url =>
  ({id:randomUUID(), is_featured:true, is_active:true, category:"training", image_url, title:caption}));
const members = Array.from({length:28}, (_, i) => ({
  id:randomUUID(), nickname:"ทดสอบ Demo " + (i + 1), first_name:"Synthetic", last_name:"Roster",
  membership_type:"ordinary", club_role:"member", is_active:true, lineup_enabled:true, photo_url:null,
}));
const rating = id => ({member_id:id, rating_type:"player", overall:80, pace:80, shooting:80, passing:80,
  dribbling:80, defending:80, physical:80, gk_diving:null, gk_handling:null, gk_kicking:null,
  gk_reflexes:null, gk_speed:null, gk_positioning:null});

export async function fixture(req, res, u, table, leagues) {
  const send = data => { res.end(JSON.stringify(data)); return true; };
  if (table === "club_cashbook_history") return financeFixture(req,res,table);
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  if (table === "club_members") {
    const one = members.find(m => "eq."+m.id === u.searchParams.get("id"));
    if (one) return send(req.headers.accept?.includes("vnd.pgrst.object") ? one : [one]);
    return send(members.map(m => ({ ...m, rating:rating(m.id) })));
  }
  if (table === "club_member_football_ratings") return send(members.map(m => rating(m.id)));
  if (table === "admin_competition_register") return registerRows(res,u,leagues.map(l=>({...l, name:caption})));
  if (table === "gallery_items") return send(photos);
  if (table === "teams") return teamFixture(req,res,u,table,leagues);
  return false;
}

export async function verify({p, ctx, base, password, visit, capture}) {
  const baseline = process.argv.includes("--baseline");
  const cdp = await ctx.newCDPSession(p);
  await visit("/admin/members", "th", "/admin/login");
  await p.locator("input[type=password]").fill(password);
  await p.locator("main form button").click();
  await p.waitForURL(base + "/admin");
  const click = selector => p.locator(selector).first().click();
  const close = async () => {
    await p.keyboard.press("Escape");
    await p.locator("dialog[open]").waitFor({state:"hidden"});
  };
  await p.route(base+"/portrait-fixture.svg", route => route.fulfill({contentType:"image/svg+xml",
    body:'<svg xmlns="http://www.w3.org/2000/svg" width="500" height="940"><rect width="500" height="940" fill="#16465a"/><text x="250" y="470" text-anchor="middle" fill="white" font-size="32">Gallery fixture</text></svg>'}));
  const failures = [];
  for (const [width,height] of [[320,568],[1280,650],[390,844],[1440,768],[960,512]]) {
    const touch = width < 600;
    await p.setViewportSize({width,height});
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:touch});
    async function check(label, selector="dialog[open]", tail=":scope > :last-child") {
      const area = p.locator(selector).first();
      await area.waitFor();
      await p.evaluate(()=>document.fonts.ready);
      const last = area.locator(tail).last();
      await last.waitFor({state:"attached"});
      const target = await last.elementHandle();
      const measure = () => area.evaluate((node, end)=>{
        const rect=node.getBoundingClientRect(), final=end.getBoundingClientRect();
        const top=Math.max(0,rect.top), bottom=Math.min(innerHeight,rect.bottom);
        return { range:node.scrollHeight-node.clientHeight, pos:node.scrollTop,
          extra:node.scrollWidth-node.clientWidth, gap:Math.round(bottom-final.bottom), root:scrollY,
          contained:rect.top>=-1&&rect.bottom<=innerHeight+1&&rect.left>=-1&&rect.right<=innerWidth+1,
          box:{x:rect.x,y:top,width:rect.width,height:bottom-top} };
      },target);
      let m = await measure();
      const initial = m.root;
      for (let i=0;i<18 && m.range-m.pos>1;i++) {
        await swipe(p,cdp,touch,m.box);
        const next = await measure();
        if (next.pos===m.pos) break;
        m=next;
      }
      const ok = m.gap>=-1 && m.contained && m.extra<=1 && m.root===initial;
      console.log(width,label,ok?"PASS":"FAIL",m.pos,m.range,m.gap,m.extra,m.contained,m.root-initial);
      if (!ok) failures.push([width,label]);
      if ((label==="gallery" && width===320) || (label==="finance-edit" && width===1280)) await capture(label+"-"+width+(baseline?"-before":"-after"));
    }
    await visit("/admin/finance","th");
    await click(".fin-table tbody tr button, .fin-item button");
    await check("finance-edit",".fin-editor :is(.fin-body,form > fieldset)","input[name=reason]");
    if (width===390 && !baseline) {
      await keyboardViewport(p,true);
      await check("finance-keyboard",".fin-editor .fin-body","input[name=reason]");
      assert(await p.locator(".fin-editor").evaluate(el=>{
        const header=el.firstElementChild.getBoundingClientRect(), footer=el.querySelector("footer").getBoundingClientRect();
        return header.top >= 43 && footer.bottom <= 393;
      }));
      await keyboardViewport(p,false);
    }
    await p.locator(".fin-editor input[name=reason]").focus();
    await p.keyboard.press("Tab");
    assert(await p.locator(".fin-editor input[name=confirmed]:focus").count());
    await close();
    await click(".fin-actions [data-kind=income]");
    await check("income",".fin-editor :is(.fin-body,form > fieldset)","input[type=file]");
    await close();
    await visit("/gallery","th");
    await click("main button:has(img)");
    await p.locator('[role="dialog"] img').evaluate(img=>img.decode());
    const scrollArea = '[role="dialog"] div[tabindex="0"]';
    await check("gallery",baseline?'[role="dialog"] > div':scrollArea,"h2");
    if (!baseline) {
      await p.keyboard.press("Tab");
      assert(await p.locator(scrollArea+":focus").count());
      await p.keyboard.press("Home");
      await p.waitForFunction(s=>document.querySelector(s).scrollTop===0, scrollArea);
      await p.keyboard.press("End");
      await p.waitForFunction(s=>{
        const area=document.querySelector(s);
        return area.querySelector("h2").getBoundingClientRect().bottom<=area.getBoundingClientRect().bottom;
      },scrollArea);
      await p.keyboard.press("Escape");
      await p.locator('main button:focus:has(img)').waitFor();
    } else await click('[role="dialog"] div button');
    if (width!==320 && width!==1280) continue;
    await visit("/","th");
    await click("#gallery button[aria-haspopup]");
    await check("album");
    await close();
    await visit("/admin/members","th");
    if (touch) {
      await click(".mc-menu");
      await check("drawer",".mc-drawer","a");
      await close();
    }
    await click(".mr-row .mr-name");
    await check("member-profile",".mr-body");
    await click(".mr-profile footer .mc-primary");
    for (const summary of await p.locator(".mr-body summary").all()) await summary.click();
    await check("member-edit",".mr-body");
    await p.keyboard.press("Escape");
    await p.locator(".mr-profile[open]").waitFor();
    await close();
    await click(".mr-row .mr-actions button:nth-child(2)");
    await check("rating","dialog[open]","form button");
    await close();
    await visit("/admin/members/access","th");
    await click("main button[aria-haspopup=dialog]");
    await check("access","dialog[open]","form button");
    await close();
    await visit("/admin/teams","th");
    await click(".tc-eye");
    await check("team-profile",".tc-body");
    await click(".tc-dialog footer .mc-primary");
    await check("team-edit",".tc-body");
    await p.keyboard.press("Escape");
    await p.locator(".tc-facts").waitFor();
    await close();
    await visit("/admin/competitions","th");
    await click(".cc-go button");
    await check("competition-profile",".cc-dialog",".cc-actions button");
    await click(".cc-actions button");
    await check("competition-edit",".mc-form-dialog","button[type=submit]");
    await close();
    await visit("/team","th");
    const ratingButton = p.locator("main button[aria-haspopup=dialog]").first();
    if (touch) await ratingButton.tap();
    else await ratingButton.focus();
    await check("team-rating","[popover]:popover-open");
    await p.keyboard.press("Escape");
    await visit("/lineup-builder","th");
    await click("button[aria-haspopup=dialog]:visible:not(.mc-menu)");
    await check("guide","dialog[data-guide] > :last-child");
    await close();
    if (touch) {
      await click("button:has(svg.lucide-settings-2)");
      await check("tools");
      await close();
      await click(".lineup-marker");
      await check("picker",".lineup-picker-scroll");
      await p.locator('dialog button[aria-label*="Football Rating"]').first().tap();
      await check("studio-rating","[data-lineup-rating-overlay]");
    }
  }
  await cdp.detach();
  if (!baseline) assert.deepEqual(failures,[]);
}
