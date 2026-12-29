// Run against a local production build made with the fixture URL/key below.
import { verifyCupRules } from "./lib/studio-rules.browser.mjs";
import { opponentFixture, verifyOpponentPicker } from "./lib/tactical-opponents.browser.mjs";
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
const { chromium, webkit } = require(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const output = process.env.KSW_QA_OUTPUT;
const before = process.argv.includes("--before");
if (output) mkdirSync(output, { recursive: true });
const fixtureOrigin = "http://127.0.0.1:49517";
process.env.KSW_ADMIN_SESSION_SECRET = randomUUID();
process.env.KSW_MEMBER_ACCESS_ENABLED = "true";
process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-service-only";
const mobileDrag = process.argv.includes("--mobile-drag");
const opponentsOnly = process.argv.includes("--opponents-only");
const opponents = opponentFixture();
const admin = await createAdminSessionValue();
const linked = randomBytes(32).toString("hex");
let rosterReads = 0;
process.env.NEXT_PUBLIC_SUPABASE_URL = fixtureOrigin;
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-only";
process.env.NEXT_TELEMETRY_DISABLED = "1";
const members = ["Alpha", "Keeper", "NoRating", "Backup", "Inactive", "Disabled"].map((nickname, i) => ({
  id: fixtureId(i+1), nickname, photo_url: mobileDrag && i === 0 ? "/team-logos/ksw-lc.png" : null, membership_type: i===1 ? "extraordinary" : "ordinary",
  shirt_number: i+1, birth_year_be: i===3 ? null : Number(new Intl.DateTimeFormat("en",{year:"numeric",timeZone:"Asia/Bangkok"}).format())+543-(30+i*10), is_active: i!==4, lineup_enabled: i!==5,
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
  const eligible = members.filter(m => m.is_active && (!url.searchParams.has("lineup_enabled") || m.lineup_enabled));
  if (large) for (let i=7; i<=40; i++) eligible.push({ ...members[2], id: fixtureId(i), shirt_number: i, photo_url: i === 40 ? "/globe.svg" : null, nickname: i===7 ? "ผู้เล่นทดสอบชื่อยาวเป็นพิเศษ" : "Studio " + i });
  const table = url.pathname.split("/").pop();
  if (opponentsOnly && (table === "teams" || table === "team_admin_classifications")) {
    return opponents.respond(url, new Headers(init?.headers ?? input.headers));
  }
  if (table === "team_admin_classifications") return Response.json([], { headers: { "Content-Range": "*/0" } });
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
  return Response.json(rows,{headers:{"Content-Range":"*/"+rows.length}});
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

// Native input exercises pointer capture, compatibility clicks and touch cancellation.
async function gesture(page, target, touch, dx, dy, { during, cancel = false } = {}) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  const x = box.x + box.width / 2 + 6, y = box.y + box.height / 2 - 5;
  if (touch) {
    const session = await page.context().newCDPSession(page);
    const send = (type, touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints });
    try {
      await send("touchStart", [{ x, y }]);
      await send("touchMove", [{ x: x + dx, y: y + dy }]);
      await during?.();
      await send(cancel ? "touchCancel" : "touchEnd", []);
    } finally { await session.detach(); }
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    try {
      await page.mouse.move(x + dx, y + dy, { steps: 3 });
      await during?.();
    } finally { await page.mouse.up(); }
  }
}
let browser;
try {
  browser = await chromium.launch({ headless: true, args: ["--disable-background-networking","--disable-sync","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"], channel: process.env.KSW_BROWSER_CHANNEL || "chrome" });
  if (process.argv.includes("--cup-rules")) {
    await verifyCupRules({ browser, isolate, visit, members, output, gesture });
  } else if (process.argv.includes("--age-reference")) {
    await verifyReferenceYear(browser);
  } else if (process.argv.includes("--pitch-only")) {
    await verifyPitch(browser);
  } else if (process.argv.includes("--layout-only")) {
    large = true;
    await verifyWorkspace(browser);
  } else if (process.argv.includes("--controls-only")) {
    await verifyControls(browser);
  } else if (mobileDrag) {
    for (const width of [390, 768]) await verifyMobileDrag(browser, width);
    const wk = await webkit.launch();
    try { await verifyMobileDrag(wk, 390); } finally { await wk.close(); }
  } else if (process.argv.includes("--ratings-only")) {
    await verifyRatings(browser);
  } else if (opponentsOnly) {
    await opponents.checkPayloads(async headers => {
      const previous = rosterReads;
      const response = await nativeFetch(base+"/lineup-builder", { headers, redirect: "manual" });
      assert.match(response.headers.get("cache-control"), /no-store/);
      const body = await response.text();
      return { body, status: response.status, rosterRead: rosterReads > previous };
    }, "ksw-member-session="+linked, ADMIN_SESSION_COOKIE+"="+admin);
    await verifyOpponentPicker({ browser, opponents, isolate, visit, output });
  } else {
    const gesturesOnly = process.argv.includes("--gestures-only");
    if (!before && !gesturesOnly) {
      await verifyAccess();
      if (!process.argv.includes("--workspace-only")) await verifyRatings(browser);
    }
    large = true;
    if (!before) await verifyGestures(browser);
    if (!gesturesOnly) {
      if (!before) await verifyPicker(browser);
      await verifyWorkspace(browser);
    }
  }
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

async function chooseOpponent(page, away) {
  if (before) return page.locator("main select").first().selectOption(away ? "away" : "");
  await page.getByRole("button", { name: "คู่แข่ง", exact: true }).click();
  await page.getByRole("option", { name: away ? /AWY/ : "ไม่มีคู่แข่ง" }).click();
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
      "#1 Alpha · Age 30", "#2 Keeper · Age 40", "#3 NoRating · Age 50", "#4 Backup · Age -",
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
    const before = await marker.locator("..").getAttribute("style");
    await gesture(page, marker, touch, 30, -30);
    assert.notEqual(await marker.locator("..").getAttribute("style"), before);
    assert.equal(await picker.count(), 0);
    assert.equal(await page.locator("[data-lineup-rating-overlay]").count(), 0);
    await page.getByRole("combobox", { name: /^Formation/ }).selectOption("4-4-2");
    assert.equal(await page.getByRole("alertdialog").count(), 0);
    assert.equal(await page.locator(".lineup-marker-selected").count(), 1);
    await click(page.getByRole("button",{name:/Restore 4-3-3/}));
    assert.notEqual(await marker.locator("..").getAttribute("style"), before);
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
      const instruction=p.locator("#studio-instruction");
      assert.match(await instruction.innerText(),/แตะ|คลิก|Click|点按/);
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
      assert.equal(await marker(3).getAttribute("aria-describedby"),"studio-player-3 studio-instruction");
      assert.equal(await marker(2).getAttribute("aria-describedby"),"studio-instruction");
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
      const formation=p.locator("main select:not(#studio-age-year)").last();
      const undo=p.locator("main section").first().locator('button[title]');
      await formation.selectOption("4-4-2");
      assert.equal(await p.getByRole("alertdialog").count(),0);
      assert.equal(await p.locator(".lineup-marker-selected").count(),1);
      assert.equal(await marker(3).getAttribute("aria-describedby"),"studio-player-3 studio-instruction");
      await click(undo);
      assert.equal(await formation.inputValue(),"4-3-3");
      await focused(formation);
      await formation.selectOption("4-2-3-1");
      await click(marker(2));
      await search.fill(desktop ? "#40" : "#3");
      const transfer=p.locator(".lineup-picker-scroll button:enabled").first();
      const doTransfer = async () => {
        assert.match(await transfer.textContent(), /4 CB.*5 CB/);
        if(touch) await transfer.tap();else await transfer.press("Enter");
      };
      await doTransfer();
      await focused(marker(2));
      assert.equal(await marker(3).getAttribute("aria-describedby"),"studio-instruction");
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
      assert.match(await instruction.innerText(),/ลาก|Drag to move|拖动/);
      assert.match(await instruction.innerText(),/เลือกหรือเปลี่ยน|Click to pick or change|选择或更换/);
      await gesture(p,moving,touch,42,-25);
      assert.notEqual(await moving.locator("..").getAttribute("style"),old);
      assert.equal(await undo.count(),0);
      assert.equal(await search.count(),0);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log("PASS",width,locale,"slot identity, search, duplicate, focus and",touch?"touch":"mouse","drag");
    } finally { await ctx.close(); }
  }
}

// CDP drives the browser's touch pipeline. WebKit exposes tap but not swipe
// through Playwright, so replay a touch-only stream there, not a mouse drag.
async function dragTouch(page, marker, dx, dy, chromiumInput) {
  const { x, y } = await marker.evaluate(button => {
    button.scrollIntoView({ block: "center", behavior: "instant" });
    const r = button.querySelector(".lineup-marker-circle").getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  const scroll = await page.evaluate(() => scrollY);
  if (chromiumInput) {
    await marker.evaluate(button => {
      // Lose capture while still below the drag threshold, without lifting.
      delete button.dataset.lost;
      button.addEventListener("gotpointercapture", event => {
        event.target.releasePointerCapture(event.pointerId);
      }, { once: true });
      button.addEventListener("lostpointercapture", () => button.dataset.lost = "yes", { once: true });
    });
    const session = await page.context().newCDPSession(page);
    const send = (type, touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints });
    try {
      await send("touchStart", [{ x, y }]);
      for (const distance of [2, 5]) {
        await send("touchMove", [{ x: x + distance, y }]);
        await page.waitForTimeout(32);
      }
      await page.locator('#studio-marker-6[data-lost="yes"]').waitFor();
      assert.equal(await page.locator(".lineup-marker-dragging").count(), 0);
      await send("touchMove", [{ x: x + dx, y: y + dy }]);
      await page.locator(".lineup-marker-dragging").waitFor();
      await send("touchEnd", []);
    } finally { await session.detach(); }
  } else {
    await marker.evaluate((button, { x, y, dx, dy }) => {
      const target = button.querySelector(".lineup-marker-circle").firstElementChild;
      const send = (type, identifier, clientX, clientY) => {
        const point = { identifier, clientX, clientY, target };
        const event = new Event(type, { bubbles: true, cancelable: true });
        target.dispatchEvent(Object.assign(event, {
          changedTouches: [point], touches: type === "touchend" ? [] : [point],
        }));
      };
      send("touchstart", 17, x, y);
      send("touchcancel", 24, 0, 0); // A different finger cannot end this drag.
      send("touchmove", 17, x + dx, y + dy);
      send("touchend", 17, x + dx, y + dy);
    }, { x, y, dx, dy });
  }
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => scrollY), scroll);
}

async function verifyMobileDrag(engine, width) {
  const chromiumInput = engine.browserType().name() === "chromium";
  const ctx = await engine.newContext({
    viewport: { width, height: width === 768 ? 1024 : 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  });
  try {
    await isolate(ctx);
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", error => errors.push(error.message));
    await visit(p);
    const mode = p.getByRole("switch", { name: "Move Positions" });
    const slot = p.locator("#studio-marker-6");
    const actions = p.locator('[data-lineup-rating-overlay="actions"]');
    const pitch = p.locator(".lineup-premium-pitch");
    const coords = () => slot.evaluate(el => {
      const slot = el.parentElement.getBoundingClientRect(), pitch = el.parentElement.parentElement.getBoundingClientRect();
      return [slot.x + slot.width / 2 - pitch.x, slot.y + slot.height / 2 - pitch.y];
    });
    const shoot = async label => {
      if (!output || !chromiumInput || width !== 390) return;
      await sharp(await pitch.screenshot({ animations: "disabled" })).webp().toFile(join(output, label + ".webp"));
    };
    assert.equal(await mode.isChecked(), false);
    await mode.tap();
    assert.equal(await slot.evaluate(el => getComputedStyle(el).touchAction), "none");
    const otherPositions = () => p.locator(".lineup-marker:not(#studio-marker-6)").evaluateAll(
      buttons => buttons.map(b => b.parentElement.style.cssText));
    const others = await otherPositions();
    for (const [state, dx, dy] of [["empty", 36, -42], ["occupied", -76, 54]]) {
      const [left, top] = await coords();
      if (state === "occupied") await shoot("start");
      await dragTouch(p, slot, dx, dy, chromiumInput);
      const [x, y] = await coords();
      console.log(engine.browserType().name(), width, state, "delta", x-left, y-top);
      assert.ok(Math.abs(x-left-dx) < 1 && Math.abs(y-top-dy) < 1, state + " follows the finger");
      assert.deepEqual(await otherPositions(), others);
      assert.equal(await p.locator(".lineup-marker-dragging,.lineup-picker-scroll,[data-lineup-rating-overlay]").count(), 0);
      if (state === "occupied") await shoot("end");
      await slot.tap();
      if (state === "empty") {
        await p.getByRole("button", { name: /^#1 Alpha/ }).tap();
        await slot.locator("img").waitFor();
        await p.locator(".lineup-marker-bounce").waitFor({ state: "detached" });
      } else {
        await assertCard(actions, "Player");
        await actions.getByRole("button", { name: "Change player" }).tap();
        await p.getByRole("button", { name: "Close player picker" }).tap();
      }
    }
    assert.equal(await mode.isChecked(), true);
    if (chromiumInput) {
      const [x, y] = await coords();
      await gesture(p, slot, true, 7, 0);
      const [movedX, movedY] = await coords();
      assert.ok(Math.abs(movedX - x - 7) < 1 && Math.abs(movedY - y) < 1, "7px moves instead of tapping");
      assert.equal(await actions.count(), 0);
      const size = await pitch.boundingBox();
      await gesture(p, slot, true, -size.width, -size.height);
      const [left, top] = await coords();
      assert.ok(left > 0 && top > 0 && left < size.width * .12 && top < size.height * .12);
      assert.equal(await actions.count(), 0);
    }
    await mode.tap();
    await slot.tap();
    await assertCard(actions, "Player");
    await actions.getByRole("button", { name: "Change player" }).tap();
    await p.getByRole("button", { name: "Close player picker" }).tap();
    assert.equal(await mode.isChecked(), false);
    await mode.tap();
    if (chromiumInput && width === 390) {
      // Outside markers the pitch must still allow a normal page swipe.
      await pitch.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      const top = await p.evaluate(() => scrollY);
      const box = await pitch.boundingBox();
      const x = box.x + 4, y = box.y + box.height / 2;
      const session = await ctx.newCDPSession(p);
      try {
        for (const delta of [0, 24, 54, 94]) {
          await session.send("Input.dispatchTouchEvent", {
            type: delta ? "touchMove" : "touchStart", touchPoints: [{ x, y: y - delta }],
          });
          await p.waitForTimeout(64);
        }
        await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await p.waitForFunction(start => scrollY > start + 10, top, { timeout: 1800 });
      } finally { await session.detach(); }
    }
    assert.deepEqual(errors, []);
    console.log("PASS", engine.browserType().name(), width, chromiumInput ? "capture loss" : "touch event replay", "and native taps");
  } finally { await ctx.close(); }
}

async function verifyGestures(browser) {
  for (const [width, touch] of [[320,true],[768,true],[1280,false],[1440,true]]) {
    const ctx = await browser.newContext({viewport:{width,height:width===768?1024:844},hasTouch:touch,reducedMotion:"reduce"});
    await isolate(ctx);
    try {
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await visit(page);
      const mode = page.getByRole("switch",{name:"Move Positions"});
      const formation = page.locator("#studio-formation");
      const undo = page.getByRole("button",{name:/Restore /});
      const search = page.getByRole("searchbox");
      const actions = page.locator('[data-lineup-rating-overlay="actions"]');
      const marker = i => page.locator("#studio-marker-"+i);
      const row = i => page.locator("#studio-row-"+i);
      const click = button => touch ? button.tap() : button.click();
      const coords = () => page.locator(".lineup-marker").evaluateAll(buttons =>
        buttons.map(b=>b.parentElement.getAttribute("style")));
      const dismiss = async () => {
        await search.waitFor();
        await page.keyboard.press("Escape");
        await search.waitFor({state:"hidden"});
        assert(await mode.isChecked());
      };
      const noPopup = async () => {
        assert.equal(await page.locator(".lineup-marker-dragging, .lineup-picker-scroll, [data-lineup-rating-overlay]").count(),0);
      };

      // The same slot can be selected or dragged; neither a tap nor jitter is a plan edit.
      await formation.selectOption("4-4-2");
      const initial = await coords(), slot = marker(6);
      await gesture(page,slot,touch,42,-30);
      assert.deepEqual(await coords(),initial);
      if (await search.count()) await page.keyboard.press("Escape");
      await click(mode);
      await gesture(page,slot,touch,4,3);
      await dismiss();
      assert.deepEqual(await coords(),initial);
      assert(await undo.isVisible());
      if (touch) {
        await gesture(page,slot,true,2,1,{cancel:true});
        await noPopup();
      } else {
        await gesture(page,slot,false,6,0);
        await dismiss();
        await slot.click({button:"right"});
        await noPopup();
        for (const key of ["Enter","Space"]) {
          await slot.press(key);
          await dismiss();
          assert(await slot.evaluate(el=>document.activeElement===el));
        }
      }
      assert(await undo.isVisible());
      const anchor = () => slot.locator("..").evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return [rect.x+rect.width/2+scrollX,rect.y+rect.height/2+scrollY];
      });
      const [left,top] = await anchor();
      const dx=touch?32:7, dy=touch?-20:0;
      await gesture(page,slot,touch,dx,dy);
      await noPopup();
      const [x,y] = await anchor();
      assert(Math.abs(x-left-dx)<=1 && Math.abs(y-top-dy)<=1,"off-centre grab must not snap: "+[width,x-left,y-top]);
      assert.equal(await undo.count(),0);
      assert.deepEqual((await coords()).filter((_,i)=>i!==6),initial.filter((_,i)=>i!==6));
      await click(slot);
      await search.fill("#1");
      await click(page.getByRole("button",{name:/^#1 Alpha/}));
      await formation.selectOption("4-3-3");
      const kept = await coords();
      const occupied = page.locator(".lineup-marker-selected");
      await gesture(page,occupied,touch,-3,2);
      if (touch) await click(actions.getByRole("button",{name:"Change player"}));
      await dismiss();
      assert.deepEqual(await coords(),kept);
      assert(await undo.isVisible());
      await click(undo);
      assert.deepEqual(await anchor(),[x,y]);

      if (touch) {
        await gesture(page,slot,true,-30,22,{cancel:true});
        await noPopup();
        await click(slot);
        await click(actions.getByRole("button",{name:"Change player"}));
        await dismiss();
      } else {
        await checkInterruptions(page,slot,mode,formation,noPopup);
        const [, y] = await anchor();
        await slot.press("ArrowUp");
        assert.ok((await anchor())[1] < y);
      }
      assert(await mode.isChecked());
      if (width>=1024) {
        const positions = await coords();
        const choose = async (i, number, transfer) => {
          await click(row(i));
          await search.fill("#"+number);
          const results = page.locator(".lineup-picker-scroll");
          await click(transfer ? results.getByRole("button",{name:transfer}) : results.locator("button").first());
          assert(await row(i).evaluate(el=>el===document.activeElement));
          assert(await mode.isChecked());
          assert.deepEqual(await coords(),positions);
        };
        await choose(3,2);
        await choose(3,40);
        await choose(6,40,/Swap /);
        assert.match(await row(3).innerText(),/Alpha/);
        assert.match(await row(6).innerText(),/Studio 40/);
        await choose(2,40,/Move from /);
        assert.match(await row(2).innerText(),/Studio 40/);
        assert.equal(await row(6).getAttribute("data-empty"),"true");
        await click(row(2));
        await click(page.getByRole("button",{name:"Clear Position",exact:true}));
        assert.equal(await occupied.count(),1);
        assert.deepEqual(await coords(),positions);
        assert(await mode.isChecked());
      }
      assert.deepEqual(errors,[]);
      console.log("PASS gestures",width,touch?"touch":"mouse","tap/jitter, drag, cancel, next tap, undo",width>=1024?"and ON list actions":"");
    } finally { await ctx.close(); }
  }
}

async function checkInterruptions(page,slot,mode,formation,noPopup) {
  const style = () => slot.locator("..").getAttribute("style");
  for (const reason of ["blur","capture","mode","formation"]) {
    await slot.evaluate(el=>el.addEventListener("gotpointercapture",event=>{
      el.dataset.press=String(event.pointerId);
    },{once:true}));
    const box = await slot.boundingBox();
    const x = box.x+box.width/2, y = box.y+box.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+15,y+10);
    await page.locator(".lineup-marker-dragging").waitFor();
    const moved = await style();
    await slot.dispatchEvent("pointermove",{pointerId:999,isPrimary:false,clientX:1,clientY:1});
    await slot.dispatchEvent("pointerup",{pointerId:999,isPrimary:false});
    assert.equal(await style(),moved);
    assert.equal(await page.locator(".lineup-marker-dragging").count(),1);
    if (reason==="blur") await page.evaluate(()=>window.dispatchEvent(new Event("blur")));
    if (reason==="capture") await slot.evaluate(el=>el.releasePointerCapture(Number(el.dataset.press)));
    if (reason==="mode") await mode.press("Space");
    if (reason==="formation") await formation.selectOption("4-3-3");
    const after = await style();
    await page.mouse.move(x-20,y+5);
    await page.mouse.up();
    await noPopup();
    assert.equal(await style(),after);
    if (reason==="mode") await mode.press("Space");
    if (reason==="formation") await page.getByRole("button",{name:/Restore /}).click();
  }
}

function contrast(text, background) {
  const luminance = color => color.match(/\d+/g).reduce((sum, value, i) => {
    const c = Number(value) / 255;
    return sum + [0.2126, 0.7152, 0.0722][i] * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  }, 0);
  return (luminance(background) + .05) / (luminance(text) + .05);
}

async function checkChips(locator, count) {
  const chips = await locator.evaluateAll(items => items.map(el => {
    const s = getComputedStyle(el);
    let opacity = 1;
    for (let node = el; node; node = node.parentElement) opacity *= getComputedStyle(node).opacity;
    return { n: Number(el.innerText), color:s.color, bg:s.backgroundColor, weight:Number(s.fontWeight),
      width:el.clientWidth, fits:el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight+1, opacity };
  }));
  assert.equal(chips.length,count);
  for (const chip of chips) {
    assert.equal(chip.color,"rgb(11, 33, 53)");
    assert.equal(chip.bg,"rgb(244, 213, 138)");
    assert(chip.weight>=700 && chip.fits && chip.opacity===1 && chip.width===chips[0].width,JSON.stringify(chip));
    assert(contrast(chip.color,chip.bg)>=4.5);
  }
  if(count===11)assert.deepEqual(chips.map(c=>c.n).sort((a,b)=>a-b),Array.from({length:11},(_,i)=>i+1));
  return contrast(chips[0].color,chips[0].bg).toFixed(2);
}

async function verifyList(page) {
  const rows=page.locator('[id^="studio-row-"]:enabled');
  const chips=rows.locator("b span");
  const ratio=await checkChips(chips,11);
  const ten=rows.filter({has:page.getByText("10",{exact:true})});
  await ten.hover();
  await checkChips(chips,11);
  await page.mouse.move(0,0);
  await ten.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  assert(await ten.evaluate(el=>el.matches(":focus-visible")));
  await checkChips(chips,11);
  return ratio;
}

async function verifyPitch(browser) {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const mobile = width < 1024;
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, reducedMotion: "reduce" });
    try {
      await isolate(ctx, "th");
      const page = await ctx.newPage();
      await visit(page);
      await page.evaluate(() => document.fonts.ready);
      const pitch = page.locator(".lineup-premium-pitch");
      const zones = page.getByRole("switch", { name: "โซนแท็กติก" });
      const markers = pitch.locator(".lineup-marker");
      const layout = () => pitch.evaluate(field => {
        const rect = field.getBoundingClientRect();
        return [rect.width, rect.height, ...Array.from(field.querySelectorAll(".lineup-marker"), button => {
          const box = button.getBoundingClientRect();
          return [box.x - rect.x, box.y - rect.y, box.width, box.height];
        })];
      });
      await pitch.scrollIntoViewIfNeeded();
      const initial = await layout();
      assert.equal(await markers.count(), 11);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      for (const state of ["on", "off"]) {
        if (state === "off") await (mobile ? zones.tap() : zones.click());
        await page.mouse.move(0, 0);
        assert.equal(await zones.isChecked(), state === "on");
        assert.deepEqual(await layout(), initial);
        if (!before) {
          const lines = pitch.locator(":scope > [aria-hidden=true] > svg");
          assert(await lines.evaluate(svg => getComputedStyle(svg).pointerEvents === "none"));
          assert.equal(await lines.locator("g[transform]").count(), 2);
        }
        if (output) {
          await sharp(await pitch.screenshot({ animations: "disabled" })).webp({ quality: 94 })
            .toFile(join(output, `${before ? "before" : "after"}-${width}-${state}.webp`));
        }
      }
      await page.locator("main select:not(#studio-age-year)").last().selectOption("4-4-2");
      assert.equal(await markers.count(), 11);
      assert.notDeepEqual(await layout(), initial);
      console.log("PASS pitch", width, "zones ON/OFF, 11 markers, formation change", JSON.stringify(initial));
    } finally { await ctx.close(); }
  }
}

async function verifyControls(browser) {
  const labels = {
    th: ["ย้ายตำแหน่ง", "โซนแท็กติก", "คืนตำแหน่งเดิม", "ย้อนกลับ", "เครื่องมือ", "ล้างรายชื่อ"],
    en: ["Move Positions", "Tactical Zones", "Reset Positions", "Undo", "Tools", "Clear Players"],
    "zh-Hans": ["移动位置", "战术区域", "重置位置", "撤销", "工具", "清空球员"],
  };
  for (const [width, height] of [[320,740], [390,844], [640,960], [768,1024], [1280,720], [1440,900]]) {
    const mobile = width < 1024;
    for (const [locale, [move, zones, reset, undo, tools, clear]] of Object.entries(labels)) {
      const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, reducedMotion: "reduce" });
      try {
        await isolate(ctx, locale);
        const page = await ctx.newPage();
        await visit(page);
        await page.evaluate(() => document.fonts.ready);
        const click = target => mobile ? target.tap() : target.click();
        const button = name => page.getByRole("button", { name, exact: true });
        const mode = page.getByRole("switch", { name: move, exact: true });
        const zone = page.getByRole("switch", { name: zones, exact: true });
        const formation = page.locator("#studio-formation");
        const restore = page.getByRole("button", { name: new RegExp("^" + undo) });
        const pitch = page.locator(".lineup-premium-pitch");
        const capture = async stage => {
          if (!output) return;
          await page.mouse.move(0, 0);
          await sharp(await page.screenshot({ animations: "disabled" })).webp({ quality: 88 })
            .toFile(join(output, `${stage}-${width}-${locale}.webp`));
        };
        const check = async () => {
          assert.equal(await page.getByRole("switch").count(), 2);
          assert.equal(await button(reset).count(), 1);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
          const controls = [formation, page.locator("#studio-age-year"), mode, zone, button(reset), page.getByRole("button", { name: /^(คู่มือแผนการเล่น|Formation Guide|阵型指南)$/ })];
          if (mobile) controls.push(button(tools));
          if (await restore.count()) controls.push(restore);
          const boxes = [];
          for (const control of controls) {
            assert(await control.isVisible());
            const box = await control.boundingBox();
            assert(box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= width);
            assert(!boxes.some(other => overlaps(box, other)));
            assert(await control.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1));
            if (mobile) assert(box.y + box.height <= (await pitch.boundingBox()).y);
            boxes.push(box);
          }
        };
        assert(!await mode.isChecked());
        assert(await zone.isChecked());
        await check();
        if (width === 390 && locale === "th") await capture("default");
        if (mobile) assert.equal(await button(clear).count(), 0);
        await click(mode);
        await click(zone);
        await formation.selectOption("4-4-2");
        assert(await restore.isVisible());
        await check();
        assert(await mode.isChecked());
        assert(!await zone.isChecked());
        if ((locale === "th" && width !== 640) || (width === 320 && locale === "en") || (width === 768 && locale === "zh-Hans")) await capture("controls");
        await click(restore);
        assert.equal(await formation.inputValue(), "4-3-3");
        await click(button(reset));
        assert(await mode.isChecked());
        assert(!await zone.isChecked());
        if (mobile) {
          await click(button(tools));
          const sheet = page.getByRole("dialog");
          assert.equal(await sheet.getByRole("switch").count(), 0);
          assert.equal(await sheet.getByRole("button", { name: reset }).count(), 0);
          assert.equal(await sheet.locator("summary").count(),0);
          assert(await button(clear).isDisabled());
          if (width === 390 && locale === "th") await capture("tools");
        }
        console.log("PASS controls", width, locale);
      } finally { await ctx.close(); }
    }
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
        const widths = {
          empty: [1280], picker: [390], move: [320,390,768,1280,1440],
          remap: [390,1280], dense: [320], diamond: [320], swap: [390,1440], drag: [768,1280],
        };
        if (!output || !widths[stage]?.includes(width)) return;
        if (stage !== "drag") await p.mouse.move(0,0);
        const screen=await p.screenshot({animations:"disabled"});
        await sharp(screen).webp({quality:86}).toFile(join(output,`${before?"before":"after"}-${width}-${stage}.webp`));
      }
      await p.evaluate(()=>document.fonts.ready);
      const initial=await pos();assert.equal(await markers.count(),11);
      const mode=p.getByRole("switch",{name:"ย้ายตำแหน่ง",exact:true});
      const click=target=>desktop?target.click():target.tap();
      await pic("empty");
      if (before && width===1280) {
        const chip = p.locator("#studio-row-0 b span");
        console.log("Baseline empty number",await chip.evaluate(el=>[getComputedStyle(el).color,getComputedStyle(el).backgroundColor]));
      }
      if (!before) {
        await checkChips(markers.locator(".lineup-marker-circle b"),11);
        if (desktop) {
          await verifyList(p);
          await click(mode);
          await verifyList(p);
          await click(mode);
        }
        const all=p.locator("#studio-formation");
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
      await chooseOpponent(p, true);
      assert.deepEqual(await pos(),initial);
      for(let i=0;i<11;i++){
        await click(markers.nth(i));
        if(i===0) {
          await pic("picker");
          if (!before) await checkChips(p.locator("h3:visible span"),1);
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
      const opener=p.getByRole("button",{name:"คู่มือแผนการเล่น",exact:true});
      const formation=p.locator("main select:not(#studio-age-year)").last();
      const undo=p.getByRole("button",{name:/กลับไปแผน/});
      // Capture the same starting XI before remapping or swapping anyone.
      await click(mode);
      await pic("move");
      if (before && desktop) assert.equal(await p.locator("main aside ol button:disabled").count(),11);
      if (!before) {
        await checkChips(pitch.locator(".lineup-marker > span[aria-hidden]"),11);
        if (desktop) console.log("PASS empty/filled list, hover and focus",width,await verifyList(p));
      }
      await formation.selectOption("4-4-2");
      await pic("remap");
      if (before) {
        console.log("Baseline",width,height,JSON.stringify(geom));
        continue;
      }
      if (!short) assert.deepEqual(await pos(),initial);
      await click(undo);
      await click(mode);
      if (desktop) await verifyList(p);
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
            const label=btn.nextElementSibling;
            const age=label.querySelector("strong + span");
            if(!age || !age.getBoundingClientRect().width || age.scrollWidth>age.clientWidth+1 || age.firstElementChild.scrollWidth>age.firstElementChild.clientWidth+1 || label.scrollWidth>label.clientWidth+1)
              return {ok:false,reason:"clipped age",i};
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
        const swapWhileMoving=width===390||width===1440;
        if(swapWhileMoving)await click(mode);
        const target=desktop?p.locator("#studio-row-3"):markers.nth(3);
        await click(target);
        if(!desktop)await click(p.getByRole("button",{name:"เปลี่ยนผู้เล่น",exact:true}));
        await p.getByRole("searchbox").fill("#3");
        const swap=p.getByRole("button",{name:/สลับ 5 · CB .* กับ 4 · CB/});
        await swap.waitFor();
        await checkChips(swap.locator("b"),2);
        await pic("swap");
        assert((await swap.boundingBox()).height>=44);
        if(desktop)await swap.press("Enter");else await swap.tap();
        assert(await target.evaluate(el=>document.activeElement===el));
        const swapped=[...allNames];
        [swapped[2],swapped[3]]=[swapped[3],swapped[2]];
        assert.deepEqual(await names(),swapped);
        assert.equal(await mode.isChecked(),swapWhileMoving);
        if(swapWhileMoving)await click(mode);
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
      const changeMode=async value=>{
        await click(mode);
        assert.equal(await mode.isChecked(),value);
        assert.equal(await mode.locator("i").evaluate(el=>getComputedStyle(el).backgroundColor),value?"rgb(21, 113, 76)":"rgb(103, 119, 132)");
      };
      const zones=p.getByRole("switch",{name:"โซนแท็กติก"});
      const clear=p.getByRole("button",{name:"ล้างรายชื่อ",exact:true});
      const confirm=p.getByRole("alertdialog");
      const count=async n=>assert.equal(await p.locator(".lineup-marker-selected").count(),n);
      assert(!await mode.isChecked());
      if(!desktop) await click(tools);
      assert.equal(await p.locator("main details").count(),0);
      assert(await clear.isVisible());
      if(!desktop)await click(panelClose);
      const overlay=pitch.getByText("เกมรับ",{exact:true});
      for (const on of [true,false,true]) {
        if (on!==(await zones.isChecked())) await click(zones);
        assert.equal(await zones.isChecked(),on);
        assert.equal(await overlay.count(),Number(on));
        assert.equal(await zones.locator("i").evaluate(el=>getComputedStyle(el).backgroundColor),on?"rgb(21, 113, 76)":"rgb(103, 119, 132)");
      }
      await changeMode(true);
      if(desktop)assert.equal(await p.locator("main aside ol button:enabled").count(),11);
      const gk=markers.first();
      await click(gk);
      if (!desktop) await click(p.getByRole("button",{name:"เปลี่ยนผู้เล่น",exact:true}));
      await p.getByRole("searchbox").waitFor();
      await p.keyboard.press("Escape");
      assert(await mode.isChecked());
      assert.deepEqual(await coord(),orig);
      await gk.focus();
      await p.keyboard.press("ArrowUp");
      assert.notDeepEqual(await coord(),orig);
      const size=await pos();
      await gesture(p,gk,!desktop,-size.width*.48,-size.height*.87,{during:async()=>{
        assert(await opener.isDisabled());
        await pic("drag");
      }});
      assert.equal(await p.locator(".lineup-picker-scroll,[data-lineup-rating-overlay]").count(),0);
      const moved=await coord();assert.notDeepEqual(moved,orig);
      assert.match(await gk.locator("..").getAttribute("style"),/ 5%/);
      assert(await opener.isEnabled());await readGuide();assert.deepEqual(await coord(),moved);
      await chooseOpponent(p, false);
      await count(11);assert.deepEqual(await coord(),moved);
      const full=await names();
      await formation.selectOption("4-4-2");
      assert.equal(await confirm.count(),0);
      assert.equal(await formation.inputValue(),"4-4-2");
      assert.deepEqual((await names()).sort(),[...full].sort());
      assert.equal(await formation.inputValue(),"4-4-2");
      assert(await undo.isVisible());
      assert.match(await p.locator("#studio-instruction").innerText(),/คงรายชื่อ/);
      assert.match(await p.locator("#studio-instruction").innerText(),/ลาก(เพื่อ)?ย้าย/);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
      assert((await undo.boundingBox()).height>=44);
      assert((await mode.boundingBox()).height>=44);
      await chooseOpponent(p, true);
      await click(zones);
      await click(undo);
      assert.equal(await formation.inputValue(),"4-3-3");
      assert.equal(await p.locator("#opponent-current").textContent(),team.name);
      assert(await mode.isChecked());
      assert.deepEqual(await names(),full);
      await count(11);assert.deepEqual(await coord(),moved);
      assert.equal(await undo.count(),0);
      assert(!await zones.isChecked());
      await click(p.getByRole("button",{name:"คืนตำแหน่งเดิม"}));
      assert.deepEqual(await coord(),orig);await count(11);
      assert.deepEqual(await names(),full);
      assert.equal(await formation.inputValue(),"4-3-3");
      assert.equal(await p.locator("#opponent-current").textContent(),team.name);
      assert(!await zones.isChecked());
      assert(await mode.isChecked());
      await click(zones);
      if(!desktop)await click(tools);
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

async function verifyReferenceYear(browser) {
  const now = Number(new Intl.DateTimeFormat("en", {year:"numeric", timeZone:"Asia/Bangkok"}).format(new Date())) + 543;
  const samples = [
    ["River",now-34], ["Keeper",now-42], ["North",now-38], ["West",now-47],
    ["South",now-55], ["East",null], ["Sky",now-24], ["Storm",now-30],
    ["Cloud",now-27], ["Star",now-39], ["Moon",now-49], ["Future",now+1], ["Invalid",2399], ["Zero",now],
  ];
  const original = members.slice();
  members.splice(0, members.length, ...samples.map(([nickname,birth_year_be],i)=>({
    ...original[0], nickname, birth_year_be, id:fixtureId(i+1), shirt_number:i+11,
    photo_url:i===2?"/team-logos/ksw-lc.png":null,
  })));
  try {
    for(const [width,height] of [[320,740],[375,812],[390,844],[1440,900]]) for(const locale of ["th","en"]) {
      const mobile=width<1024;
      if(before && !(width===390 && locale==="th" || width===1440 && locale==="en")) continue;
      const ctx=await browser.newContext({viewport:{width,height},hasTouch:mobile,reducedMotion:"reduce",timezoneId:"America/Los_Angeles"});
      try {
        await isolate(ctx,locale);
        const p=await ctx.newPage(),errors=[];
        p.on("pageerror",e=>errors.push(e.message));
        p.on("console",m=>{if(m.type()==="error") errors.push(m.text())});
        await visit(p);
        const on=async target=>mobile ? target.tap() : target.click();
        const year=p.locator("#studio-age-year"), formation=p.locator("main select").first();
        const markers=p.locator(".lineup-marker"), rows=p.locator(".lineup-picker-scroll > div > button:first-child");
        const snap=async state=>{
          if(!output || !(width===390 && locale==="th" || width===1440 && locale==="en"))return;
          await p.mouse.move(0,0);
          await p.evaluate(()=>document.fonts.ready);
          await p.waitForTimeout(350);
          const raw=await p.screenshot({animations:"disabled"});
          await sharp(raw).webp({quality:91}).toFile(join(output,(before?"before":"after")+"-"+locale+"-"+width+"-"+state+".webp"));
        };
        const fits=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
          [...document.querySelectorAll("main select")].every(el=>el.getBoundingClientRect().height>=44 && el.getBoundingClientRect().right<=innerWidth)));
        const checkPicker=async delta=>{
          const values=await rows.allTextContents();
          const valid=y=>y!==null&&y>=2400&&y<=now&&y<=now+delta;
          const expected=samples.map(([name,y],i)=>({name,shirt:11+i,age:valid(y)?now+delta-y:null}))
            .sort((a,b)=>(a.age??Infinity)-(b.age??Infinity)||a.name.localeCompare(b.name));
          assert.equal(values.length,samples.length);
          for(const [i,row] of expected.entries()){
            const prefix="#"+row.shirt+" "+row.name+(locale==="th"?" · อายุ ":" · Age ")+(row.age??"-");
            assert(values[i].startsWith(prefix),JSON.stringify([values[i],prefix]));
          }
          assert.equal(await rows.locator(".rounded-full").count(),0);
          assert.equal(new Set(await rows.evaluateAll(els=>els.map(el=>getComputedStyle(el.firstElementChild).color))).size,1);
        };
        if(!before){
          assert.equal(await year.inputValue(),String(now));
          assert.equal(await p.getByRole("combobox",{name:locale==="th"?/อายุ.*พ\.ศ\./:/Age.*BE/}).count(),1);
          assert.equal(await p.locator("main details").count(),0);
          await fits();
        }
        await on(p.locator("#opponent-current").locator(".."));
        await on(p.getByRole("option",{name:/AWY/}));
        for(let i=0;i<11;i++) {
          await on(markers.nth(i));
          await rows.first().waitFor();
          if(!i){
            await snap("picker");
            if(!before) {
              await checkPicker(0);
              await p.getByRole("searchbox").fill("#12");
              assert.equal(await rows.count(),1);
            }
          }
          const shirt=i===0?12:i===1?11:i+11;
          await on(rows.filter({hasText:new RegExp("^#"+shirt+" ")}));
        }
        await p.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
        await snap("pitch");
        if(before) continue;
        await fits();
        const state=()=>p.evaluate(()=>({
          pitch:[...document.querySelectorAll(".lineup-marker-selected")].map(b=>[b.ariaLabel,b.parentElement.style.cssText,b.textContent,b.nextElementSibling.querySelector("strong").textContent]),
          shape:document.querySelector("main select").value,opponent:document.querySelector("#opponent-current").textContent,
          modes:[...document.querySelectorAll('main [role="switch"]')].map(b=>b.ariaChecked),
        }));
        const age=async (i,n)=>{
          const label=(locale==="th"?"· อายุ ":"· Age ")+n;
          assert((await markers.nth(i).getAttribute("title")).endsWith(label));
          assert((await p.locator("#studio-player-"+i).textContent()).endsWith(label));
          assert((await markers.nth(i).locator("..").locator("strong + span").innerText()).endsWith(String(n)));
        };
        await age(0,42);await age(1,34);await age(5,"-");
        assert.match(await markers.first().getAttribute("aria-label"),/GK/);
        const circles=await p.locator(".lineup-marker-selected .lineup-marker-circle").evaluateAll(els=>els.map(el=>[getComputedStyle(el).borderColor,getComputedStyle(el).boxShadow].join("/")));
        assert.equal(circles.length,11);assert.equal(new Set(circles).size,1);
        if(width===390 && locale==="th"){
          const populated=await state();
          await year.selectOption(String(now+1));
          await age(0,43);await age(1,35);
          assert.deepEqual(await state(),populated);
          await snap("next-year");
          await year.selectOption(String(now));
        }
        const switches=p.locator('main [role="switch"]');
        await on(switches.first());await on(switches.last());
        const start=await state();
        await markers.first().press("ArrowRight");
        const moved=await state();
        assert.notDeepEqual(moved,start);assert.deepEqual(moved.modes,["true","false"]);
        await year.selectOption(String(now+1));
        assert.deepEqual(await state(),moved);await age(0,43);await age(1,35);
        await formation.selectOption("4-4-2");
        const remapped=await state();
        assert.equal(remapped.shape,"4-4-2");
        await year.selectOption(String(now-1));
        assert.deepEqual(await state(),remapped);
        await on(p.locator("main button[title]").filter({hasText:/Undo|ย้อนกลับ/}));
        assert.deepEqual(await state(),moved);
        assert.equal(await year.inputValue(),String(now-1));
        await age(0,41);
        for(const delta of [-1,1]){
          await year.selectOption(String(now+delta));
          await on(markers.last());
          if(mobile)await on(p.getByRole("button",{name:locale==="th"?"เปลี่ยนผู้เล่น":"Change player",exact:true}));
          await rows.first().waitFor();await checkPicker(delta);
          await p.getByRole("searchbox").fill("river");assert.equal(await rows.count(),1);
          await p.keyboard.press("Escape");
        }
        await p.reload({waitUntil:"networkidle"});
        assert.equal(await year.inputValue(),String(now));
        assert.deepEqual(errors,[]);
        console.log("PASS reference",locale,width,"neutral XI, picker order/search, labels, movement, switches, remap/undo and reload");
      } finally {await ctx.close()}
    }
  } finally {members.splice(0,members.length,...original)}
}
