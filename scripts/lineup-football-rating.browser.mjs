// Run against a local production build made with the fixture URL/key below.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import sharp from "sharp";
import { ADMIN_SESSION_COOKIE, createAdminSessionValue } from "../src/lib/admin-auth.ts";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { fixtureId, ratingRow } from "./lib/football-rating-test-support.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const output = process.env.KSW_QA_OUTPUT;
const before = process.argv.includes("--before");
if (output) mkdirSync(output, { recursive: true });
const fixtureOrigin = "http://127.0.0.1:49517";
process.env.KSW_ADMIN_SESSION_SECRET = randomUUID();
process.env.KSW_MEMBER_ACCESS_ENABLED = "true";
process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-only";
const admin = await createAdminSessionValue();
const linked = randomBytes(32).toString("hex");
let rosterReads = 0;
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
  if (url.pathname === "/rest/v1/rpc/club_access_tactical") {
    const body = init?.body ? JSON.parse(init.body) : await input.json();
    return Response.json(body.p_digest === createHash("sha256").update(linked).digest("hex"));
  }
  assert.equal(init?.method ?? input?.method ?? "GET", "GET");
  const eligible = members.filter(m => m.is_active && m.lineup_enabled);
  if (large) for (let i=7; i<=40; i++) eligible.push({ ...members[2], id: fixtureId(i), shirt_number: i, photo_url: i === 40 ? "/globe.svg" : null, nickname: i===7 ? "ผู้เล่นทดสอบชื่อยาวเป็นพิเศษ" : "Studio " + i });
  const table = url.pathname.split("/").pop();
  const ratings = [ratingRow("player", fixtureId(1)), ratingRow("goalkeeper", fixtureId(2))];
  if (table === "club_members") rosterReads++;
  const joined = table === "club_members" && url.searchParams.get("select")?.includes("rating:");
  if (ratingError && (joined || table === "club_member_football_ratings")) {
    return Response.json({message:"fixture unavailable"}, {status:400});
  }
  const rows = joined ? eligible.map(member => ({
    ...member, rating:ratings.find(r => r.member_id === member.id) ?? null,
  })) : table === "club_members" ? eligible : table === "teams" ? [team] :
    table === "club_member_football_ratings" ? ratings : [];
  return Response.json(rows);
};
const app = require("next")({dir:root, dev:false, hostname:"127.0.0.1"});
await app.prepare();
const server = createServer(app.getRequestHandler());
await new Promise((resolve,reject) => { server.once("error",reject);server.listen(0,"127.0.0.1",resolve); });
const base = `http://127.0.0.1:${server.address().port}`;
async function isolate(context, locale = "en") {
  await context.addCookies([
    {url:base, name:ADMIN_SESSION_COOKIE, value:admin, httpOnly:true},
    {url:base, name:"ksw-public-language", value:locale},
  ]);
  context.setDefaultTimeout(6500);
  await context.route("**/*",route=>{
    const u=new URL(route.request().url());
    if(u.origin!==base)return route.abort();
    if(u.pathname==="/api/analytics/events")return route.fulfill({status:204});
    if(u.searchParams.has("_rsc"))return route.fulfill({status:204});
    return route.continue();
  });
}
const visit = page => page.goto(base + "/lineup-builder", {waitUntil:"networkidle"});
const pickerFor = (page,width,slot) => page.getByRole(width>=1024?"region":"dialog", {name:width>=1024?"Players":"Player picker",exact:true})
  .filter({has:page.getByRole("heading",{name:new RegExp("Select Player for [0-9]+ · "+slot)})});
let browser;
try {
  browser = await chromium.launch({ headless: true, args: ["--disable-background-networking","--disable-sync","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"], channel: process.env.KSW_BROWSER_CHANNEL || "chrome" });
  if (!before) {
    await verifyAccess();
    if (!process.argv.includes("--workspace-only")) await verifyRatings(browser);
  }
  large = true;
  if (!before) await verifyPicker(browser);
  await verifyWorkspace(browser);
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

async function verifyAccess() {
  for (const [cookie, allowed] of [
    ["",false],["ksw-member-session="+randomBytes(32).toString("hex"),false],
    ["ksw-member-session="+linked,true],[ADMIN_SESSION_COOKIE+"="+admin,true],
  ]) {
    const previous = rosterReads;
    const response = await nativeFetch(base+"/lineup-builder", {headers:{cookie},redirect:"manual"});
    assert.match(response.headers.get("cache-control"),/no-store/);
    const html = await response.text();
    assert.equal(response.status,allowed ? 200 : 307);
    assert.equal(html.includes("lineup-premium-pitch"),allowed);
    assert.equal(rosterReads > previous,allowed);
    if (!allowed) assert.match(response.headers.get("location"),/\/member\?step=tactical/);
  }
  console.log("PASS protected Studio: guest/denied before roster, linked member and admin allowed (mock RPC)");
}

async function verifyRatings(browser) {
  for (const [width, touch] of [[375, true], [768, true], [1440, false], [768, false], [1440, true]]) {
    const context = await browser.newContext({ viewport: { width, height: 950 }, hasTouch: touch, reducedMotion: "reduce" });
    await isolate(context);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error" && message.text() !== "public lineup football ratings unavailable") errors.push(message.text()); });
    await visit(page);
    const marker = page.getByRole("button", { name: "Select player for 1 · GK · Goalkeeper", exact: true });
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
      const guide = picker.getByRole("button", { name: "Show position guide" });
      await guide.tap();
      assert.equal(await picker.getByRole("button", { name: "Hide position guide" }).getAttribute("aria-expanded"), "true");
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
      await page.mouse.move(10, 10);
      await preview.waitFor({ state: "detached" });
      await row("NoRating").hover();
      await row("Alpha").focus();
      await preview.waitFor({ state: "visible" });
      await preview.hover();
      await preview.getByRole("button", { name: "Close football rating" }).focus();
      await page.mouse.move(10, 10);
      await page.waitForTimeout(300);
      assert.ok(await preview.isVisible(), "Mouse leave preserves keyboard focus inside the Rating Card");
      await page.keyboard.press("Escape");
      await preview.waitFor({ state: "detached" });
      assert.ok(await picker.isVisible(), "Escape dismisses Rating, not the picker underneath");
      assert.ok(await row("Alpha").evaluate((element) => element === document.activeElement));
    } else {
      await picker.getByRole("button", { name: "View football rating for ทนายAlpha", exact: true }).tap();
      const info = page.locator('[data-lineup-rating-overlay="info"]');
      await info.waitFor({ state: "visible" });
      await assertCard(info, "Player");
      await assertFits(page, info);
      assert.equal(await page.locator(".lineup-marker-selected").count(), 0);
      await info.getByRole("button", { name: "Close football rating" }).tap();
      await info.waitFor({ state: "detached" });
      assert.ok(await picker.isVisible());
      await picker.getByRole("button", { name: "View football rating for Keeper", exact: true }).tap();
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
      await sheet.getByRole("button", { name: "Change player" }).tap();
      await picker.waitFor({ state: "visible" });
      await row("Keeper").tap();
      await marker.tap();
      await assertCard(sheet, "Goalkeeper");
      await sheet.getByRole("button", { name: "Remove from position" }).tap();
    }
    assert.equal(await page.locator(".lineup-marker-selected").count(), 0);
    await click(marker);
    await click(row("NoRating"));
    if (touch) {
      await marker.tap();
      const sheet = page.locator('[data-lineup-rating-overlay="actions"]');
      await sheet.getByText("No football rating yet", { exact: true }).waitFor();
      assert.equal(await sheet.locator("svg[data-rating-radar], dd").count(), 0);
      assert.doesNotMatch(await sheet.innerText(), /OVR/);
      await sheet.getByRole("button", { name: "Change player" }).tap();
      await picker.getByRole("button", { name: "Cancel", exact: true }).tap();
      assert.equal(await page.locator(".lineup-marker-selected").count(), 1);
      await marker.tap();
      await sheet.getByRole("button", { name: "Remove from position" }).tap();
    } else {
      await marker.hover();
      assert.equal(await page.locator("[data-lineup-rating-overlay]").count(), 0);
      await marker.click();
      await picker.getByRole("button", { name: "Clear Position", exact: true }).click();
    }
    await click(marker);
    await click(row("Alpha"));
    await click(page.getByRole("button", { name: "Select player for 3 · LB · Left back", exact: true }));
    const otherPicker = pickerFor(page,width,"LB");
    assert.ok(await otherPicker.getByRole("button", { name: /^#1 Alpha/ }).isDisabled());
    await click(otherPicker.getByRole("button", { name: "Cancel", exact: true }));
    await click(page.getByRole("switch",{name:"Move Positions"}));
    const movable = page.getByRole("button", { name: "Move 1 · GK · Goalkeeper marker", exact: true });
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
    assert.equal(await page.getByRole("alertdialog").count(), 0);
    assert.equal(await page.locator(".lineup-marker-selected").count(), 1);
    await click(page.getByRole("button",{name:/Restore 4-3-3/}));
    assert.notEqual(await movable.locator("..").getAttribute("style"), before);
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
  const hybridMarker = hybridPage.getByRole("button", { name: "Select player for 1 · GK · Goalkeeper", exact: true });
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
  await hybridSheet.getByRole("button", { name: "Close", exact: true }).tap();
  await hybridMarker.hover();
  await hybridPage.locator('[data-lineup-rating-overlay="preview"]').waitFor({ state: "visible" });
  await hybridMarker.click();
  await hybridPage.getByRole("heading", { name: /Select Player for 1 · GK/ }).waitFor();
  assert.equal(await hybridPage.locator('[data-lineup-rating-overlay="actions"]').count(), 0);
  await hybrid.close();
  console.log("PASS hybrid tablet: touch and attached mouse switch interaction without reload; modal focus retained");

  const failureContext = await browser.newContext({ viewport: { width: 375, height: 950 }, hasTouch: true });
  await isolate(failureContext);
  const failurePage = await failureContext.newPage();
  ratingError = true;
  await visit(failurePage);
  await failurePage.getByRole("button", { name: "Select player for 1 · GK · Goalkeeper", exact: true }).tap();
  assert.equal(await failurePage.getByRole("button", { name: /^View football rating for/ }).count(), 0);
  await failurePage.getByRole("button", { name: /^#1 Alpha/ }).tap();
  assert.equal(await failurePage.locator(".lineup-marker-selected").count(), 1);
  assert.deepEqual(members,snapshot);
  await failureContext.close();
  console.log("PASS Rating query failure: real page still renders eligible players and supports selection");
  ratingError = false;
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

async function verifyPicker(browser) {
  for (const [width, touch, locale] of [
    [320,true,"th"], [390,true,"zh-Hans"], [1280,false,"en"], [1440,true,"th"],
  ]) {
    const desktop = width >= 1024;
    const ctx = await browser.newContext({viewport:{width,height:desktop ? 720 : 844},hasTouch:touch,reducedMotion:"reduce"});
    await isolate(ctx,locale);
    try {
      const p = await ctx.newPage();
      await visit(p);
      const click = target => touch ? target.tap() : target.click();
      const marker = i => p.locator("#studio-marker-"+i);
      const row = i => p.locator("#studio-row-"+i);
      const search = p.getByRole("searchbox");
      const matches = p.locator(".lineup-picker-scroll > div > button:first-child");
      const focused = async target => {
        await target.waitFor();
        assert(await target.evaluate(el => el === document.activeElement));
      };
      const copy = {
        th:["เซ็นเตอร์แบ็ก","ย้ายตำแหน่ง","ค้นหาชื่อหรือเบอร์เสื้อ","ไม่พบผู้เล่นที่ตรงกับคำค้น","ชุดเริ่มเกม"],
        en:["Centre back","Move Positions","Search name or shirt number","No matching players","Starting XI"],
        "zh-Hans":["中后卫","移动位置","搜索姓名或球衣号码","没有匹配的球员","首发"],
      }[locale];
      const [centreBack, move, placeholder, empty, starters] = copy;
      assert.equal(await p.locator("html").getAttribute("lang"),locale);
      assert((await p.locator("main header").innerText()).includes(starters));
      const mode = p.getByRole("switch",{name:move,exact:true});
      assert(!await mode.isChecked());
      assert((await marker(3).getAttribute("aria-label")).includes(centreBack));
      const target = desktop ? row(3) : marker(3);
      assert((await mode.boundingBox()).height>=44);
      if (touch) await click(target);
      else await target.press("Enter");
      await search.waitFor();
      assert.equal(await search.getAttribute("placeholder"),placeholder);
      assert((await p.locator("h3:visible").first().innerText()).includes(centreBack));
      if(desktop) await focused(search);
      if(width===320) {
        await p.setViewportSize({width,height:450});
        await search.focus();
        await assertFits(p,search);
        await matches.last().scrollIntoViewIfNeeded();
        await assertFits(p,matches.last());
        await p.setViewportSize({width,height:844});
      }
      await search.fill("no name here");
      assert.equal(await matches.count(),0);
      await p.getByText(empty,{exact:true}).waitFor();
      await search.fill("ทนายaLpHa");
      assert.equal(await matches.count(),1);
      await search.fill(" #12 ");
      assert.equal(await matches.count(),1);
      assert.match(await matches.first().innerText(),/Studio 12/);
      await search.fill("NoRating");
      if(touch)await click(matches.first());else await matches.first().press("Enter");
      await focused(target);
      assert.equal(await marker(3).getAttribute("aria-describedby"),"studio-player-3");
      assert.equal(await marker(2).getAttribute("aria-describedby"),null);
      if(desktop){
        await click(row(3));
        assert.equal(await search.inputValue(),"");
        await search.fill("3");
        assert.match(await matches.first().textContent(),/Current|ปัจจุบัน/);
        await search.fill("40");
        assert.equal(await matches.count(),1);
        await click(matches.first());
        await focused(row(3));
        assert.match(await row(3).innerText(),/Studio 40/);
        await marker(3).locator("img").evaluate(img=>img.decode());
        assert.match(await marker(3).locator("..").innerText(),/#40/);
      }
      await marker(2).press("Enter");
      assert.equal(await search.inputValue(),"");
      await search.fill(desktop ? "#40" : "#3");
      assert(await matches.first().isDisabled());
      if (desktop) {
        await click(marker(1));
        assert.equal(await search.inputValue(),"");
        await search.fill("studio");
        assert.equal(await matches.count(),33);
      }
      await p.keyboard.press("Escape");
      await search.waitFor({state:"hidden"});
      await focused(marker(desktop?1:2));
      assert.equal(await p.locator(".lineup-marker-selected").count(),1);
      const formation=p.locator("main select").nth(1);
      const undo=p.locator("main section").first().locator('button[title]');
      await formation.selectOption("4-4-2");
      assert.equal(await p.getByRole("alertdialog").count(),0);
      assert.equal(await p.locator(".lineup-marker-selected").count(),1);
      assert.equal(await marker(3).getAttribute("aria-describedby"),"studio-player-3");
      await click(undo);
      assert.equal(await formation.inputValue(),"4-3-3");
      await focused(formation);
      await formation.selectOption("4-2-3-1");
      await click(marker(2));
      await search.fill(desktop ? "#40" : "#3");
      const transfer=p.locator(".lineup-picker-scroll button:enabled").first();
      const doTransfer = async () => {
        assert((await transfer.innerText()).includes("4 CB"));
        assert((await transfer.innerText()).includes("5 CB"));
        if(touch) await transfer.tap();else await transfer.press("Enter");
      };
      await doTransfer();
      await focused(marker(2));
      assert.equal(await marker(3).getAttribute("aria-describedby"),null);
      assert.equal(await p.locator(".lineup-marker-selected").count(),1);
      assert.equal(await undo.count(),0);
      await click(marker(3));
      await search.fill("#7");
      await click(matches.first());
      await formation.selectOption("4-3-3");
      await click(mode);
      assert(await mode.isChecked());
      assert.equal(await undo.count(),1);
      const moving=marker(3), old=await moving.locator("..").getAttribute("style");
      await moving.scrollIntoViewIfNeeded();
      const box=await moving.boundingBox(), x=box.x+box.width/2, y=box.y+box.height/2;
      if(touch) {
        const session=await ctx.newCDPSession(p);
        try {
          await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
          await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+42,y:y-25}]});
          await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        } finally { await session.detach(); }
      } else {
        await p.mouse.move(x,y);await p.mouse.down();
        await p.mouse.move(x+42,y-25,{steps:5});await p.mouse.up();
      }
      assert.notEqual(await moving.locator("..").getAttribute("style"),old);
      assert.equal(await undo.count(),0);
      assert.equal(await search.count(),0);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log("PASS",width,locale,"slot identity, search, duplicate, focus and",touch?"touch":"mouse","drag");
    } finally { await ctx.close(); }
  }
}

async function verifyWorkspace(browser) {
  for (const [width,height] of [[1280,720],[1440,900],[768,1024],[390,844],[320,740],[1100,530]]) {
    const desktop=width>=1024, short=height<600;
    const ctx=await browser.newContext({viewport:{width,height},hasTouch:!desktop,reducedMotion:"reduce"});
    await isolate(ctx,"th");
    try {
      const p=await ctx.newPage();
      await visit(p);
      const pitch=p.locator(".lineup-premium-pitch"), markers=p.locator(".lineup-marker");
      const pos=()=>pitch.boundingBox();
      async function pic(stage) {
        if (!output || ![320,390,768,1280,1440].includes(width)) return;
        if (stage!=="populated" && ![390,1280].includes(width) &&
            !["dense","diamond","swap"].includes(stage)) return;
        await p.mouse.move(0,0);
        const screen=await p.screenshot({animations:"disabled"});
        await sharp(screen).webp({quality:86}).toFile(join(output,`${before?"before":"after"}-${width}-${stage}.webp`));
      }
      await p.evaluate(()=>document.fonts.ready);
      const initial=await pos();assert.equal(await markers.count(),11);
      await pic("empty");
      if (!before) {
        const all=p.locator("main select").nth(1);
        const options=await all.locator("option").allTextContents();
        if(width===320 || width===1280) {
          for(const formation of options) {
            await all.selectOption(formation);
            assert.equal(await p.locator("dialog[open]").count(),0);
            assert.equal(await markers.count(),11);
            assert.equal(await all.inputValue(),formation);
          }
          await all.selectOption("4-3-3");
          console.log("PASS empty formations",width,options.length);
        }
      }
      const coord=() => markers.first().locator("..").evaluate(el=>[getComputedStyle(el).left,getComputedStyle(el).top]);
      const orig=await coord();
      assert(Math.abs(initial.width/initial.height-.75)<.004);
      if(desktop&&!short){
        const previous = width === 1280 ? [379.80,506.39] : [514.80,686.39];
        assert(initial.width > previous[0] && initial.height > previous[1]);
        assert(initial.y+initial.height<=height);
        const control=await p.getByRole("button",{name:"ล้างรายชื่อ"}).boundingBox();
        const setup=await p.getByRole("region",{name:"ตั้งค่าการแข่งขัน"}).boundingBox();
        assert(control.y+control.height<=Math.min(height,setup.y+setup.height));
      }
      assert.equal(await p.evaluate(()=>window.scrollY),0);
      await p.getByRole("combobox",{name:"คู่แข่ง"}).selectOption("away");
      assert.deepEqual(await pos(),initial);
      const click=target=>desktop?target.click():target.tap();
      for(let i=0;i<11;i++){
        await click(markers.nth(i));
        if(i===0) {
          await pic("picker");
          if(!before && (width===390 || width===1280)){
            const search=p.getByRole("searchbox");
            await search.fill("Studio 1");
            assert.equal(await p.locator(".lineup-picker-scroll > div").count(),10);
            await pic("search");
            await click(p.getByRole("button",{name:"ล้างคำค้นผู้เล่น"}));
          }
        }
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
      if (!before && !short) assert(geom.y+geom.height<=height);
      if(before) {
        console.log("Baseline",width,height,JSON.stringify(geom));
        continue;
      }
      const opener=p.getByRole("button",{name:"คู่มือแผนการเล่น",exact:true});
      const formation=p.locator("main select").nth(1);
      const undo=p.getByRole("button",{name:/กลับไปแผน/});
      const names=()=>p.locator('[id^="studio-player-"]').allTextContents();
      const allNames=await names();
      assert.equal(new Set(allNames).size,11);
      const middle = await markers.evaluateAll(items => items.slice(5,8).map(b=>b.getAttribute("aria-label")));
      assert.equal(new Set(middle).size,3);
      assert(middle.every(name=>name.includes("CM")&&name.includes("กองกลาง")));
      const verifyBadges=async()=>{
        const result=await pitch.evaluate(el=>{
          const bounds=el.getBoundingClientRect();
          const markers=[...el.querySelectorAll(".lineup-marker")];
          const labels=markers.map(btn=>btn.nextElementSibling.getBoundingClientRect());
          return markers.map((btn,i)=>{
            const hit=btn.getBoundingClientRect();
            const badge=btn.querySelector(":scope > span[aria-hidden]");
            const b=badge.getBoundingClientRect();
            const overlaps=labels.some((l,j)=>i!==j && l.left<b.right && b.left<l.right && l.top<b.bottom && b.top<l.bottom);
            return {n:Number(badge.innerText),overlaps,ok:!overlaps&&hit.width>=44&&hit.height>=44&&
              b.top>=bounds.top&&b.bottom<=bounds.bottom&&b.left>=bounds.left&&b.right<=bounds.right&&
              badge.scrollWidth<=badge.clientWidth&&parseFloat(getComputedStyle(badge).fontSize)>=11};
          });
        });
        assert(result.every(b=>b.ok),width+" "+await formation.inputValue()+" "+JSON.stringify(result));
        assert.deepEqual(result.map(x=>x.n).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8,9,10,11]);
      };
      await verifyBadges();
      if(width===320||width===1280){
        for (const name of await formation.locator("option").allTextContents()){
          await formation.selectOption(name);
          await verifyBadges();
          assert.deepEqual((await names()).sort(),[...allNames].sort());
          if(name==="3-6-1"&&width===320)await pic("dense");
          if(name==="4-1-2-1-2"&&width===320)await pic("diamond");
        }
        await formation.selectOption("4-3-3");
        console.log("PASS filled formations and badges",width);
      }
      if(width===390||width===768||width===1440||width===1100) {
        const target=desktop?p.locator("#studio-row-3"):markers.nth(3);
        await click(target);
        if(!desktop)await click(p.getByRole("button",{name:"เปลี่ยนผู้เล่น",exact:true}));
        await p.getByRole("searchbox").fill("#3");
        const swap=p.getByRole("button",{name:/สลับ 5 · CB .* กับ 4 · CB/});
        await swap.waitFor();
        await pic("swap");
        assert((await swap.boundingBox()).height>=44);
        if(desktop)await swap.press("Enter");else await swap.tap();
        assert(await target.evaluate(el=>document.activeElement===el));
        const swapped=[...allNames];
        [swapped[2],swapped[3]]=[swapped[3],swapped[2]];
        assert.deepEqual(await names(),swapped);
      }
      const guide=p.getByRole("dialog",{name:"คู่มือแผนการเล่น",exact:true});
      async function readGuide(stage){
        // Ensure the sticky navigation isn't covering the opener in the short window.
        await opener.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
        await opener.click({trial:true});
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
        if(stage)await p.keyboard.press("Escape");else await click(guide.getByRole("button",{name:"ปิดแผง"}));
        await guide.waitFor({state:"detached"});
        assert(await opener.evaluate(el=>el===document.activeElement));
        assert.equal(await p.evaluate(()=>scrollY),before);
      }
      if(desktop){
        const panel=p.locator("main aside");
        await markers.first().click();await markers.last().click();
        assert.equal(await p.locator(".lineup-picker-scroll").count(),1);assert.equal(await p.locator("dialog[open]").count(),0);
        assert.equal(await panel.locator(".lineup-picker-scroll").evaluate(el=>el.scrollHeight>el.clientHeight),true);
        await p.mouse.move(0,0);
        const list=panel.locator(".lineup-picker-scroll");
        const scroll=await list.evaluate(el=>el.scrollTop=60);
        await readGuide("guide");
        assert.equal(await list.evaluate(el=>el.scrollTop),scroll);
        if(!short){assert.deepEqual(await pos(),initial);assert.equal(await p.evaluate(()=>window.scrollY),0);}
        if(width===1280){
          await p.setViewportSize({width:390,height:844});
          await p.getByRole("dialog",{name:"เลือกผู้เล่น"}).waitFor();assert.equal(await p.locator(".lineup-picker-scroll").count(),1);
          await p.setViewportSize({width,height});await panel.getByRole("heading",{name:/เลือกผู้เล่นตำแหน่ง/}).waitFor();
          assert.equal(await p.locator(".lineup-marker-selected").count(),11);
        }
        await p.keyboard.press("Escape");
      }else{
        await readGuide("guide");
      }
      const tools=p.getByRole("button",{name:"เครื่องมือ",exact:true});
      const panelClose=p.getByRole("button",{name:"ปิดแผง"});
      const mode=p.getByRole("switch",{name:"ย้ายตำแหน่ง",exact:true});
      const changeMode=async value=>{
        await click(mode);
        assert.equal(await mode.isChecked(),value);
        assert.equal(await mode.locator("i").evaluate(el=>getComputedStyle(el).backgroundColor),value?"rgb(21, 113, 76)":"rgb(103, 119, 132)");
      };
      const zones=p.getByRole("switch",{name:"โซนแท็กติก"});
      const legend=p.locator("main details");
      const clear=p.getByRole("button",{name:"ล้างรายชื่อ",exact:true});
      const confirm=p.getByRole("alertdialog");
      const count=async n=>assert.equal(await p.locator(".lineup-marker-selected").count(),n);
      assert(!await mode.isChecked());
      if(!desktop) await click(tools);
      assert.equal(await legend.getAttribute("open"),null);
      await click(legend.locator("summary"));
      assert.equal(await legend.locator("li:visible").count(),7);
      await click(legend.locator("summary"));
      const overlay=pitch.getByText("เกมรับ",{exact:true});
      for (const on of [true,false,true]) {
        if (on!==(await zones.isChecked())) await click(zones);
        assert.equal(await zones.isChecked(),on);
        assert.equal(await overlay.count(),Number(on));
        assert.equal(await zones.locator("i").evaluate(el=>getComputedStyle(el).backgroundColor),on?"rgb(21, 113, 76)":"rgb(103, 119, 132)");
        if (width===390&&!on)await pic("tools");
      }
      if(!desktop)await click(panelClose);
      await changeMode(true);
      if(desktop)assert.equal(await p.locator("main aside ol button:disabled").count(),11);
      await pic("move");
      const gk=markers.first();
      await click(gk);
      assert.equal(await p.locator(".lineup-picker-scroll,[data-lineup-rating-overlay]").count(),0);
      await gk.focus();
      await p.keyboard.press("ArrowUp");
      assert.notDeepEqual(await coord(),orig);
      const b=await gk.boundingBox();
      await gk.dispatchEvent("pointerdown",{pointerType:desktop?"mouse":"touch",clientX:b.x+10,clientY:b.y+10});
      assert(await opener.isDisabled());
      await p.evaluate(()=>{document.dispatchEvent(new PointerEvent("pointermove",{clientX:-100,clientY:-100,bubbles:true}));document.dispatchEvent(new PointerEvent("pointerup",{bubbles:true}));});
      const moved=await coord();assert.notDeepEqual(moved,orig);
      assert.match(await gk.locator("..").getAttribute("style"),/ 5%/);
      assert(await opener.isEnabled());await readGuide();assert.deepEqual(await coord(),moved);
      await p.locator("main select").first().selectOption("");
      await count(11);assert.deepEqual(await coord(),moved);
      const full=await names();
      await formation.selectOption("4-4-2");
      assert.equal(await confirm.count(),0);
      assert.equal(await formation.inputValue(),"4-4-2");
      assert.deepEqual((await names()).sort(),[...full].sort());
      await pic("remap");
      assert.equal(await formation.inputValue(),"4-4-2");
      assert(await undo.isVisible());
      assert.match(await p.locator("#studio-instruction").innerText(),/คงรายชื่อ/);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
      assert((await undo.boundingBox()).height>=44);
      assert((await mode.boundingBox()).height>=44);
      await p.locator("main select").first().selectOption("away");
      if(!desktop)await click(tools);
      await click(zones);
      if(!desktop)await click(panelClose);
      await click(undo);
      assert.equal(await formation.inputValue(),"4-3-3");
      assert.equal(await p.locator("main select").first().inputValue(),"away");
      assert(await mode.isChecked());
      assert.deepEqual(await names(),full);
      await count(11);assert.deepEqual(await coord(),moved);
      assert.equal(await undo.count(),0);
      if(!desktop)await click(tools);
      assert(!await zones.isChecked());
      await click(zones);
      await click(p.getByRole("button",{name:"คืนตำแหน่งเดิม"}));
      assert.deepEqual(await coord(),orig);await count(11);
      await click(clear);
      await pic("clear");
      await click(confirm.getByRole("button",{name:"ยกเลิก"}));
      await count(11);
      if(!desktop)await click(panelClose);
      await gk.press("ArrowUp");
      const custom=await coord();
      assert.notDeepEqual(custom,orig);
      if(!desktop)await click(tools);
      await click(clear);
      await click(confirm.getByRole("button",{name:"ล้างรายชื่อ"}));
      await count(0);assert.deepEqual(await coord(),custom);
      assert(await clear.isDisabled());
      if(!desktop)await click(panelClose);
      await formation.selectOption("4-4-2");
      assert.equal(await confirm.count(),0);
      assert.equal(await formation.inputValue(),"4-4-2");assert.equal(await markers.count(),11);
      await formation.selectOption("4-3-3");
      assert.equal(await confirm.count(),0);assert.deepEqual(await coord(),orig);
      await changeMode(false);
      assert.equal(await undo.count(),1);
      await click(markers.first());
      await click(p.locator(".lineup-picker-scroll > div > button").first());
      assert.equal(await undo.count(),0);
      console.log("PASS workspace",width,height,JSON.stringify(geom));
    }finally{await ctx.close();}
  }
}
