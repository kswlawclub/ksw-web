// Run against a local production build made with the fixture URL/key below.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { fixtureId, ratingRow } from "./lib/football-rating-test-support.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const temp = process.env.KSW_QA_OUTPUT || mkdtempSync(join(tmpdir(), "ksw-lineup-rating-"));
mkdirSync(temp, { recursive: true });
const fixtureOrigin = "http://127.0.0.1:49731";
process.env.NEXT_PUBLIC_SUPABASE_URL = fixtureOrigin;
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-only";
process.env.NEXT_TELEMETRY_DISABLED = "1";
const members = ["Alpha", "Keeper", "NoRating", "Backup", "Inactive", "Disabled"].map((nickname, i) => ({
  id: fixtureId(i+1), nickname, photo_url: null, membership_type: i===1 ? "extraordinary" : "ordinary",
  shirt_number: i+1, birth_year_be: i===3 ? null : new Date().getFullYear()+543-(30+i*10), is_active: i!==4, lineup_enabled: i!==5,
}));
const snapshot = structuredClone(members);
let large = false, ratingError = false;
const team = { id: "away", name: "สโมสรฟุตบอลทีมเยือนสำหรับทดสอบชื่อที่ยาวเป็นพิเศษ", short_name: "AWY", logo_url: null, is_ksw: false };
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  assert.equal(url.origin, fixtureOrigin, "No external services in this suite");
  assert.equal(init?.method ?? input?.method ?? "GET", "GET");
  const eligible = members.filter(m => m.is_active && m.lineup_enabled);
  if (large) for (let i=7; i<=40; i++) eligible.push({ ...members[2], id: fixtureId(i), shirt_number: i, nickname: i===7 ? "ผู้เล่นทดสอบชื่อยาวเป็นพิเศษ" : "Studio " + i });
  const table = url.pathname.split("/").pop();
  const rows = table === "club_members" ? eligible : table === "teams" ? [team] :
    table === "club_member_football_ratings" ? [ratingRow("player", fixtureId(1)), ratingRow("goalkeeper", fixtureId(2))] : [];
  return Response.json(ratingError && table === "club_member_football_ratings" ? {message:"fixture unavailable"} : rows,
    {status: ratingError && table === "club_member_football_ratings" ? 400 : 200});
};
const app = require("next")({dir:root, dev:false, hostname:"127.0.0.1"});
await app.prepare();
const server = createServer(app.getRequestHandler());
await new Promise((resolve,reject) => { server.once("error",reject);server.listen(0,"127.0.0.1",resolve); });
const base = `http://127.0.0.1:${server.address().port}`;
async function isolate(context) {
  context.setDefaultTimeout(6500);
  await context.route("**/*",route=>{
    const u=new URL(route.request().url());
    if(u.origin!==base)return route.abort();
    if(u.pathname.startsWith("/api/"))return route.fulfill({json:{}});
    if(u.searchParams.has("_rsc"))return route.fulfill({status:204});
    return route.continue();
  });
}
const visit = page => page.goto(base + "/lineup-builder", {waitUntil:"networkidle"});
const pickerFor = (page,width,slot) => page.getByRole(width>=1024?"region":"dialog", {name:width>=1024?"Players":"Player picker",exact:true})
  .filter({has:page.getByRole("heading",{name:"Select Player for "+slot,exact:true})});
let browser;
try {
  browser = await chromium.launch({ headless: true, args: ["--disable-background-networking","--disable-sync","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"], channel: process.env.KSW_BROWSER_CHANNEL || "chrome" });
  for (const [width, touch] of [[375, true], [768, true], [1440, false], [768, false], [1440, true]]) {
    const context = await browser.newContext({ viewport: { width, height: 950 }, hasTouch: touch, reducedMotion: "reduce" });
    await isolate(context);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error" && message.text() !== "public lineup football ratings unavailable") errors.push(message.text()); });
    await visit(page);
    const marker = page.getByRole("button", { name: "Select player for GK", exact: true });
    const picker = pickerFor(page,width,"GK");
    const row = (name) => picker.locator(".lineup-picker-scroll").getByRole("button", { name: new RegExp(`^#\\d ${name} ·`) });
    const click = (target) => touch ? target.tap() : target.click();
    await click(marker);
    await picker.waitFor({ state: "visible" });
    assert.deepEqual(await picker.locator('.lineup-picker-scroll > div > button:first-child').allTextContents(), [
      "#1 Alpha · Age 30U35", "#2 Keeper · Age 4040-44", "#3 NoRating · Age 5050+", "#4 Backup · Age -Age -",
    ]);
    assert.doesNotMatch(await picker.locator(".lineup-picker-scroll").innerText(), /Inactive|Disabled|OVR/);
    if (width === 375) {
      const guide = picker.getByRole("button", { name: "ดูหน้าที่ตำแหน่งนี้" });
      await guide.tap();
      assert.equal(await picker.getByRole("button", { name: "ซ่อนหน้าที่ตำแหน่งนี้" }).getAttribute("aria-expanded"), "true");
      await picker.getByRole("button", { name: "Close player picker" }).tap();
      await marker.tap();
      assert.equal(await guide.getAttribute("aria-expanded"), "false");
    }
    if (!touch) {
      await row("NoRating").hover();
      await page.locator("[data-lineup-rating-overlay]").waitFor({state:"detached"});
      assert.equal(await page.locator("[data-lineup-rating-overlay]").count(), 0);
      await row("Alpha").hover();
      const preview = page.locator('[data-lineup-rating-overlay="preview"]');
      await preview.waitFor({ state: "visible" });
      await assertCard(preview, "Player");
      await assertFits(page, preview);
      assert.ok(!overlaps(await row("Alpha").boundingBox(), await preview.boundingBox()), "Preview does not cover selectable row");
      await page.screenshot({ path: join(temp, `selector-${width}-mouse.png`) });
      await page.mouse.move(10, 10);
      await preview.waitFor({ state: "detached" });
      await row("NoRating").hover();
      await row("Alpha").focus();
      await preview.waitFor({ state: "visible" });
      await preview.hover();
      await preview.getByRole("button", { name: "ปิด Football Rating" }).focus();
      await page.mouse.move(10, 10);
      await page.waitForTimeout(300);
      assert.ok(await preview.isVisible(), "Mouse leave preserves keyboard focus inside the Rating Card");
      await page.keyboard.press("Escape");
      await preview.waitFor({ state: "detached" });
      assert.ok(await picker.isVisible(), "Escape dismisses Rating, not the picker underneath");
      assert.ok(await row("Alpha").evaluate((element) => element === document.activeElement));
    } else {
      await picker.getByRole("button", { name: "ดู Football Rating ทนายAlpha", exact: true }).tap();
      const info = page.locator('[data-lineup-rating-overlay="info"]');
      await info.waitFor({ state: "visible" });
      await assertCard(info, "Player");
      await assertFits(page, info);
      assert.equal(await page.locator(".lineup-marker-selected").count(), 0);
      await info.getByRole("button", { name: "ปิด Football Rating" }).tap();
      await info.waitFor({ state: "detached" });
      assert.ok(await picker.isVisible());
      await picker.getByRole("button", { name: "ดู Football Rating Keeper", exact: true }).tap();
      await assertCard(info, "Goalkeeper");
      await page.touchscreen.tap(2, 2);
      await info.waitFor({ state: "detached" });
      assert.equal(await page.locator(".lineup-marker-selected").count(), 0);
    }
    await click(row("Alpha"));
    await picker.waitFor({ state: "detached" });
    assert.equal(await page.locator(".lineup-marker-selected").count(), 1);
    assert.doesNotMatch(await page.locator("main").innerText(), /OVR/);
    if (!touch) {
      await marker.hover();
      const preview = page.locator('[data-lineup-rating-overlay="preview"]');
      await preview.waitFor({ state: "visible" });
      await assertCard(preview, "Player");
      await page.keyboard.press("Escape");
      await preview.waitFor({ state: "detached" });
      await page.keyboard.press("Tab");
      await marker.focus();
      await preview.waitFor({ state: "visible" });
      await assertCard(preview, "Player");
      await marker.click();
      await picker.waitFor({ state: "visible" });
      assert.equal(await page.locator('[data-lineup-rating-overlay="actions"]').count(), 0);
      await picker.getByRole("button", { name: "Clear Position", exact: true }).click();
    } else {
      await marker.tap();
      const sheet = page.locator('[data-lineup-rating-overlay="actions"]');
      await sheet.waitFor({ state: "visible" });
      await assertCard(sheet, "Player");
      await assertFits(page, sheet);
      await page.screenshot({ path: join(temp, `pitch-${width}-touch.png`) });
      await sheet.getByRole("button", { name: "เปลี่ยนผู้เล่น" }).tap();
      await picker.waitFor({ state: "visible" });
      await row("Keeper").tap();
      await marker.tap();
      await assertCard(sheet, "Goalkeeper");
      await sheet.getByRole("button", { name: "นำออกจากตำแหน่ง" }).tap();
    }
    assert.equal(await page.locator(".lineup-marker-selected").count(), 0);
    await click(marker);
    await click(row("NoRating"));
    if (touch) {
      await marker.tap();
      const sheet = page.locator('[data-lineup-rating-overlay="actions"]');
      await sheet.getByText("ยังไม่มี Football Rating", { exact: true }).waitFor();
      assert.equal(await sheet.locator("svg[data-rating-radar], dd").count(), 0);
      assert.doesNotMatch(await sheet.innerText(), /OVR/);
      await sheet.getByRole("button", { name: "เปลี่ยนผู้เล่น" }).tap();
      await picker.getByRole("button", { name: "Cancel", exact: true }).tap();
      assert.equal(await page.locator(".lineup-marker-selected").count(), 1);
      await marker.tap();
      await sheet.getByRole("button", { name: "นำออกจากตำแหน่ง" }).tap();
    } else {
      await marker.hover();
      assert.equal(await page.locator("[data-lineup-rating-overlay]").count(), 0);
      await marker.click();
      await picker.getByRole("button", { name: "Clear Position", exact: true }).click();
    }
    await click(marker);
    await click(row("Alpha"));
    await click(page.getByRole("button", { name: "Select player for LB", exact: true }));
    const otherPicker = pickerFor(page,width,"LB");
    assert.ok(await otherPicker.getByRole("button", { name: /^#1 Alpha/ }).isDisabled());
    await click(otherPicker.getByRole("button", { name: "Cancel", exact: true }));
    if(width<1024) await click(page.getByRole("button",{name:"Tools",exact:true}));
    await click(page.getByRole("button",{name:/Move Positions/}));
    if(width<1024) await click(page.getByRole("button",{name:"Close panel"}));
    const movable = page.getByRole("button", { name: "Move GK marker", exact: true });
    const before = await movable.locator("..").getAttribute("style");
    const bounds = await movable.boundingBox();
    await movable.dispatchEvent("pointerdown", { pointerType: touch ? "touch" : "mouse", clientX: bounds.x, clientY: bounds.y });
    await page.evaluate(({ x, y, touch }) => {
      document.dispatchEvent(new PointerEvent("pointermove", { pointerType: touch ? "touch" : "mouse", clientX: x + 30, clientY: y - 30, bubbles: true }));
      document.dispatchEvent(new PointerEvent("pointerup", { pointerType: touch ? "touch" : "mouse", bubbles: true }));
    }, { ...bounds, touch });
    assert.notEqual(await movable.locator("..").getAttribute("style"), before);
    assert.equal(await page.locator("[data-lineup-rating-overlay]").count(), 0);
    await page.getByRole("combobox", { name: /^Formation/ }).selectOption("4-4-2");
    assert.equal(await page.locator(".lineup-marker-selected").count(), 0);
    assert.equal(await page.locator(".lineup-marker").count(), 11);
    assert.deepEqual(members,snapshot);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px ${touch ? "touch" : "mouse"}: selector/card/role-guide, pitch/change/clear/no-rating, duplicate prevention, drag/formation, hydration, no overflow`);
    await context.close();
  }

  // Touch-primary tablet with an attached fine pointer: actual input, not width,
  // chooses the interaction on the same hydrated component instance.
  const hybrid = await browser.newContext({ viewport: { width: 768, height: 950 }, hasTouch: true, reducedMotion: "reduce" });
  await isolate(hybrid);
  const hybridPage = await hybrid.newPage();
  await hybridPage.addInitScript(() => {
    const native = window.matchMedia.bind(window);
    window.matchMedia = (query) => query === "(any-hover: hover) and (any-pointer: fine)" ? { ...native(query), matches: true } : native(query);
  });
  await visit(hybridPage);
  const hybridMarker = hybridPage.getByRole("button", { name: "Select player for GK", exact: true });
  await hybridMarker.tap();
  const hybridRow = hybridPage.getByRole("button", { name: /^#1 Alpha/ });
  await hybridRow.hover();
  await hybridPage.locator('[data-lineup-rating-overlay="preview"]').waitFor({ state: "visible" });
  await hybridRow.tap();
  await hybridMarker.tap();
  const hybridSheet = hybridPage.locator('[data-lineup-rating-overlay="actions"]');
  await hybridSheet.waitFor({ state: "visible" });
  await hybridPage.keyboard.press("Tab");
  assert.ok(await hybridSheet.evaluate((element) => element.contains(document.activeElement)), "Modal retains keyboard focus");
  await hybridSheet.getByRole("button", { name: "ปิด", exact: true }).tap();
  await hybridMarker.hover();
  await hybridPage.locator('[data-lineup-rating-overlay="preview"]').waitFor({ state: "visible" });
  await hybridMarker.click();
  await hybridPage.getByRole("heading", { name: "Select Player for GK", exact: true }).waitFor();
  assert.equal(await hybridPage.locator('[data-lineup-rating-overlay="actions"]').count(), 0);
  await hybrid.close();
  console.log("PASS hybrid tablet: touch and attached mouse switch interaction without reload; modal focus retained");

  const failureContext = await browser.newContext({ viewport: { width: 375, height: 950 }, hasTouch: true });
  await isolate(failureContext);
  const failurePage = await failureContext.newPage();
  ratingError = true;
  await visit(failurePage);
  await failurePage.getByRole("button", { name: "Select player for GK", exact: true }).tap();
  assert.equal(await failurePage.getByRole("button", { name: /^ดู Football Rating/ }).count(), 0);
  await failurePage.getByRole("button", { name: /^#1 Alpha/ }).tap();
  assert.equal(await failurePage.locator(".lineup-marker-selected").count(), 1);
  assert.deepEqual(members,snapshot);
  await failureContext.close();
  console.log("PASS Rating query failure: real page still renders eligible players and supports selection");
  ratingError = false;
  large = true;
  await verifyWorkspace(browser);
  console.log(`Screenshots: ${temp}`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await app.close();
  globalThis.fetch = nativeFetch;
}

async function assertCard(panel, type) {
  await panel.waitFor({ state: "visible" });
  assert.ok(await panel.getByText(type, { exact: true }).isVisible());
  assert.ok(await panel.getByText("OVR", { exact: true }).isVisible());
  assert.equal(await panel.locator("dd").count(), 6);
  assert.ok(await panel.locator('[data-rating-radar="true"]').isVisible());
}
function overlaps(a, b) { return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y; }
async function assertFits(page, panel) {
  const rect = await panel.boundingBox();
  const { width, height } = page.viewportSize();
  assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= height);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
}

async function verifyWorkspace(browser) {
  for (const [width,height] of [[1280,720],[1440,900],[768,1024],[390,844],[320,740],[1100,530]]) {
    const desktop=width>=1024, short=height<600;
    const ctx=await browser.newContext({viewport:{width,height},hasTouch:!desktop,reducedMotion:"reduce"});
    await isolate(ctx);
    try {
      const p=await ctx.newPage();
      await visit(p);
      const pitch=p.locator(".lineup-premium-pitch"), markers=p.locator(".lineup-marker");
      const pos=()=>pitch.boundingBox(), pic=stage=>p.screenshot({path:join(temp,`studio-${width}-${stage}.png`),animations:"disabled"});
      await p.evaluate(()=>document.fonts.ready);
      const initial=await pos();assert.equal(await markers.count(),11);
      const coord=() => markers.first().locator("..").evaluate(el=>[getComputedStyle(el).left,getComputedStyle(el).top]);
      const orig=await coord();
      assert(Math.abs(initial.width/initial.height-.75)<.004);
      if(desktop&&!short){
        const previous = width === 1280 ? [379.80,506.39] : [514.80,686.39];
        assert(initial.width > previous[0] && initial.height > previous[1]);
        assert(initial.y+initial.height<=height);
        const control=await p.getByRole("button",{name:"Clear Players"}).boundingBox();
        const setup=await p.getByRole("region",{name:"Match Setup"}).boundingBox();
        assert(control.y+control.height<=Math.min(height,setup.y+setup.height));
      }
      assert.equal(await p.evaluate(()=>window.scrollY),0);
      await pic("empty");
      await p.getByRole("combobox",{name:"Opponent"}).selectOption("away");
      assert.deepEqual(await pos(),initial);
      const click=target=>desktop?target.click():target.tap();
      for(let i=0;i<11;i++){
        await click(markers.nth(i));
        const num=i<4?i+1:i+3;
        await click(p.locator(".lineup-picker-scroll").getByRole("button",{name:new RegExp("^#"+num+" ")}));
      }
      assert.equal(await p.locator(".lineup-marker-selected").count(),11);
      await p.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
      await p.mouse.move(0,0);await pic("populated");
      const geom=await pitch.evaluate(el=>{
        const b=el.getBoundingClientRect(), items=[...el.querySelectorAll(".lineup-marker")];
        return {x:b.x,y:b.y,width:b.width,height:b.height,overflow:document.documentElement.scrollWidth-innerWidth,
          fit:items.every(btn=>{const r=btn.parentElement.getBoundingClientRect(),hit=btn.getBoundingClientRect();
            return hit.width>=44&&hit.height>=44&&r.left>=b.left&&r.right<=b.right&&r.top>=b.top&&r.bottom<=b.bottom;})};});
      assert(geom.fit);assert.equal(geom.overflow,0);
      if(desktop&&!short)assert.deepEqual(await pos(),initial);
      const opener=p.getByRole("button",{name:"Formation Guide",exact:true});
      const guide=p.getByRole("dialog",{name:"Formation Guide",exact:true});
      async function readGuide(stage){
        await opener.scrollIntoViewIfNeeded();
        const before=await p.evaluate(()=>scrollY);
        await click(opener);
        await guide.waitFor();
        assert(await guide.evaluate(el=>el.matches(":modal")));
        assert.equal(await p.locator("dialog[open]").count(),1);
        assert.equal(await p.locator("[data-lineup-rating-overlay]").count(),0);
        await guide.getByRole("heading",{name:"จุดที่ต้องระวัง",exact:true}).waitFor();
        assert(await guide.locator('a[target="_blank"][rel="noopener noreferrer"]').count());
        await assertFits(p,guide);
        const rect=await guide.boundingBox();
        if(desktop){
          assert(Math.abs(rect.x+rect.width/2-width/2)<2 && Math.abs(rect.y+rect.height/2-height/2)<2);
        }else assert(Math.abs(rect.y+rect.height-height)<2);
        if(stage)await pic(stage);
        const body=guide.locator("h3").locator("..");
        assert(await body.evaluate(el=>{el.scrollTop=el.scrollHeight;return el.scrollHeight<=el.clientHeight+1||el.scrollTop>0;}));
        await p.keyboard.press("Tab");
        assert(await guide.evaluate(el=>el.contains(document.activeElement)));
        if(stage)await p.keyboard.press("Escape");else await click(guide.getByRole("button",{name:"Close panel"}));
        await guide.waitFor({state:"detached"});
        assert(await opener.evaluate(el=>el===document.activeElement));
        assert.equal(await p.evaluate(()=>scrollY),before);
      }
      if(desktop){
        const panel=p.getByRole("region",{name:"Players",exact:true});
        await markers.first().click();await markers.last().click();
        assert.equal(await p.locator(".lineup-picker-scroll").count(),1);assert.equal(await p.locator("dialog[open]").count(),0);
        assert.equal(await panel.locator(".lineup-picker-scroll").evaluate(el=>el.scrollHeight>el.clientHeight),true);
        await p.mouse.move(0,0);await pic("picker");
        const list=panel.locator(".lineup-picker-scroll");
        const scroll=await list.evaluate(el=>el.scrollTop=60);
        await readGuide("guide");
        assert.equal(await list.evaluate(el=>el.scrollTop),scroll);
        if(!short){assert.deepEqual(await pos(),initial);assert.equal(await p.evaluate(()=>window.scrollY),0);}
        if(width===1280){
          await p.setViewportSize({width:390,height:844});
          await p.getByRole("dialog",{name:"Player picker"}).waitFor();assert.equal(await p.locator(".lineup-picker-scroll").count(),1);
          await p.setViewportSize({width,height});await panel.getByRole("heading",{name:/Select Player for/}).waitFor();
          assert.equal(await p.locator(".lineup-marker-selected").count(),11);
        }
        await p.keyboard.press("Escape");
      }else{
        await readGuide("guide");
        await click(p.getByRole("button",{name:"Tools",exact:true}));
      }
      const zones=p.getByRole("button",{name:/Tactical Zones/}),move=p.getByRole("button",{name:/Move Positions/});
      async function checkBadge(button,on){
        assert.equal(await button.getAttribute("aria-pressed"),String(on));
        assert.deepEqual(await button.locator("span").evaluate(el=>[el.textContent,getComputedStyle(el).color,getComputedStyle(el).backgroundColor]),
          [on?"ON":"OFF","rgb(255, 255, 255)",on?"rgb(21, 104, 67)":"rgb(161, 44, 61)"]);
      }
      await checkBadge(zones,true);await checkBadge(move,false);if(width===390)await pic("tools");
      await click(zones);await click(move);await checkBadge(zones,false);await checkBadge(move,true);
      if(!desktop)await click(p.getByRole("button",{name:"Close panel"}));
      const gk=markers.first(), b=await gk.boundingBox();
      await gk.dispatchEvent("pointerdown",{pointerType:"mouse",clientX:b.x+10,clientY:b.y+10});
      assert(await opener.isDisabled());
      await p.evaluate(()=>{document.dispatchEvent(new PointerEvent("pointermove",{clientX:0,clientY:0,bubbles:true}));document.dispatchEvent(new PointerEvent("pointerup",{bubbles:true}));});
      const moved=await coord();assert.notDeepEqual(moved,orig);
      assert(await opener.isEnabled());await readGuide();assert.deepEqual(await coord(),moved);
      if(!desktop)await click(p.getByRole("button",{name:"Tools",exact:true}));
      await click(p.getByRole("button",{name:"Reset Positions"}));
      assert.deepEqual(await coord(),orig);assert.equal(await p.locator(".lineup-marker-selected").count(),11);
      await click(p.getByRole("button",{name:"Clear Players"}));assert.equal(await p.locator(".lineup-marker-selected").count(),0);
      console.log("PASS workspace",width,height,JSON.stringify(geom));
    }finally{await ctx.close();}
  }
}
