// Local production build only. Supply external Playwright and an optional synthetic capture directory.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import next from "next";
import sharp from "sharp";
import { ADMIN_SESSION_COOKIE, createAdminSessionValue } from "../src/lib/admin-auth.ts";
import { buildAnalyticsDashboard } from "../src/lib/analytics/analytics-dashboard-math.ts";

assert(!(await readdir(".")).some(name => name.startsWith(".env")));
const before = process.argv.includes("--before");
const output = process.env.KSW_QA_OUTPUT;
const api = "http://127.0.0.1:49517";
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, api);
Object.assign(process.env, { KSW_ADMIN_PASSWORD: randomUUID(), KSW_ADMIN_SESSION_SECRET: randomUUID(),
  SUPABASE_SERVICE_ROLE_KEY: "fixture-only", NEXT_TELEMETRY_DISABLED: "1" });
const { chromium } = createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
const names = { competitions: new Map([["a", "North Cup"], ["b", "Summer League"]]),
  sponsors: new Map([["a", "Sunrise"], ["b", "Riverside"]]) };
const path = "/admin/analytics";
let scenario = "normal", expected;
const blocked = [], errors = [];

function events(now, days) {
  const rows = [];
  if (scenario === "empty") return rows;
  const midnight = new Date(now).setUTCHours(0, 0, 0, 0);
  const overlap = scenario === "overlap";
  for (let d = 0; d < days * 2; d++) {
    const previous = d >= days;
    if (previous && scenario !== "normal") break;
    const volume = previous ? 68 : [42, 132, 77, 105, 50, 81, 58][d % 7];
    const n = overlap ? 18 : scenario === "high" ? 3600 : volume;
    for (let i = 0; i < n; i++) {
      const type = overlap ? i % 2 ? "competition_view" : "page_view" :
        i % 13 === 0 ? "sponsor_click" : i % 4 === 0 ? "competition_view" : "page_view";
      const referrer = [null, "https://google.test", null, "https://line.me", null, "https://facebook.com", "https://example.org"];
      const id = i % 3 === 0 ? "b" : "a";
      rows.push({ occurred_at: new Date(midnight - d * 86400000).toISOString(), event_type: type,
        visitor_id: String(overlap ? i % 9 : Math.floor(i / 3) + d * 8), session_id: d + "-" + Math.floor(i / 2),
        competition_id: type === "competition_view" ? id : null, sponsor_id: type === "sponsor_click" ? id : null,
        page_path: scenario === "high" ? "/" + "longPageName".repeat(12) : ["/", "/team", "/competitions", "/", "/gallery", "/partners"][i % 6],
        device_category: ["mobile", "mobile", "desktop", "mobile", "tablet", "desktop", null, "mobile"][i % 8],
        referrer: referrer[i % referrer.length] });
    }
  }
  return rows;
}

// Answer the existing reader in memory. No hosted connection, query changes or live data.
let base;
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (base && url.origin === base) return originalFetch(input, init);
  if (url.origin !== api || (init?.method ?? "GET") !== "GET") {
    blocked.push(url.origin);
    throw new Error("Unexpected fixture request");
  }
  const table = url.pathname.split("/").at(-1);
  if (table === "analytics_events") {
    if (scenario === "error") return Response.json({ code: "fixture", message: "Synthetic error" }, {status: 400});
    const [from, to] = url.searchParams.getAll("occurred_at").map(value => new Date(value.split(/^[a-z]+\./).at(-1)));
    // Both periods are requested together, ending partway through today.
    const days = Math.ceil((to - from) / 86400000 / 2);
    assert([1, 7, 30].includes(days));
    const rows = events(to, days);
    expected = buildAnalyticsDashboard(rows, days, to, names);
    return Response.json(rows);
  }
  const entities = table === "leagues" ? names.competitions : table === "sponsors" ? names.sponsors : [];
  return Response.json(Array.from(entities, ([id, name]) => ({id, name})));
};

async function capture(page, name) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  const file = (before ? "before-" : "after-") + name + ".webp";
  await sharp(await page.screenshot({fullPage:true})).webp({quality:88}).toFile(join(output, file));
}
const digits = value => Number(value.replaceAll(",", ""));
async function verifyMetrics(page) {
  const cards = page.locator("main article");
  const order = before ? ["uniqueVisitors","sessions","pageViews","competitionViews","sponsorClicks"]
    : ["uniqueVisitors","pageViews","sessions","competitionViews","sponsorClicks"];
  assert.equal(await cards.count(), 5);
  for (const [i, key] of order.entries()) {
    const value = await cards.nth(i).locator(before ? "p:nth-child(2)" : "strong").innerText();
    assert.equal(digits(value), expected.metrics[key].value, key);
    const change = expected.metrics[key].changePercent;
    const text = (await cards.nth(i).innerText()).replaceAll(",", "");
    if (change !== null) assert(text.includes(change + "%"), key + " comparison");
    else if (!before) assert.match(text, /ไม่มีข้อมูลช่วงก่อน|No prior data/);
  }
}

async function rankings(page) {
  const buttons = page.locator("main button");
  for (const i of [1, 2, 0]) {
    await buttons.nth(i).focus();
    await buttons.nth(i).press("Enter");
    const items = [expected.topPages, expected.topCompetitions, expected.topSponsors][i];
    const rows = before ? page.locator("main section.rounded-lg").last().locator(".divide-y > div")
      : page.locator("main section:has(button) ol li");
    if (!items.length) { assert.equal(await rows.count(), 0); continue; }
    await rows.first().waitFor();
    assert.equal(await rows.count(), items.length);
    for (const [j, item] of items.entries()) {
      const row = rows.nth(j);
      assert.equal(await row.locator(before ? "p" : "bdi").textContent(), item.label);
      assert.equal(digits(await row.locator(before ? ":scope > span:last-child" : "strong").innerText()), item.count);
    }
  }
}

async function layout(page) {
  const problems = await page.locator("main").evaluate(main => {
    const wide = [];
    if (document.documentElement.scrollWidth > innerWidth) wide.push("document");
    for (const el of main.querySelectorAll("section, article, button, li, time, table, th, td, strong, [role=img] span")) {
      const box = el.getBoundingClientRect();
      if (!box.width) continue;
      if (box.left < -1 || box.right > innerWidth + 1 || (el.clientWidth && el.scrollWidth > el.clientWidth + 1))
        wide.push(el.outerHTML.slice(0, 95));
    }
    const labels = Array.from(main.querySelectorAll("[role=img] span")).map(el => el.getBoundingClientRect()).filter(b => b.width);
    for (const [i, a] of labels.entries()) {
      if (a.height > 25) wide.push("wrapped tick");
      if (labels.slice(i+1).some(b => b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top))
        wide.push("overlapping ticks");
    }
    return wide;
  });
  assert.deepEqual(problems, []);
}

async function verifyChart(page, language) {
  const chart = page.locator('main [role="img"]');
  assert.match(await chart.getAttribute("aria-label"), /UTC/);
  const {trend} = expected;
  const label = new Intl.DateTimeFormat(language, {day:"numeric",month:"short",timeZone:"UTC"});
  const text = await chart.innerText();
  for(const day of [trend[0], trend.at(-1)]) assert(text.includes(label.format(new Date(day.day))), text);
  assert.match(text, /\b0\b/);
  assert.equal(await chart.locator("polyline").count(), trend.length === 1 ? 0 : 3);
  assert.equal(await chart.locator("i").count(), Math.min(7, trend.length) * 3);
  const summary = page.locator("main summary");
  await summary.focus();
  await summary.press("Enter");
  const table = page.locator("main table");
  await table.waitFor();
  const rows = await table.locator("tbody tr").evaluateAll(list => list.map(row =>
    [row.querySelector("time").dateTime, ...Array.from(row.querySelectorAll("td"), td => Number(td.textContent.replaceAll(",", "")))]));
  assert.deepEqual(rows, trend.map(d => [d.day,d.pageViews,d.uniqueVisitors,d.competitionViews]));
  await layout(page);
  await summary.press("Enter");
  await table.waitFor({state:"hidden"});
}

async function verifyBreakdown(page) {
  const groups = await page.locator("main section ul:has(strong)").evaluateAll(lists =>
    lists.map(list => Array.from(list.children, row => {
      const bar = row.querySelector("div");
      const width = bar.firstElementChild.getBoundingClientRect().width / bar.getBoundingClientRect().width * 100;
      return [Number(row.querySelector("strong").textContent.replaceAll(",","")),row.children[2].textContent,Math.round(width)];
    })));
  assert.deepEqual(groups, [expected.trafficSources,expected.devices].map(list => list.map(r=>[r.count,r.percentage+"%",r.percentage])));
  assert.match(await page.locator("main").innerText(), /ไม่มีข้อมูลแหล่งอ้างอิง|no recorded referrer/);
}

let app, server, browser, context;
try {
  app = next({dev:false, hostname:"127.0.0.1"});
  await app.prepare();
  server = createServer(app.getRequestHandler());
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
  console.log("Local fixture", process.pid, base);
  browser = await chromium.launch({channel:"chrome", headless:true, args:[
    "--disable-sync", "--disable-background-networking", "--no-proxy-server",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  context = await browser.newContext({serviceWorkers:"block", reducedMotion:"reduce"});
  await context.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  await context.addCookies([{name:ADMIN_SESSION_COOKIE,value:await createAdminSessionValue(),url:base}]);
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", e => errors.push(e.message));
  async function visit(days, state = "normal") {
    scenario = state;
    const response = await page.goto(base + path + "?range=" + days, {waitUntil:"load"});
    assert.equal(response.status(), 200);
    assert.equal(new URL(page.url()).pathname, path);
    await page.evaluate(() => document.fonts.ready);
    if (state !== "error") assert.equal(expected.rangeDays, days);
    if (!before) {
      assert.equal(await page.locator("main nav [aria-current]").getAttribute("href"), path + "?range=" + days);
      await layout(page);
    }
  }
  for (const language of ["th","en"]) {
    await context.addCookies([{name:"ksw-admin-language",value:language,url:base}]);
    for (const width of [390, 1440, 320]) {
      await page.setViewportSize({width, height:width === 1440 ? 900 : 844});
      await visit(7);
      assert.equal(await page.locator("html").getAttribute("lang"), language);
      await verifyMetrics(page);
      if (language === "th" || width === 1440) await capture(page, language + "-" + width);
      await rankings(page);
      if (!before) {
        const text = await page.locator("main").innerText();
        const date = new Intl.DateTimeFormat(language, {year:"numeric",month:"short",day:"numeric",timeZone:"UTC"});
        const first = new Date(expected.trend[0].day);
        for (const offset of [-7, -1, 0, 6]) assert(text.includes(date.format(first.valueOf() + offset * 86400000)));
        assert.match(text, /เวลาประเทศไทย|Bangkok time/);
        if (language === "en") assert.doesNotMatch(text, /[ก-ฮ]/);
        await verifyChart(page, language);
        await verifyBreakdown(page);
        if (language === "th" && width === 320) {
          await page.locator("main summary").click();
          await capture(page,"table-th-320");
          await page.locator("main summary").click();
        }
      }
      for (const days of [1, 30]) {
        await page.locator('main a[href$="range=' + days + '"]').click();
        await page.waitForURL("**/analytics?range=" + days);
        await page.waitForFunction(days => document.querySelectorAll("main article").length === 5 &&
          location.search === "?range=" + days, days);
        assert.equal(expected.rangeDays, days);
        await verifyMetrics(page);
        if (!before) {
          await verifyChart(page, language);
          await verifyBreakdown(page);
          if (width === 320 && language === "en" && days === 30) {
            await page.locator("main summary").blur();
            await capture(page, "month-en-320");
          }
        }
      }
      if (!before) {
        await visit(7, "empty");
        assert.equal(await page.locator("main article").count(), 0);
        assert.match(await page.locator("main").innerText(), /ยังไม่มีข้อมูลเพียงพอ|Not enough data yet/);
        await visit(7, "error");
        assert.match(await page.locator("main [role=alert]").innerText(), /ไม่สามารถโหลดข้อมูล|Could not load/);
        assert.equal(await page.locator("main [role=img]").count(), 0);
        await visit(7, "overlap");
        await verifyChart(page, language);
        await verifyMetrics(page);
        await rankings(page);
        await visit(1, "high");
        if (width === 390 && language === "th") await capture(page, "day-th-390");
        await verifyMetrics(page);
        await verifyChart(page, language);
        await rankings(page);
        assert.match(await page.locator("main article strong").first().innerText(), /1,200/);
        await layout(page);
      }
      console.log("PASS", language, width, "1/7/30 and rankings");
    }
  }
  assert.deepEqual(blocked, []);
  assert.deepEqual(errors, []);
} finally {
  try {
    if (server?.listening) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    await app?.close();
    console.log("Local fixture closed");
  } finally {
    globalThis.fetch = originalFetch;
    await context?.close();
    console.log("Browser context closed");
    await browser?.close();
    console.log("Browser closed");
  }
}
