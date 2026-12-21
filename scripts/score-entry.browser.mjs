import assert from "node:assert/strict";

// Run via the competition-center harness with --competition-center --score-entry.
export async function checkScores({ p, visit, capture, size, fit, cup, writes }) {
  const match = (ref) => cup.current.slots.find((s) => s.ref === ref).match;
  const row = (ref) => p.locator(".cc-fixtures [data-ref='" + ref + "']");
  const search = p.locator(".cc-fixture-filter input[type=search]");
  const open = async () => {
    await visit("/admin/competitions/" + cup.id, "th");
    await p.locator(".cw-picker select").selectOption("program");
    await search.waitFor();
  };
  const enter = async (ref, scores, inspect = false) => {
    await search.fill("#" + ref);
    const before = match(ref);
    const ids = [before.home_team_id, before.away_team_id];
    const names = ids.map((id) => cup.tables.teams.find((t) => t.id === id).name);
    const item = p.locator(".cc-fixtures li").filter({ has: p.locator("[data-ref='" + ref + "']") });
    const inputs = item.getByRole("spinbutton");
    const save = item.getByRole("button", { name: "บันทึกผล", exact: true });
    for (const team of names) assert((await row(ref).innerText()).includes(team));
    await row(ref).tap();
    assert.equal(await item.locator("label").count(), 2);
    for (const team of names) assert(await row(ref).getByText(team, { exact: true }).evaluate(
      (el) => el.getBoundingClientRect().width <= 1,
    ));
    assert.deepEqual(await item.locator("label").allTextContents(), names);
    assert.doesNotMatch(await item.innerText(), /เจ้าบ้าน|ทีมเยือน/);
    assert.equal(await inputs.count(), 2);
    assert(await save.isDisabled());
    for (const [i, value] of scores.entries()) {
      const field = item.getByRole("spinbutton", {
        name: (i < 2 ? "สกอร์" : "จุดโทษ") + " · " + names[i % 2], exact: true,
      });
      assert.equal(await field.getAttribute("inputmode"), "numeric");
      assert.equal(await field.inputValue(), "");
      if (i === 0) await field.focus();
      else await p.keyboard.press("Tab");
      assert(await field.evaluate((e) => e === document.activeElement));
      if (i === 3) {
        await field.fill(String(scores[2]));
        assert(await save.isDisabled(), "level shootout cannot be saved");
        await field.clear();
      }
      await p.keyboard.type(String(value));
      if (i === 0) assert.equal(await inputs.count(), 2, "blank is not zero");
      if (i < scores.length - 1) assert(await save.isDisabled());
    }
    assert.equal(await inputs.count(), scores.length);
    assert(await save.isEnabled());
    if (inspect) {
      for (const width of [320, 390, 1440]) {
        await size(width);
        await fit();
        await item.evaluate((li) => li.scrollIntoView({ block: "center", behavior: "instant" }));
        const bounds = await item.boundingBox();
        assert(bounds.y >= 0 && bounds.y + bounds.height <= p.viewportSize().height);
        const boxes = await inputs.evaluateAll((fields) => fields.map((e) => e.getBoundingClientRect().toJSON()));
        for (const [i, box] of boxes.entries()) {
          assert(box.height >= 44 && box.height === boxes[0].height);
          assert(Math.abs(box.width - boxes[0].width) < 1);
          assert.equal(box.x, boxes[i % 2].x);
          assert.equal(box.y, boxes[i - i % 2].y);
        }
        assert(boxes[0].right < boxes[1].left);
        if (boxes.length === 4) {
          assert(boxes[2].top > boxes[0].bottom);
          assert(await item.getByText("จุดโทษ", { exact: true }).isVisible());
        }
        if (scores.length === 4 || width === 390)
          await capture((scores.length === 4 ? "shootout-" : "score-") + width);
      }
      await size(390);
    }
    const prior = writes();
    await save.evaluate((b) => { b.click(); b.click(); });
    await p.waitForFunction((ref) => document.activeElement?.dataset.ref === String(ref), ref);
    assert.equal(writes(), prior + 1);
    assert.equal(await search.inputValue(), "#" + ref);
    const after = match(ref);
    assert.deepEqual([after.home_team_id, after.away_team_id], ids);
    assert.deepEqual([after.home_score, after.away_score, after.penalty_home_score, after.penalty_away_score],
      [scores[0], scores[1], scores[2] ?? null, scores[3] ?? null]);
    if (scores.length === 4) assert.equal(after.winner_team_id, ids[scores[2] > scores[3] ? 0 : 1]);
  };

  await open();
  assert(await row(86).isDisabled());
  await enter(1, [2, 1], true);
  await enter(3, [0, 3]);
  await enter(4, [0, 0]);
  await row(4).click();
  await p.locator(".cc-fixtures input").first().fill("1");
  await p.getByText("ตรวจผลกระทบ", { exact: true }).click();
  assert(await p.getByText("ยืนยันแก้ผล", { exact: true }).isDisabled());
  assert.equal(writes(), 3);
  await cup.advanceTo(86);
  await open();
  await enter(86, [0, 0, 3, 5], true);
  await cup.advanceTo(107);
  await open();
  await enter(107, [1, 1, 5, 4]);
  assert.equal(writes(), 5);
  console.log("PASS bound names, 320/390/1440, keyboard, 2-1 / 0-3 / 0-0, knockout + bronze, guards and focus");
}
