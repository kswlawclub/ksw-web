import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const teams = Array.from({ length: 8 }, (_, i) => ({ id: "team-" + i, name: i === 0 ? "Home" : "Fixture FC " + i }));
// Four played quarterfinals, an authored semifinal label, and an unplayed final.
export function knockoutFixture(table, url, competitionId) {
  if (table === "teams") return teams;
  const target = url.searchParams.get("competition_id") ?? url.searchParams.get("league_id");
  if (target && target !== "eq." + competitionId) return;
  if (table === "competition_knockout_configs") return [{ competition_id: competitionId, qualification_status: "approved", status: "fixtures_created", template_key: "ksw_standard", entrant_count: 8, bracket_capacity: 8 }];
  if (table === "competition_teams") return teams.map((team, i) => ({ competition_id: competitionId, team_id: team.id, teams: team, is_active: true, display_order: i }));
  const matches = Array.from({ length: 4 }, (_, i) => ({
    id: "match-" + i, league_id: competitionId, home_team_id: teams[i*2].id, away_team_id: teams[i*2+1].id,
    competition_stage: "knockout", status: "finished", home_score: 2, away_score: 1, winner_team_id: teams[i*2].id,
    venue: "สนาม Fixture", match_date: "2026-01-05T12:30:00Z",
  }));
  matches.push({ ...matches[0], id: "played-semifinal", away_team_id: teams[2].id });
  if (table === "matches") return matches;
  if (table !== "competition_bracket_nodes") return;
  return [4, 2, 1].flatMap((count, round) => Array.from({ length: count }, (_, i) => ({
    id: "node-" + round + "-" + i, competition_id: competitionId, partition_key: "main", round_index: round,
    round_label: ["Quarterfinal", "Final Night", "Final"][round], match_order: i+1, bracket_position: i+1,
    linked_match_id: round === 0 ? matches[i].id : round === 1 && i === 0 ? "played-semifinal" : null,
    ...Object.fromEntries(["home", "away"].flatMap((side, j) => [
      [side + "_source_type", round ? "node_winner" : "manual_team"],
      round ? [side + "_source_node_id", "node-" + (round-1) + "-" + (i*2+j)] : [side + "_source_team_id", teams[i*2+j].id],
    ])),
  })));
}

export async function runReview({ p, ctx, base, fixture, leagues, financeHistory, password, visit, choose, capture }) {
  // Only the competition list's read-only client query needs a cross-origin fixture.
  await ctx.route(fixture + "/rest/v1/leagues?**", route => {
    assert.equal(route.request().method(), "GET");
    return route.fulfill({ json: leagues });
  });
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  for (const [kind, amount, description] of [["opening",100000,"Fixture opening"],["income",2345,"Home"]]) {
    financeHistory.push({ entry_id: randomUUID(), revision: 1, request_id: randomUUID(), operation: "post", kind, business_date: today,
      amount_satang: amount, description, category: "เงินสนับสนุนทั่วไป", private_note: "", reason: "", actor: "Fixture", evidence_revision: null, recorded_at: today + "T08:00:00Z" });
  }
  await visit("/admin/login", "th");
  await p.locator("input[type=password]").fill(password);
  await p.locator("form button").click();
  await p.waitForURL(base + "/admin");
  for (const lang of ["en", "th"]) {
    const en = lang === "en";
    await p.setViewportSize({ width: en ? 1440 : 390, height: en ? 900 : 844 });
    await choose(lang);
    await visit("/admin/finance", lang);
    const table = p.locator("main table");
    assert.deepEqual(await table.locator("th").allTextContents(), en
      ? ["Date", "Description", "Amount", "Balance", "Actions"] : ["วันที่", "รายการ", "จำนวน", "คงเหลือ", "จัดการ"]);
    const row = table.getByRole("row").filter({hasText: "Home"});
    assert.match(await row.innerText(), /23\.45/);
    assert.match(await row.innerText(), /1,023\.45/);
    await row.scrollIntoViewIfNeeded();
    if (en) await capture("review-finance-en");
    await row.getByRole("button", { name: en ? "Manage Home" : "จัดการ Home" }).click();
    const dialog = p.getByRole("dialog");
    for (const [name, expected] of Object.entries({ kind: "income", operation: "correct", category: "เงินสนับสนุนทั่วไป", amount: "23.45", description: "Home", date: today })) {
      assert.equal(await dialog.locator("[name="+name+"]").inputValue(), expected);
    }
    await p.keyboard.press("Escape");
    await visit("/admin/competitions", lang);
    await p.getByText(en ? "7 competitions" : "7 รายการ", { exact: true }).waitFor();
    assert.equal(await p.locator("main th").nth(3).textContent(), en ? "Dates" : "วันที่");
    console.log("PASS", lang, "rendered cashbook headers, original receipt, amounts, edit payload and competition list");
    await visit("/admin/competitions/" + leagues[5].id, lang);
    const bracket = p.locator("#cup-knockout");
    await bracket.getByText(en ? "Completed matches: 4" : "จบแล้ว 4 คู่", { exact: true }).waitFor();
    await bracket.getByText(en ? "Matches played: 4 · Total goals: 12" : "แข่งจบ 4 นัด · รวม 12 ประตู", { exact: true }).waitFor();
    await bracket.getByRole("button", { name: en ? "Create fixtures: Final Night" : "สร้างโปรแกรม: Final Night" }).waitFor();
    await bracket.getByText(en ? "Awaiting results: Final Night" : "รอผลการแข่งขัน: Final Night", {exact:true}).waitFor();
    await bracket.getByText(en ? "Awaiting the final result" : "รอผลการแข่งขันรอบชิงชนะเลิศ").first().waitFor();
    const expand = bracket.getByRole("button", { name: en ? "Show match results" : "แสดงผลการแข่งขัน" });
    await expand.scrollIntoViewIfNeeded();
    if (en) await capture("review-knockout-en");
    await expand.click();
    const match = bracket.locator("#knockout-match-match-0");
    await match.getByText(en ? "Winner: Home" : "ผู้ชนะ: Home", { exact: true }).waitFor();
    await match.getByRole("button", { name: en ? "Edit match result" : "แก้ไขผลการแข่งขัน" }).click();
    assert.equal(await match.locator("input[type=datetime-local]").inputValue(), "2026-01-05T19:30");
    assert.equal(await match.locator("select").inputValue(), "finished");
    await match.locator("input[type=number]").nth(1).fill("3");
    await match.getByRole("button", { name: en ? "Correct a past result" : "แก้ไขผลย้อนหลัง" }).click();
    const warning = en ? "The winner changes. Only downstream fixtures and results that depend on this winner will be cleared." : "ผู้ชนะเปลี่ยน ระบบจะล้างเฉพาะโปรแกรมและผลในสายถัดไปที่รับผู้ชนะจากแมตช์นี้";
    await dialog.getByText(warning, {exact:true}).waitFor();
    await dialog.getByText(en ? "Downstream results to clear: 1" : "จำนวนผลการแข่งขันปลายทางที่จะล้าง: 1", { exact: true }).waitFor();
    assert.match(await dialog.innerText(), /Home/);
    assert.match(await dialog.innerText(), /Fixture FC 1/);
    assert(await dialog.getByRole("button", {name: en ? "Confirm historical correction" : "ยืนยันการแก้ไขย้อนหลัง"}).isDisabled());
    await capture("review-correction-" + lang);
    await p.keyboard.press("Escape");
    assert.equal(await dialog.count(), 0);
    console.log("PASS", lang, "played round, authored round/team names, missing fixtures, final, winner-change warning and disabled confirmation; no writes");
  }
}
