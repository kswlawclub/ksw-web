// Run localization.browser.mjs --filter-panels with the loopback fixture build.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { filterPanelRef } from "../src/lib/filter-panel.ts";
import { fixture as teamFixture } from "./team-center.browser.mjs";

const numbers = [null, 29, 10, 0, 29, 2, ...Array.from({ length: 18 }, (_, i) => 30 + i)];
const members = ["Active", "Inactive"].flatMap((tab, index) => numbers.map((shirt_number, i) => ({
  id: randomUUID(), nickname: tab + " " + (i + 1), shirt_number,
  first_name: i === 1 ? "Zulu" : i === 4 ? "Alpha" : "Sample", last_name: tab,
  is_active: index === 0, membership_type: i === 0 ? "extraordinary" : "ordinary",
  club_role: i === 3 ? "staff" : "member", lineup_enabled: i > 0, created_at: "2026-01-01",
})));
let reads = 0;

export async function fixture(req, res, url, table) {
  if (!["teams", "club_members", "club_member_football_ratings"].includes(table)) return false;
  assert.equal(req.method, "GET");
  reads++;
  if (table === "teams") return teamFixture(req, res, url, table);
  if(table==="club_members")res.setHeader("Content-Range","*/"+members.length);
  res.end(JSON.stringify(table === "club_members" ? members : []));
  return true;
}

async function checkSortLabel(sort, text) {
  assert.equal(await sort.locator("option").count(), 6);
  assert.equal(await sort.locator('[value="shirtNo"]').textContent(), text);
  assert(await sort.evaluate(async select => {
    await document.fonts.ready;
    const style = getComputedStyle(select);
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = style.font;
    const label = ctx.measureText(select.selectedOptions[0].text).width;
    return label + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 18 <= select.clientWidth;
  }), "selected shirt label fits with room for native arrow");
}

async function checkRoster(p, pressControl, panel, search) {
  const shirts = () => p.locator(".mr-stat").evaluateAll(nodes => nodes.map(n => n.lastChild.textContent));
  const first = ["#2", "#10", "#29", "#29", ...numbers.slice(6, 22).map(n => "#" + n)];
  const tabs = p.getByRole("tab");
  for (const index of [0, 1]) {
    if (index) await pressControl(tabs.nth(index));
    assert.deepEqual(await shirts(), first);
    assert.match(await p.locator(".mr-name small").nth(2).innerText(), /^Alpha/);
    assert.match(await p.locator(".mr-name small").nth(3).innerText(), /^Zulu/);
    await pressControl(p.locator(".mr-pager button").last());
    assert.deepEqual(await shirts(), ["#46", "#47", "-", "-"]);
    await search.fill("#29");
    assert.deepEqual(await shirts(), ["#29", "#29"]);
    await search.fill("");
    assert.deepEqual(await shirts(), first);
  }
  await pressControl(panel.locator("summary"));
  const selects = panel.locator("select");
  await selects.nth(0).selectOption("ordinary");
  await selects.nth(1).selectOption("member");
  await selects.nth(2).selectOption("yes");
  await pressControl(search);
  await search.fill("#2");
  assert.deepEqual(await shirts(), ["#2", "#29", "#29"]);
  assert.deepEqual(await tabs.locator("b").allTextContents(), ["24", "24"]);
  assert.deepEqual((await p.locator(".mr-count").innerText()).match(/\d+/g), ["3", "24"]);
  await pressControl(panel.locator("summary"));
  assert.equal(await selects.last().inputValue(), "shirtNo");
  await pressControl(p.locator(".mr-reset"));
  assert.equal(await search.inputValue(), "");
  assert.deepEqual(await selects.evaluateAll(nodes => nodes.map(n => n.value)), ["all","all","all","youngest"]);
  assert.equal(await tabs.nth(1).getAttribute("aria-selected"), "true");
}

async function scroll(p, ctx, touch) {
  const y = await p.evaluate(() => scrollY);
  if (touch) {
    const session = await ctx.newCDPSession(p);
    try {
      for (const [i, top] of [660, 640, 620, 600, 580, 560, null].entries()) {
        await session.send("Input.dispatchTouchEvent", {
          type: !i ? "touchStart" : top ? "touchMove" : "touchEnd",
          touchPoints: top ? [{ x: 12, y: top }] : [],
        });
        await p.waitForTimeout(35);
      }
    } finally { await session.detach(); }
  } else {
    await p.mouse.move(12, 640);
    await p.mouse.wheel(0, 110);
  }
  await p.waitForFunction(start => scrollY > start, y);
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
}

// No live route has two floating filter panels. Mount a second fixture with
// the actual ref, then confirm its cleanup leaves a plain disclosure alone.
async function secondFilter(p, pressControl, panel) {
  const other = await panel.evaluateHandle(node => {
    const details = document.createElement("details");
    details.innerHTML = "<summary>Second</summary><label><input type=checkbox>Option</label>";
    node.before(details);
    return details;
  });
  const cleanup = await other.evaluateHandle(filterPanelRef);
  const trigger = p.getByText("Second", { exact: true });
  await pressControl(trigger);
  assert.equal(await panel.getAttribute("open"), null);
  await pressControl(p.getByText("Option", { exact: true }));
  assert(await other.evaluate(n => n.open && n.querySelector("input").checked));
  await pressControl(panel.locator("summary"));
  assert(!await other.evaluate(n => n.open));
  await cleanup.evaluate(release => release());
  await pressControl(trigger);
  await pressControl(panel.locator("summary"));
  assert(await other.evaluate(n => n.open));
  await other.evaluate(n => n.remove());
  await cleanup.dispose();
  await other.dispose();
}

export async function verify({ p, ctx, base, password, visit, choose, capture }) {
  await visit("/admin/members", "th", "/admin/login");
  await p.locator("input[type=password]").fill(password);
  await p.locator("main form button").click();
  await p.waitForURL(base + "/admin");
  for (const width of [320, 390, 768, 1280, 1440]) {
    const touch = width <= 768;
    const pressControl = (locator, options) => touch ? locator.tap(options) : locator.click(options);
    await p.setViewportSize({ width, height: width === 768 ? 1024 : touch ? 844 : 900 });
    for (const [prefix, route] of [["mr", "members"], ["tc", "teams"]]) {
      await visit("/admin/" + route, "th");
      const main = p.locator("." + prefix + "-page");
      await main.locator("." + prefix + "-row").first().waitFor();
      const panel = main.locator("." + prefix + "-filters"), summary = panel.locator("summary");
      const search = main.getByRole("searchbox"), selects = panel.locator("select"), sort = selects.last();
      const isOpen = () => panel.evaluate(n => n.open);
      const roster = prefix === "mr", value = roster ? "shirtNo" : "newest";
      const initialReads = reads;
      await pressControl(summary);
      assert(await isOpen());
      await pressControl(summary);
      assert(!await isOpen());
      await summary.focus();
      await p.keyboard.press("Enter");
      assert(await isOpen());
      await pressControl(panel.locator("label").first(), { position: { x: 20, y: 10 } });
      assert(await isOpen());
      if (!roster) await selects.nth(1).selectOption("active");
      await sort.selectOption(value);
      if (roster) await checkSortLabel(sort, "เบอร์เสื้อ (น้อยไปมาก)");
      assert(await isOpen());
      assert(await panel.evaluate(n => {
        const box = n.querySelector("div").getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
      }));
      if ([390, 768, 1440].includes(width)) await capture(route + "-" + width + "-open");
      await scroll(p, ctx, touch);
      assert(await isOpen(), "scroll must not dismiss");
      await sort.focus();
      await p.keyboard.press("Escape");
      assert(!await isOpen());
      assert(await summary.evaluate(n => n === document.activeElement));
      await pressControl(summary);
      await secondFilter(p, pressControl, panel);
      assert(await isOpen());
      await pressControl(search);
      assert(!await isOpen());
      assert(await search.evaluate(n => n === document.activeElement));
      assert.equal(await sort.inputValue(), value);
      if (roster) {
        if ([390, 1440].includes(width)) await capture(route + "-" + width + "-sorted");
        await checkRoster(p, pressControl, panel, search);
      } else {
        await search.fill("Arden");
        assert.match(await p.locator(".tc-list").innerText(), /Arden/);
        await pressControl(summary);
        assert.equal(await selects.nth(1).inputValue(), "active");
        await pressControl(p.locator(".tc-reset"));
        assert.equal(await sort.inputValue(), "name");
        assert.equal(await search.inputValue(), "");
      }
      assert(!await isOpen());
      assert.equal(reads, initialReads, "no filter round trips");
      await pressControl(summary);
      await pressControl(p.locator('header button[aria-haspopup="menu"]'));
      assert(!await isOpen());
      await p.getByRole("menuitemradio").first().waitFor();
      await p.keyboard.press("Escape");
      if (roster && [320, 1440].includes(width)) {
        await choose("en");
        await pressControl(summary);
        await sort.selectOption("shirtNo");
        await checkSortLabel(sort, "Shirt No. (low to high)");
        if (width === 320) await capture("members-320-english");
        await choose("th");
        await pressControl(main.locator("button.mc-primary").first());
        const formSection = p.locator("dialog details").last();
        await pressControl(formSection.locator("summary"));
        await pressControl(p.locator("#mr-edit-title"));
        assert(await formSection.evaluate(n => n.open));
        await p.keyboard.press("Escape");
        await p.getByRole("dialog").waitFor({ state: "hidden" });
      }
      await pressControl(summary);
      assert(await isOpen());
      if (roster) {
        const previous = await panel.elementHandle();
        await pressControl(p.locator(".mr-links a").first());
        await p.waitForURL(base + "/admin/members/access");
        await panel.waitFor({ state: "detached" });
        assert(await previous.evaluate(n => {
          n.open = true;
          document.body.click();
          return n.open;
        }), "route unmount removed the outside listener");
        await previous.dispose();
      }
      console.log("PASS", route, width, touch ? "touch" : "mouse");
    }
  }
}
