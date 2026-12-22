import { completedRows, councilRows, review } from "./cup-workspace.browser.mjs";
const focused = process.argv.includes("--cup-workspace");
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import * as organizer from "./standard-cup.browser.mjs";
import { actualThai, handleFixture, registerRows } from "./admin-center.browser.mjs";

let cup,
  register,
  failClass = true,
  writes = 0;
export function bind(local) {
  cup = local;
  organizer.useLocalCluster(cup);
}

function synthetic(leagues) {
  const names = [
    "ลีกสานสัมพันธ์",
    "ถ้วยมิตรภาพ",
    "ฟุตบอลอุ่นเครื่อง",
    "ฟุตบอลสี่เส้า",
    "ฟุตบอลสภา สองดิวิชัน",
    "ฟุตบอลถ้วยสโมสร",
    "รายการทดสอบ",
  ];
  const original = leagues.map((l, i) => ({
    ...l,
    name: names[i],
    classification: ["real", "unknown", "real", "real", "unknown", "real", "test"][i],
    template_key: i === 4 ? "council_two_division" : i === 5 ? "ksw_standard" : null,
    start_date: "2027-01-12",
    end_date: null,
    season: "2027",
    season_status: i === 2 ? "upcoming" : i === 3 ? "completed" : "active",
    is_published: i === 0 || i === 3,
    team_count: [12, 0, 2, 4, 8, 4, 0][i],
    group_count: i === 4 || i === 5 ? 2 : null,
    progress: { total: [0, 0, 1, 4, 12, 2, 0][i], finished: [0, 0, 0, 4, 2, 1, 0][i] },
  }));
  if (focused) original[4].progress={total:17,finished:16};
  const main = {
    ...original[5],
    id: cup.id,
    slug: "matchday-2027",
    name: "ฟุตบอลถ้วยสัมพันธ์ ครั้งที่ 28",
    start_date: "2027-01-08",
    end_date: "2027-01-10",
    is_published: true,
  };
  return [
    main,
    ...original,
    ...Array.from({ length: 18 }, (_, i) => ({
      ...original[1],
      id: randomUUID(),
      name: "การแข่งขันฟุตบอลกระชับมิตรประจำฤดูกาล ครั้งที่ " + (i + 1),
      slug: "season-" + i,
      season: "2024",
    })),
  ];
}

export async function fixture(req, res, u, table, leagues) {
  register ??= synthetic(leagues);
  const id = u.searchParams.get("id")?.slice(3);
  if (table === "admin_competition_register") {
    assert(req.headers.authorization);
    if (!id) assert.equal(u.searchParams.get("limit"), "20");
    Object.assign(register[0], {
      progress: cup.metrics.progress,
      team_count: cup.metrics.team_count,
      group_count: cup.metrics.group_count,
    });
    return registerRows(res, u, register);
  }
  if (table === "competition_admin_classifications") {
    let raw = "";
    for await (const part of req) raw += part;
    const row = JSON.parse(raw);
    if (failClass) {
      failClass = false;
      res.statusCode = 409;
      res.end('{"message":"fixture failure"}');
      return true;
    }
    register.find((r) => r.id === row.competition_id).classification = row.classification;
    res.end(raw);
    return true;
  }
  if (table === "leagues" && req.method === "GET") {
    const selected = register.filter((c) => !id || c.id === id);
    res.end(JSON.stringify(req.headers.accept?.includes("vnd.pgrst.object") ? selected[0] : selected));
    return true;
  }
  if (table === "leagues") return handleFixture({ req, res, u, table, leagues: register });
  if (table === "apply_standard_cup") writes++;
  const scope = u.searchParams.get("competition_id") ?? u.searchParams.get("league_id");
  if (scope && scope !== "eq." + cup.id) {
    const l = register.find((r) => "eq." + r.id === scope);
    if (!l) return false;
    const groups = Array.from({ length: l.group_count || 0 }, (_, i) => ({
      id: l.id + "-g" + i,
      name: i ? "B" : "A",
      competition_id: l.id,
      sort_order: i,
      qualifiers_count: 2,
    }));
    const participants = cup.tables.teams
      .slice(0, l.team_count)
      .map((team, i) => ({
        id: l.id + "-p" + i,
        team_id: team.id,
        competition_id: l.id,
        is_active: true,
        display_order: i,
        group_id: groups[i % 2]?.id ?? null,
        teams: team,
      }));
    const pairs =
      groups.length === 2
        ? groups.flatMap((g) => {
            const ts = participants.filter((t) => t.group_id === g.id);
            return ts.flatMap((t, i) => ts.slice(i + 1).map((other) => [t, other]));
          })
        : participants.map((t, i) => [t, participants[(i + 1) % participants.length]]);
    const matches = pairs.slice(0, l.progress?.total ?? 0).map(([a, b], i) => ({
      id: l.id + "-m" + i,
      league_id: l.id,
      home_team_id: a.team_id,
      away_team_id: b.team_id,
      home_score: i < l.progress.finished ? 1 : null,
      away_score: i < l.progress.finished ? 0 : null,
      status: i < l.progress.finished ? "finished" : "scheduled",
      competition_stage: a.group_id ? "group" : "regular",
      match_date: "2027-01-12T06:00:00Z",
      group_id: a.group_id,
      venue: "Field 1",
    }));
    const bracket = focused && l.id===leagues[4].id ? councilRows(l,groups,participants,matches)
      : focused && l.id===leagues[5].id && l.season_status==="completed" ? completedRows(l,participants,matches) : {};
    const data = { competition_groups:groups, competition_teams:participants, matches, ...bracket }[table];
    if (data) {
      const selected = data.filter(row=>["knockout_partition_key","partition_key","competition_stage"].every(key=>{
        const filter=u.searchParams.get(key);
        return !filter?.startsWith("eq.") || filter.slice(3) === row[key];
      }));
      res.end(JSON.stringify(req.headers.accept?.includes("vnd.pgrst.object") ? selected[0] : selected));
      return true;
    }
    return false;
  }
  if (table === "standard_cup_state" || table === "apply_standard_cup" || scope || table === "teams")
    return organizer.fixture(req, res, u, table, leagues);
  return false;
}

export async function verify({ p, ctx, base, password, visit, choose, capture, leagues }) {
  const path = "/admin/competitions";
  const size = (w) => p.setViewportSize({ width: w, height: w < 600 ? 844 : 930 });
  const rows = p.locator(".cc-row"),
    filters = p.locator(".cc-filters select"),
    search = p.locator(".cc-search input");
  const fit = async () => {
    await p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    const bad = await p.evaluate(() =>
      [...document.querySelectorAll("main :is(button,input,select,summary,a,h1,article,fieldset):not([hidden])")]
        .filter((e) => {
          const b = e.getBoundingClientRect();
          return b.width && (b.right > innerWidth + 1 || b.left < -1) && !e.closest(".overflow-x-auto");
        })
        .map((e) => e.tagName + "." + String(e.className).slice(0, 42)),
    );
    assert.deepEqual(bad, []);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  };
  const waitRows = (n) =>
    p.waitForFunction(
      (n) => document.querySelectorAll(".cc-row").length === n && !document.querySelector(".cc-error"),
      n,
    );
  await visit(path, "th", "/admin/login");
  await p.locator("input[type=password]").fill(password);
  await p.locator("main form button").click();
  await p.waitForURL(base + "/admin");
  if (process.argv.includes("--cup-filters")) {
    await visit(path+"/"+cup.id,"th");
    const form = p.locator(".cc-fixture-filter");
    const options = form.locator("select");
    const games = p.locator(".cc-fixtures li");
    await games.first().waitFor();
    assert.equal(await games.count(),80);
    const stages = await options.nth(2).locator("option").allTextContents();
    assert.deepEqual(stages.slice(3),[...[..."ABCDEFGH"].map(g=>"กลุ่ม "+g),
      "รอบ 16 ทีม","รอบก่อนรองชนะเลิศ","รอบรองชนะเลิศ","ชิงอันดับ 3","รอบชิงชนะเลิศ"]);
    for (const i of [0,1]) {
      const values = await options.nth(i).locator("option").evaluateAll(opts=>opts.slice(1).map(o=>o.value));
      assert.deepEqual(values,[...values].sort(new Intl.Collator("th",{numeric:true}).compare));
    }
    await options.nth(2).selectOption({label:"กลุ่ม A"});
    assert.equal(await games.count(),10);
    for (const w of [390,1440]) {
      await size(w);
      await fit();
      await form.evaluate(el=>window.scrollTo({top:el.getBoundingClientRect().top+scrollY-120,behavior:"instant"}));
      await capture("admin-filters-"+w);
    }
    assert.equal(writes,0);
    console.log("PASS Admin: date, field, A-H, sports rounds, actual filter and no writes");
    return;
  }
  if (process.argv.includes("--score-entry")) {
    const { checkScores } = await import("./score-entry.browser.mjs");
    return checkScores({ p, visit, capture, size, fit, cup, writes: () => writes });
  }
  if (focused) {
    await review({p,visit,capture,size,fit,cup,leagues,register});
    assert.equal(writes,0);
    await visit(path+"/"+cup.id,"th");
  } else {
  await visit(path, "th");
  await waitRows(20);
  await actualThai(ctx, p, ".mc-heading h1");
  for (const w of [320, 375, 390, 1280, 1440]) {
    await size(w);
    await fit();
    if (w === 390 || w === 1440) await capture("register-" + w);
  }
  assert.match(await rows.first().innerText(), /1\/80/);
  assert.equal(await rows.filter({ hasText: "รายการทดสอบ" }).count(), 0);
  await filters.nth(3).selectOption("test");
  await waitRows(1);
  assert.match(await rows.first().innerText(), /รายการทดสอบ/);
  await filters.nth(3).selectOption("unknown");
  await rows.filter({ hasText: "ฟุตบอลสภา สองดิวิชัน" }).waitFor();
  await filters.nth(0).selectOption("cup");
  await waitRows(20);
  await filters.nth(3).selectOption("real");
  await waitRows(2);
  await filters.nth(2).selectOption("published");
  await waitRows(1);
  await filters.nth(1).selectOption("upcoming");
  await p.locator(".cc-list > p").waitFor();
  await p.locator(".cc-total button").last().click();
  await waitRows(20);
  await search.fill("matchday-2027");
  await waitRows(1);
  await search.fill("2024");
  await waitRows(18);
  await search.fill("");
  await waitRows(20);
  await p.locator(".cc-pager button").last().click();
  await waitRows(5);
  await size(390);
  await rows.last().locator("a").scrollIntoViewIfNeeded();
  const scrolled = await p.evaluate(() => window.scrollY);
  assert(scrolled > 0);
  await rows.last().locator("a").click();
  await p.locator(".cc-back").click();
  await waitRows(5);
  await p.waitForFunction((y) => Math.abs(window.scrollY - y) < 2, scrolled);
  await p.locator(".cc-pager button").first().click();
  await waitRows(20);
  await size(375);
  await p.locator(".cc-filter-btn").click();
  await fit();
  await p.locator(".cc-filter-btn").click();
  await rows.first().locator("h2 button").click();
  const dialog = p.locator(".cc-dialog");
  await dialog.waitFor();
  await fit();
  await capture("details-375");
  await dialog.locator(".cc-actions button").first().click();
  const editor = p.locator(".mc-form-dialog");
  await editor.waitFor();
  await fit();
  await p.keyboard.press("Escape");
  for (const action of [1, 2]) {
    await rows.first().locator(".cc-go button").click();
    let canceled = false;
    p.once("dialog", async (d) => {
      canceled = d.type() === "confirm";
      await d.dismiss();
    });
    await dialog.locator(".cc-actions button").nth(action).click();
    assert(canceled);
  }
  assert.equal(register[0].is_published, true);
  const initial = register.length;
  await p.locator(".mc-heading button").click();
  await editor.locator("input").first().fill("Fixture Example");
  await editor.locator("button[type=submit]").click();
  const created = p.locator(".cc-created");
  await created.waitFor();
  assert.equal(register.length, initial + 1);
  await created.locator("select").selectOption("test");
  await created.locator(".mc-primary").click();
  await created.locator("[role=alert]").waitFor();
  await created.locator(".mc-primary").click();
  await created.waitFor({ state: "hidden" });
  assert.equal(register.length, initial + 1);
  assert.equal(register.at(-1).classification, "test");
  await search.fill("ครั้งที่ 28");
  await waitRows(1);
  await rows.first().locator("a").click();
  }
  const items = p.locator(".cc-fixtures li"),
    form = p.locator(".cc-fixture-filter"),
    q = form.locator("input"),
    f = form.locator("select");
  await items.first().waitFor();
  assert.equal(await items.count(), 80);
  assert.equal(await items.locator("button:disabled").count(), 16);
  for (const w of [320, 375, 390, 1280, 1440]) {
    await size(w);
    await fit();
    if (w === 390 || w === 1440) {
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.locator(".cc-banner").waitFor();
      await fit();
      await capture("workspace-" + w);
    }
  }
  await size(390);
  await p.locator(".cw-picker select").selectOption("group-stage");
  await fit();
  await p.locator(".cw-picker select").selectOption("program");
  await f.nth(3).selectOption("wait");
  assert.equal(await items.count(), 16);
  await f.nth(2).selectOption("knockout");
  assert.equal(await items.count(), 16);
  await q.fill("#107");
  assert.equal(await items.count(), 1);
  assert(await items.locator("button").isDisabled());
  await p.locator(".cc-organizer .cc-total button").click();
  await f.nth(0).selectOption("2027-01-08");
  await f.nth(1).selectOption("Field 1");
  await f.nth(2).selectOption({ label: "กลุ่ม E" });
  await f.nth(3).selectOption("unplayed");
  await q.fill("#1");
  const target = items.locator('button[data-ref="1"]');
  await target.tap();
  const inputs = items.locator("input");
  await inputs.first().fill("1");
  await inputs.last().fill("0");
  await fit();
  await items.getByText("บันทึกผล", { exact: true }).scrollIntoViewIfNeeded();
  await capture("score-390");
  await items.getByText("บันทึกผล", { exact: true }).evaluate((b) => {
    b.click();
    b.click();
  });
  await p.locator(".cc-meter").getByText(/2\/80/).waitFor();
  await p.waitForFunction(
    () =>
      document.activeElement ===
      (document.querySelector(".cc-fixtures button:enabled") ?? document.querySelector(".cc-fixture-filter input")),
  );
  assert.equal(writes, 1);
  assert.equal(await q.inputValue(), "#1");
  assert.equal(await f.first().inputValue(), "2027-01-08");
  await p.locator(".cc-organizer .cc-total button").click();
  await q.fill("#2");
  await items.locator('[data-ref="2"]').click();
  await inputs.first().fill("0");
  await items.getByText("ตรวจผลกระทบ", { exact: true }).click();
  assert(await items.getByText("ยืนยันแก้ผล", { exact: true }).isDisabled());
  assert.equal(await p.getByText("ตรวจผู้ผ่านเข้ารอบ", { exact: true }).count(), 0);
  assert.equal(writes, 1);
  if (focused) {
    console.log("PASS score saved once, correction guarded, filters and focus retained");
    return;
  }
  await p.locator(".cc-back").click();
  await waitRows(1);
  assert.equal(await search.inputValue(), "ครั้งที่ 28");
  await p.locator(".cc-total button").last().click();
  await waitRows(20);
  for (const l of [leagues[4], leagues[5], leagues[0], leagues[2], leagues[3]]) {
    await visit(path + "/" + l.id, "th");
    await p.locator(".cc-banner").waitFor();
    for (const w of [320, 375, 390, 1280, 1440]) {
      await size(w);
      await fit();
    }
    for (const href of await p.locator(".cc-nav a").evaluateAll((a) => a.map((el) => el.hash)))
      assert((await p.locator(href).count()) > 0, href);
    if (l === leagues[4]) {
      await p.locator('[data-panel="group-stage"]').click();
      await p.locator("#groups-summary").waitFor();
      await p.locator('[data-panel="program"]').click();
      await p.locator("#cup-program .cw-game:visible summary").first().click();
      assert.equal(
        await p.locator('#cup-program input[type="datetime-local"]:visible').first().inputValue(),
        "2027-01-12T13:00",
      );
      await capture("council-1440");
      await p.locator('[data-panel="teams"]').click();
      await p.locator("#cup-teams").waitFor();
      assert.match(await p.locator("#cup-teams").innerText(), /8/);
    }
  }
  await choose("en");
  await visit(path, "en");
  await waitRows(20);
  assert.match(await rows.first().innerText(), /Played 2\/80/);
  console.log(
    "PASS competition register, editor/retry, return, legacy formats and 80-slot organizer filters/guards at 320/375/390/1280/1440",
  );
}
