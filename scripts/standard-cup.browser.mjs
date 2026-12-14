import assert from "node:assert/strict";

// The optional browser run is wired exclusively to the test's disposable PostgreSQL cluster.
let cup;
export function useLocalCluster(context) {
  cup = context;
}

export async function fixture(req, res, url, table, leagues) {
  assert(cup, "Run via scripts/standard-cup.test.mjs with KSW_CUP_BROWSER=1");
  const send = (value) => {
    res.end(JSON.stringify(value));
    return true;
  };
  const rows = (values) => send(req.headers.accept?.includes("vnd.pgrst.object") ? (values[0] ?? null) : values);
  if (table === "apply_standard_cup" || table === "standard_cup_state") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body);
    assert.equal(input.p_id, cup.id);
    if (table === "apply_standard_cup") {
      const n = await cup.write({ revision: input.p_revision }, input.p_change);
      await cup.refresh();
      return send(Number(n));
    }
    return send(cup.current);
  }
  if (!["GET", "HEAD"].includes(req.method)) return false;
  if (table === "leagues")
    return rows([{ ...leagues[5], id: cup.id, season_status: cup.current.completed ? "completed" : "active" }]);
  if (
    ![
      "teams",
      "competition_teams",
      "competition_groups",
      "competition_knockout_configs",
      "matches",
      "competition_bracket_nodes",
      "competition_knockout_partitions",
    ].includes(table)
  )
    return false;
  const fields = url.searchParams;
  let data = cup.tables[table];
  if (table === "competition_teams")
    data = data.map((t) => ({ ...t, teams: cup.tables.teams.find((v) => v.id === t.team_id) }));
  for (const k of ["id", "competition_stage", "status", "competition_id", "league_id"]) {
    const filter = fields.get(k);
    if (filter?.startsWith("eq.")) data = data.filter((t) => t[k] === filter.slice(3));
    if (filter?.startsWith("in.(")) data = data.filter((t) => filter.slice(4, -1).split(",").includes(t[k]));
  }
  return rows(data);
}

export async function verify({ p, ctx, password, base, visit, capture }) {
  const path = "/admin/competitions/" + cup.id,
    publicPath = "/competitions/fixture-standard";
  const field = p.locator("main fieldset").filter({ hasText: "โปรแกรมผู้จัด" });
  const fit = async () =>
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [
            ...document.querySelectorAll(
              "main fieldset, main fieldset input, main fieldset button, #fixtures, #match-archive",
            ),
          ].every((e) => e.getBoundingClientRect().right <= innerWidth + 1),
      ),
    );
  await visit(path, "th", "/admin/login");
  await p.locator("input[type=password]").fill(password);
  await p.locator("main form button").click();
  await p.waitForURL(base + "/admin");
  const cdp = await ctx.newCDPSession(p);
  try {
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await p.setViewportSize({ width: 375, height: 820 });
    await visit(path, "th");
    await field.locator("summary").first().tap();
    await field.locator("textarea").fill(cup.lines);
    await field.getByRole("checkbox").check();
    await field.getByText("ตรวจตารางแข่งขัน", { exact: true }).tap();
    await field.getByText("ยืนยันโปรแกรม", { exact: false }).waitFor();
    assert.equal(await field.locator("li").count(), 80);
    await fit();
    await field.getByText("ยืนยันโปรแกรม", { exact: false }).tap();
    const search = field.locator('input[type="search"]');
    await search.waitFor();
    await search.fill("#107");
    assert.equal(await field.locator("li").count(), 1);
    assert(await field.locator("li button").isDisabled());
    await search.fill("#85");
    await field.locator("li button").first().tap();
    const inputs = field.locator('input[type="number"]');
    await inputs.first().fill("0");
    await inputs.last().fill("1");
    await field.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await fit();
    await capture("cup-mobile-score");
    await field.getByText("บันทึกผล", { exact: true }).tap();
    await field.getByText(/1\/80/).first().waitFor();
    await visit(publicPath, "th");
    await p.locator("#fixtures").waitFor();
    assert.equal(await p.locator("#fixtures li").count(), 80);
    assert.match(await p.locator("#fixtures").innerText(), /1\/80/);
    await p.locator("#fixtures").evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 84));
    await fit();
    await capture("cup-mobile-program");
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await p.setViewportSize({ width: 1440, height: 920 });
    await cup.finishGroups();
    await visit(path, "th");
    await field.getByText("ตรวจผู้ผ่านเข้ารอบ", { exact: true }).click();
    const approve = field.getByText("ยืนยันผลและอันดับเข้ารอบ", { exact: true });
    assert(await approve.isDisabled());
    const rulings = field.locator("select");
    assert.equal(await rulings.count(), 2);
    await rulings.nth(0).selectOption({ index: 2 });
    await rulings.nth(1).selectOption({ index: 1 });
    await field.locator("input:not([type])").fill("Synthetic decision");
    await approve.evaluate((e) =>
      window.scrollTo(0, e.getBoundingClientRect().bottom + scrollY - innerHeight + 80),
    );
    await fit();
    await capture("cup-desktop-decision");
    await approve.click();
    await field.getByText("ทบทวนอันดับเข้ารอบ", { exact: true }).waitFor();
    await cup.advance();
    await visit(path, "th");
    await search.fill("#104");
    await field.locator("li button").first().click();
    await inputs.first().fill("0");
    await inputs.nth(1).fill("2");
    await field.getByText("ตรวจผลกระทบ", { exact: true }).click();
    await field.getByText(/#107, #109/).waitFor();
    await fit();
    await capture("cup-desktop-correction");
    await cup.finish();
    await visit(publicPath, "th");
    await p.locator("#match-archive").waitFor();
    assert.equal(await p.locator("#match-archive li").count(), 80);
    assert.match(await p.locator("#match-archive").innerText(), /80\/80/);
    await fit();
    await p
      .locator("#match-archive")
      .evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 90));
    await capture("cup-desktop-archive");
    await visit("/competitions", "th");
    await p
      .getByText(/80\/80/)
      .first()
      .waitFor();
    await p
      .getByText(/อันดับ 3 Team/)
      .first()
      .waitFor();
    console.log(
      "PASS synthetic Next UI: 375 touch, 1440 desktop, preview, save, adjudication, corrections and public 1/80 -> 80/80",
    );
  } finally {
    await cdp.detach();
  }
}
