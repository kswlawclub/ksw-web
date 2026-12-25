import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

export async function swipe(page, cdp, touch, box) {
  const x = box.x + box.width * 0.72;
  const y = box.y + box.height * 0.8;
  if (touch) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 7; i++) {
      const dy = Math.min(245, box.height * 0.65) * i / 7;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - dy }] });
      await delay(17);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 980);
  }
  await delay(180);
}

// Simulate a keyboard shrinking and panning the visual viewport, not the layout viewport.
export async function keyboardViewport(page, open) {
  await page.evaluate(shown => {
    const viewport = window.visualViewport;
    if (shown) {
      Object.defineProperties(viewport, {
        height: { configurable: true, value: 348 },
        offsetTop: { configurable: true, value: 44 },
      });
    } else {
      delete viewport.height;
      delete viewport.offsetTop;
    }
    viewport.dispatchEvent(new Event("resize"));
    viewport.dispatchEvent(new Event("scroll"));
  }, open);
}

async function metrics(dialog) {
  return dialog.evaluate(el => {
    const body = el.querySelector(".sp-body") ?? el.querySelector(".sp-fields");
    const rect = selector => el.querySelector(selector).getBoundingClientRect();
    const top = rect("header"), bottom = rect("footer"), last = rect(".sp-settings");
    const field = body.getBoundingClientRect();
    const viewport = window.visualViewport;
    return {
      scroll: body.scrollTop, range: body.scrollHeight - body.clientHeight,
      end: Math.round(last.bottom), footer: Math.round(bottom.top),
      visible: top.top >= viewport.offsetTop - 1 && bottom.bottom <= viewport.offsetTop + viewport.height + 1,
      fits: el.scrollWidth <= el.clientWidth + 1 && body.scrollWidth <= body.clientWidth + 1 &&
        field.top >= top.bottom - 1 && field.bottom <= bottom.top + 1,
      root: window.scrollY,
      box: { x: field.left, y: field.top, width: field.width, height: field.height },
    };
  });
}

export async function checkSponsorScroll({ p, ctx, capture, choose, rows, expectDialog }) {
  const before = process.argv.includes("--baseline");
  const cdp = await ctx.newCDPSession(p);
  const dialog = p.locator(".sp-dialog[open]");
  const sizes = before ? [[1280,650],[320,568]] : [[1280,650],[320,568],[390,844],[1440,768],[960,512]];
  const file = { name: "ธารา-Community-Partners-Foundation-Brand-Identity-Long-Name.svg",
    mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><circle cx="60" cy="40" r="37" fill="#133c56"/><text x="60" y="48" text-anchor="middle" font-size="22" fill="white">TC</text></svg>') };
  for (const [width, height] of sizes) {
    const touch = width < 600;
    await p.setViewportSize({ width, height });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: touch });
    if (width === 960) await cdp.send("Emulation.setDeviceMetricsOverride", {
      width, height, screenWidth:1440, screenHeight:768, deviceScaleFactor:1.5, mobile:false,
    });
    if (width === 1440) await choose("en");
    for (const edit of [false, true]) {
      const opener = edit ? rows.last().locator(".sp-edit") : p.locator(".sp-page .mc-heading button");
      await opener.evaluate(el => el.scrollIntoView({block:"center",behavior:"instant"}));
      const origin = await p.evaluate(() => scrollY);
      await opener.click();
      const name = dialog.locator("input").first();
      await name.fill("ธารา · Community Sports and Cultural Partnership");
      const picker = dialog.locator("input[type=file]");
      if (!before && width === 320 && edit) {
        await picker.setInputFiles({ name:"invalid.txt", mimeType:"text/plain", buffer:Buffer.from("test") });
        await dialog.getByRole("alert").waitFor();
        const error = await metrics(dialog);
        await swipe(p, cdp, touch, error.box);
        assert(error.visible && error.fits && (await metrics(dialog)).end <= error.footer + 1);
        await dialog.locator('header button').focus();
        await p.keyboard.press('Tab');
        assert(await name.evaluate(el => el === document.activeElement));
      }
      await picker.setInputFiles(file);
      await dialog.getByRole("alert").waitFor({ state:"hidden" });
      await dialog.locator('[type=submit]:enabled').waitFor();
      await dialog.locator('.sp-preview img[src^="blob:"]').evaluate(img => img.decode());
      const start = await metrics(dialog);
      let end = start;
      for (let i = 0; i < 9; i++) {
        await swipe(p, cdp, touch, end.box);
        const next = await metrics(dialog);
        if (next.range - next.scroll < 2 || end.scroll === next.scroll) { end = next; break; }
        end = next;
      }
      const mode = edit ? "edit" : "add";
      console.log(width, height, mode, "scroll/range", end.scroll, end.range, "last/footer", end.end, end.footer,
        "visible", end.visible, "fits", end.fits, "background", origin, end.root);
      if (!edit && [320,1280].includes(width)) await capture("sponsor-" + width + (before ? "-before" : "-after"));
      if (!before) {
        assert(end.visible && end.fits && end.end <= end.footer + 1);
        assert.equal(end.root, origin);
        assert(end.range < 2 || end.scroll > start.scroll);
        if (!touch) {
          await p.mouse.move(5, height / 2);
          await p.mouse.wheel(0, 850);
          await delay(120);
          assert.equal(await p.evaluate(() => scrollY), origin);
        }
        if (width === 390) {
          await keyboardViewport(p, true);
          let reduced = await metrics(dialog);
          for (let i=0; i<9 && reduced.range-reduced.scroll>1; i++) {
            await swipe(p,cdp,touch,reduced.box);
            reduced = await metrics(dialog);
          }
          assert(reduced.visible && reduced.fits && reduced.end <= reduced.footer + 1);
          assert.equal(reduced.root, origin);
          console.log("Keyboard 348px",mode,reduced.end,reduced.footer);
          await keyboardViewport(p, false);
        }
        await dialog.locator('header button').focus();
        await p.keyboard.press('Tab');
        assert(await name.evaluate(el => el === document.activeElement));
        for (let i = 0; i < 12; i++) {
          await p.keyboard.press("Tab");
          if (await dialog.locator(".sp-settings input:focus").count()) break;
        }
        assert.equal(await dialog.locator(".sp-settings input:focus").count(), 1);
        const tab = await metrics(dialog);
        assert(tab.end <= tab.footer + 1);
        await expectDialog(() => p.keyboard.press("Escape"), false);
        assert.match(await name.inputValue(), /Community/);
        assert.match(await dialog.locator(".sp-preview img").getAttribute("src"), /^blob:/);
      }
      await expectDialog(() => p.keyboard.press("Escape"), true);
      await dialog.waitFor({state:"detached"});
      await p.waitForFunction(trigger => trigger === document.activeElement, await opener.elementHandle());
      if (!before) assert.equal(await p.evaluate(() => scrollY), origin);
    }
  }
  await cdp.detach();
}
