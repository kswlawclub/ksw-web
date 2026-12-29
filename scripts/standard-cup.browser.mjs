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
    return rows([{ ...leagues[5], id: cup.id, slug: cup.slug ?? leagues[5].slug, season_status: cup.current.completed ? "completed" : "active" }]);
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
  const field = p.locator("main fieldset").filter({ hasText: /โปรแกรมผู้จัด|เลื่อนกำหนดการแข่งขัน/ });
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
    await p.locator(".cw-picker select").selectOption("qualification");
    assert.match(await p.locator("#cup-qualification").innerText(), /ประมาณการ[\s\S]*79/);
    await p.locator(".cw-picker select").selectOption("program");
    await field.locator("summary").first().tap();
    await field.locator("textarea").fill(cup.lines);
    await p.locator(".cw-picker select").selectOption("group-stage");
    await p.locator(".cw-picker select").selectOption("program");
    assert.equal(await field.locator("textarea").inputValue(),cup.lines);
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
    const move = field.getByRole("button", { name: "เลื่อนกำหนดการแข่งขัน" });
    const add = field.getByLabel("เพิ่มคู่ที่ต้องการเลื่อน");
    const confirmMove = field.getByRole("button", { name: "ยืนยันกำหนดการใหม่" });
    await move.tap();
    await add.selectOption("107");
    await field.getByLabel("วันที่", { exact: true }).fill("2027-01-11");
    await field.locator('input').and(field.getByLabel("สนาม", { exact: true })).fill("Field 6");
    await add.selectOption("85");
    await field.locator('input').and(field.getByLabel("สนาม", { exact: true })).last().fill("Field 2");
    assert(await confirmMove.isDisabled());
    await field.getByLabel("เหตุผลการเลื่อนนัด").fill("Synthetic venue change");
    await confirmMove.tap();
    assert.match(await field.getByRole("alert").innerText(), /สนามซ้อน/);
    await field.locator('input').and(field.getByLabel("สนาม", { exact: true })).last().fill("Field 7");
    await field.getByLabel("เวลาเริ่ม").last().fill("12:35");
    await field.getByLabel("เวลาจบ").last().fill("13:28");
    await field.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70));
    await fit();
    await capture("cup-mobile-amendment");
    await confirmMove.tap();
    await search.waitFor();
    assert.match(await field.locator("li").filter({ hasText: "#107" }).innerText(), /11\/01.*Field 6/);
    await search.fill("#85");
    await field.locator("li button").first().tap();
    const inputs = field.locator('input[type="number"]');
    await inputs.first().fill("0");
    await inputs.last().fill("1");
    await field.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await fit();
    await capture("cup-mobile-score");
    await field.getByText("บันทึกผล", { exact: true }).tap();
    await p.locator(".cc-meter").getByText(/1\/80/).waitFor();
    await move.tap();
    assert.equal(await add.locator('option[value="85"]').count(), 0);
    await visit(publicPath, "th");
    await p.locator('main nav a[href="#view=program"]').click();
    await p.locator("#fixtures").getByRole("button", { name:"ล้างตัวกรอง" }).click();
    assert.equal(await p.locator("#fixtures li").count(), 80);
    assert.equal(await p.locator('#fixtures [data-state="finished"]').count(), 1);
    assert.match(await p.locator("#fixtures li").last().innerText(), /#107[\s\S]*Field 6/);
    assert.match(await p.locator("#fixtures li").filter({ hasText: "#85" }).innerText(), /12:35–13:28[\s\S]*Field 7/);
    await p.locator("#fixtures").evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 84));
    await fit();
    await capture("cup-mobile-program");
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await p.setViewportSize({ width: 1440, height: 920 });
    await cup.finishGroups();
    if (cup.slug) {
      await verifyGeneral({ p, field, path, visit, capture });
      return;
    }
    await visit(path, "th");
    await field.getByText("ตรวจผู้ผ่านเข้ารอบ", { exact: true }).click();
    const approve = field.getByText("ยืนยันผลและอันดับเข้ารอบ", { exact: true });
    assert(await approve.isDisabled());
    const rulings = field.locator("label select");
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
    await p.locator(".cc-organizer").getByText("ทบทวนอันดับเข้ารอบ", { exact: true }).waitFor();
    assert.equal(await p.locator(".cw-picker select").inputValue(), "qualification");
    await cup.advance();
    await visit(path, "th");
    await p.locator('[data-panel="program"]').click();
    await search.fill("#104");
    await field.locator("li button").first().click();
    await inputs.first().fill("0");
    await inputs.nth(1).fill("2");
    await field.getByText("ตรวจผลกระทบ", { exact: true }).click();
    await field.getByText(/#107, #109/).waitFor();
    await fit();
    await capture("cup-desktop-correction");
    await cup.finish();
    await visit(path, "th");
    await p.locator("#cup-champion").waitFor();
    const top = await p.locator("#cup-champion strong").allInnerTexts();
    assert.equal(top.length,3);
    assert.deepEqual(top,[109,109,107].map((ref,i)=>{
      const f = cup.current.slots.find(s=>s.ref===ref).match;
      return cup.tables.teams.find(t=>t.id === (i===0?f.home_team_id:f.away_team_id)).name;
    }));
    await capture("results-1440");
    await visit(publicPath, "th");
    await p.locator("#match-archive").waitFor();
    assert.equal(await p.locator("#match-archive li").count(), 80);
    assert.match(await p.locator("#match-archive").innerText(), /80\/80/);
    const honor = p.locator("#champion-summary");
    const summary = await honor.innerText();
    // Independent expectation: 63 group goals + 14 title-path goals + 4 final + 4 bronze, no shootout.
    assert.match(summary, /80 แมตช์/);
    assert.doesNotMatch(summary, /64 แมตช์/);
    assert.match(summary, /85 ประตูรวม/);
    assert.match(await p.locator("#season-story").innerText(), /80 นัด/);
    const teamName = (id) => cup.tables.teams.find((t) => t.id === id).name;
    const final = cup.current.slots.find((s) => s.ref === 109).match;
    const bronze = cup.current.slots.find((s) => s.ref === 107).match;
    assert.equal(await honor.getByText(teamName(final.home_team_id), { exact: true }).count(), 1);
    assert(summary.includes("รองชนะเลิศ: " + teamName(final.away_team_id)));
    assert(summary.includes("อันดับ 3 " + teamName(bronze.away_team_id)));
    const rank = p.locator("#ksw-tournament-summary").getByText("อันดับกลุ่ม", { exact: true });
    assert.equal(await rank.locator("..").locator("p").last().innerText(), "2");
    assert.match(await p.locator("#match-archive li").last().innerText(), /#107.*Field 6/);
    await honor.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 90));
    await capture("cup-desktop-honor");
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
    console.log("PASS 375 touch batch move + collision, public amended schedule, 1440 desktop honor: 80 matches / 85 goals / 3 placements / official KSW rank 2");
  } finally {
    await cdp.detach();
  }
}

async function verifyGeneral({ p, field, path, visit, capture }) {
  const publicPath = "/competitions/" + cup.slug;
  const showGroup = async name => {
    await visit(publicPath, "th");
    await p.locator('main nav a[href="#view=standings"]').click();
    await p.locator('nav a[href*="group="]').getByText(name, { exact: true }).first().click();
    await p.locator("main table").first().scrollIntoViewIfNeeded();
  };
  const pending = async (group, label, count) => {
    await showGroup(group);
    const rows = p.locator("main tbody tr").filter({hasText:label});
    await rows.first().waitFor();
    assert.equal(await rows.count(), count);
    assert.deepEqual(await rows.locator("td:first-child").allTextContents(),Array(count).fill("–"));
    assert.equal(await p.locator("main tbody tr").filter({hasText:"ผ่านเข้ารอบ"}).count(),0);
    await capture("general-group-"+group);
  };
  await pending("E","รอจับสลาก",2);
  await pending("G","รอคำตัดสินผู้จัด",4);
  await visit(path,"th");
  await field.getByText("ตรวจผู้ผ่านเข้ารอบ",{exact:true}).click();
  const approve=field.getByText("ยืนยันผลและอันดับเข้ารอบ",{exact:true});
  const fields=field.locator("label").filter({has:p.locator("select")});
  assert.equal(await fields.filter({hasText:"รอจับสลาก"}).count(),3);
  assert.equal(await fields.filter({hasText:"รอคำตัดสินผู้จัด"}).count(),2);
  const pick=(seed,name)=>fields.filter({hasText:seed}).locator("select").selectOption({label:name});
  await pick("A / 1","Team A5");
  await pick("A / 2","KSW A4");
  await pick("E / 2","Team E2");
  await pick("G / 1","Team G4");
  await pick("G / 2","Team G4");
  await field.getByText(/ผู้ผ่านเข้ารอบซ้ำ/).waitFor();
  assert(await approve.isDisabled());
  await pick("G / 2","Team G3");
  assert(await approve.isDisabled());
  await field.locator("input:not([type])").fill("Synthetic organizer decision");
  await fields.first().scrollIntoViewIfNeeded();
  await capture("general-approval");
  await approve.click();
  await p.locator(".cc-organizer").getByText("ทบทวนอันดับเข้ารอบ",{exact:true}).waitFor();
  assert.equal(cup.current.snapshot.length,16);
  for (const [code,name] of [["@E2","Team E2"],["@G1","Team G4"],["@G2","Team G3"]]) {
    const slot=cup.current.slots.find(s=>s.home===code || s.away===code);
    assert.equal(slot.match[slot.home===code?"home_team_id":"away_team_id"], cup.current.teams.find(t=>t.name===name).team_id);
  }
  await showGroup("E");
  const second=p.locator("main tbody tr").filter({hasText:"Team E2"});
  assert.equal(await second.locator("td").first().innerText(),"2");
  assert.match(await second.innerText(),/ผ่านเข้ารอบ/);
  assert.equal(await p.locator("main tbody tr").filter({hasText:"รอจับสลาก"}).count(),0);
  await capture("general-approved");
  console.log("PASS scoped public and admin ranking, duplicate guard, reason, approved snapshot and R16 teams");
}
