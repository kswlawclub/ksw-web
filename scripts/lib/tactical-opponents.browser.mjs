import assert from "node:assert/strict";
import { join } from "node:path";
import sharp from "sharp";
import { fixtureId } from "./football-rating-test-support.mjs";

const team = (id, name, short_name = null, fields = {}) => ({
  id: fixtureId(1000 + id), name, short_name, is_ksw: false, logo_url: null, ...fields,
});
const english = team(1, "Amber Valley United International Football Academy", "AVU", { logo_url: "/globe.svg" });
const thai = team(2, "สโมสรฟุตบอลสายลมตะวันออกและเพื่อนร่วมทาง", "สลต");
const numberedReal = team(3, "ทีมทดสอบ 3", "TR3");
const visible = [
  english, team(4, "Blue River"), team(5, "Testimonial United", "TTU"), team(12, "Violet Ridge", "VR"), thai,
  ...Array.from({ length: 120 }, (_, i) => team(100 + i, "Training Club " + (101 + i), "TC" + (101 + i))),
];
const hidden = [
  team(6, "Cedar Park", "HCP"), team(7, "ทีมทดสอบ 1", "H01"),
  team(8, "Home Identity", "HID", { is_ksw: true }), team(9, "Home Abbreviation", "KSW"),
  team(10, "Home คลองสามวา"), numberedReal, team(13, " ทีมทดสอบสำรอง"), team(11, "West Cape", "HWC"),
];
const tagged = new Map([[hidden[0].id, "test"], [hidden.at(-1).id, "test"], [numberedReal.id, "real"], [english.id, "real"]]);
const eligible = [...visible, hidden[0], hidden[1], ...hidden.slice(5)];
const forbidden = ["team_admin_classifications", "classification", "fixture-service-only", "server-only-canary",
  ...hidden.flatMap(t => [t.id, t.name])];

export function opponentFixture() {
  let failed = false;
  const reads = { public: 0, private: 0 };
  const requests = [];
  return {
    reads,
    fail(value) { failed = value; },
    respond(url, headers) {
      if (url.pathname === "/rest/v1/teams") {
        reads.public++;
        requests.push({ key: headers.get("apikey"), select: url.searchParams.get("select"), order: url.searchParams.get("order") });
        return Response.json([...visible, ...hidden].map(t => ({ ...t, extra: "server-only-canary" })));
      }
      reads.private++;
      const ids = url.searchParams.get("team_id")?.match(/^in\.\((.*)\)$/)?.[1].split(",") ?? [];
      requests.push({ key: headers.get("apikey"), select: url.searchParams.get("select"), count: headers.get("prefer"), ids });
      const rows = ids.filter(id => tagged.has(id)).map(team_id => ({ team_id, classification: tagged.get(team_id) }));
      // A successful first batch never authorizes showing partial choices on a later failure.
      if (failed && ids.includes(hidden.at(-1).id)) return Response.json({ message: "server-only-canary" }, { status: 400 });
      return Response.json(rows, { headers: { "Content-Range": rows.length ? `0-${rows.length-1}/${rows.length}` : "*/0" } });
    },
    async checkPayloads(get, linkedCookie, adminCookie) {
      for (const [cookie, allowed] of [["", false], ["ksw-member-session=" + "0".repeat(64), false], [linkedCookie, true], [adminCookie, true]]) {
        for (const headers of [{}, { RSC: "1" }]) {
          requests.length = 0;
          const { body, status, rosterRead } = await get({ ...headers, cookie });
          assert.equal(status, allowed ? 200 : 307);
          assert.equal(rosterRead, allowed);
          if (!allowed) assert.equal(requests.length, 0);
          else {
            assert.deepEqual(requests.shift(), { key: "fixture-only", select: "id,name,short_name,logo_url,is_ksw", order: "name.asc" });
            assert(requests.length > 1);
            for (const request of requests) {
              assert.equal(request.key, "fixture-service-only");
              assert.equal(request.select, "team_id,classification");
              assert.equal(request.count, "count=exact");
            }
            assert.deepEqual(requests.flatMap(r => r.ids), eligible.map(t => t.id));
          }
          for (const token of forbidden) assert(!body.includes(token), "private metadata or excluded team in response: " + token);
          for (const t of visible) assert.equal(body.includes(t.id), allowed);
        }
      }
      this.fail(true);
      const { body } = await get({ cookie: linkedCookie, RSC: "1" });
      for (const token of [...forbidden, ...visible.map(t => t.id)]) assert(!body.includes(token));
      this.fail(false);
      console.log("PASS HTML + Flight scope, guest/denied zero reads, member/Admin equivalence, later batch fails closed");
    },
  };
}

const copy = {
  th: ["คู่แข่ง", "ไม่มีคู่แข่ง", "ค้นหาชื่อทีมหรือชื่อย่อ", "ล้างคำค้นทีม", "ไม่พบทีมที่ตรงกับคำค้น", "ปิดแผง", "เครื่องมือ"],
  en: ["Opponent", "No Opponent", "Search team name or abbreviation", "Clear team search", "No matching teams", "Close panel", "Tools"],
  "zh-Hans": ["对手", "无对手", "搜索队名或简称", "清除球队搜索", "没有匹配的球队", "关闭面板", "工具"],
};

export async function verifyOpponentPicker({ browser, opponents, isolate, visit, output }) {
  for (const [width, height, locale] of [
    [320, 700, "th"], [390, 844, "th"], [768, 1024, "zh-Hans"],
    [1280, 800, "en"], [1440, 900, "th"], [1100, 510, "en"],
  ]) {
    const mobile = width < 1024;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, reducedMotion: "reduce" });
    try {
      await isolate(context, locale);
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      const [label, none, search, clear, empty, close, tools] = copy[locale];
      const button = name => page.getByRole("button", { name, exact: true });
      const click = target => mobile ? target.tap() : target.click();
      const trigger = button(label);
      const panel = page.getByRole("dialog", { name: label, exact: true });
      const input = panel.getByRole("combobox", { name: search });
      const list = panel.getByRole("listbox");
      const options = list.getByRole("option");
      const current = page.locator("#opponent-current");
      const heading = page.locator('main h2[title^="KSW L.C."]');
      const formation = page.locator("main select");
      const pitch = page.locator(".lineup-premium-pitch");
      const mode = page.locator('main [role="switch"]').first();
      const undo = page.locator('main button[title]').filter({ hasText: /Undo|ย้อนกลับ|撤销/ });
      const snapshot = () => pitch.evaluate(el => {
        const r = el.getBoundingClientRect();
        return {
          players: [...el.querySelectorAll(".lineup-marker")].map(b => [b.ariaLabel, b.textContent, b.parentElement.style.left, b.parentElement.style.top]),
          pitch: [r.x + scrollX, r.y + scrollY, r.width, r.height],
          zones: !!el.querySelector(".pointer-events-none.absolute.inset-4.z-10"),
        };
      });
      async function photo(stage) {
        if (!output) return;
        await page.mouse.move(0, 0);
        await sharp(await page.screenshot({ animations: "disabled" })).webp({ quality: 86 })
          .toFile(join(output, `opponent-${width}-${stage}.webp`));
      }
      const open = async () => {
        await click(trigger);
        await input.waitFor();
        assert(await input.evaluate(el => el === document.activeElement));
        assert.equal(await input.inputValue(), "");
        assert.equal(await options.count(), visible.length + 1);
      };
      const closed = async expected => {
        await panel.waitFor({ state: "hidden" });
        assert(await trigger.evaluate(el => el === document.activeElement));
        assert.equal(await current.textContent(), expected);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      };
      await visit(page);
      await page.evaluate(() => document.fonts.ready);
      const reads = { ...opponents.reads };
      await click(page.locator("#studio-marker-0"));
      await click(page.locator(".lineup-picker-scroll").getByRole("button", { name: /^#3 / }));
      await page.locator(".lineup-marker-selected").waitFor();
      await click(mode);
      if (mobile) await click(button(tools));
      const zones = page.locator('main [role="switch"]').last();
      assert(await zones.isChecked());
      assert((await snapshot()).zones);
      await click(zones);
      if (mobile) await click(button(close));
      const slot = page.locator("#studio-marker-6");
      const initial = await snapshot();
      await slot.press("ArrowRight");
      const moved = await snapshot();
      assert(!moved.zones);
      assert.notDeepEqual(moved.players, initial.players);

      await open();
      assert.deepEqual(await options.locator("span").allTextContents(), [none, ...visible.map(t => t.name)]);
      assert(await panel.evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight && el.scrollWidth <= el.clientWidth;
      }));
      assert(await list.evaluate(el => el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth));
      if ([320, 768, 1440].includes(width)) await photo("list");
      await input.press("ArrowUp");
      await page.waitForFunction(() => document.querySelector('dialog [role="listbox"]').scrollTop > 0);
      assert.equal(await input.getAttribute("aria-activedescendant"), await options.last().getAttribute("id"));
      await input.press("Enter");
      await closed(visible.at(-1).name);
      await open();
      await page.waitForFunction(() => document.querySelector('dialog [role="listbox"]').scrollTop > 0);
      await input.press("ArrowDown");
      if (width === 390) {
        // Simulate a software keyboard shrinking only the visual viewport.
        await page.evaluate(() => {
          Object.defineProperty(visualViewport, "height", { configurable: true, value: 358 });
          visualViewport.dispatchEvent(new Event("resize"));
        });
        const box = await panel.boundingBox();
        assert(box.y >= 0 && box.y + box.height <= 358);
        assert((await list.boundingBox()).height >= 90);
        await page.evaluate(() => {
          delete visualViewport.height;
          visualViewport.dispatchEvent(new Event("resize"));
        });
      }
      await input.fill("ทีมทดสอบ");
      assert.equal(await options.count(), 0);
      await input.fill("zz-no-match");
      assert.equal(await options.count(), 0);
      assert.equal(await panel.getByRole("status").innerText(), empty);
      if (width === 320) await photo("empty");
      await input.press("Enter");
      assert.equal(await current.textContent(), visible.at(-1).name);
      await click(button(clear));
      assert.equal(await options.count(), visible.length + 1);
      await input.fill("สายลม");
      assert.equal(await options.count(), 1);
      await click(options.first());
      await closed(thai.name);
      assert.deepEqual(await snapshot(), moved);

      await formation.selectOption("4-4-2");
      const changed = await snapshot();
      assert(await undo.isVisible());
      await open();
      await input.fill("สลต");
      assert.equal(await options.first().getAttribute("aria-selected"), "true");
      await input.fill("blue river");
      assert.equal(await options.count(), 1);
      await input.press("Escape");
      await closed(thai.name);
      await open();
      if (mobile) await page.touchscreen.tap(3, 3);
      else await page.mouse.click(3, 3);
      await closed(thai.name);
      await open();
      await click(button(close));
      await closed(thai.name);

      await open();
      await input.fill("  vAlLeY ");
      assert.equal(await options.count(), 1);
      if (width === 390) await photo("search");
      await input.fill("aVu");
      assert.equal(await options.count(), 1);
      if (width === 1280) await photo("short");
      if (mobile) await click(options.first());
      else await input.press("Enter");
      await closed(english.name);
      assert.equal(await heading.getAttribute("title"), "KSW L.C. vs " + english.name);
      await heading.locator("..").locator("img").evaluate(img => img.decode());
      assert.equal(await formation.inputValue(), "4-4-2");
      assert.deepEqual(await snapshot(), changed);
      assert(await mode.isChecked());
      if ([390, 1280].includes(width)) await photo("selected");
      await click(undo);
      assert.equal(await formation.inputValue(), "4-3-3");
      assert.deepEqual(await snapshot(), moved);
      assert.equal(await current.textContent(), english.name);
      await open();
      await click(list.getByRole("option", { name: none, exact: true }));
      await closed(none);
      assert.equal(await heading.getAttribute("title"), "KSW L.C.");
      assert.deepEqual(await snapshot(), moved);
      assert.deepEqual(opponents.reads, reads);
      if (width === 390) {
        opponents.fail(true);
        await visit(page);
        assert(await trigger.isDisabled());
        assert.match(await page.locator("#opponent-unavailable").innerText(), /โหลดหน้าใหม่/);
        await photo("unavailable");
        await click(page.locator("#studio-marker-0"));
        await click(page.locator(".lineup-picker-scroll").getByRole("button", { name: /^#3 / }));
        assert.equal(await page.locator(".lineup-marker-selected").count(), 1);
        opponents.fail(false);
        await visit(page);
        assert(await trigger.isEnabled());
      }
      assert.deepEqual(errors, []);
      console.log("PASS picker", width, height, locale, "search/scroll/dismiss/select/clear, no reads, exact pitch/players/coordinates/switches/Undo");
    } finally {
      await context.close();
    }
  }
}
