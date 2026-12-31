// Run with localization.browser.mjs --member-birth-year against a loopback-only build.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const rollback = process.argv.includes("--previous-app");
const rows = [2508, 2509].map(year => ({
  id: randomUUID(), nickname: "Sample" + year, birth_year_be: year, birth_month: 1, birth_day: 1,
  membership_type: "ordinary", club_role: "member", is_active: true, lineup_enabled: false,
  created_at: "2026-01-01", updated_at: null,
}));
const writes = [];

export async function fixture(req, res, url, table) {
  if (table !== "club_members") return false;
  const id = url.searchParams.get("id")?.slice(3);
  const row = rows.find(m => m.id === id);
  if (req.method === "GET") {
    res.setHeader("Content-Range","*/"+(id?1:rows.length));
    res.end(JSON.stringify(id ? row : rows));
    return true;
  }
  let raw = "";
  for await (const part of req) raw += part;
  const body = JSON.parse(raw);
  if (req.method === "PATCH" && row) Object.assign(row, body);
  else if (req.method === "POST") rows.push({ id: randomUUID(), ...body });
  else throw Error("Unexpected fixture write");
  writes.push({ id, body });
  if (req.method === "PATCH") {
    assert.equal(url.searchParams.get("select"), "id");
    res.end(JSON.stringify(req.headers.accept?.includes("vnd.pgrst.object") ? { id } : [{ id }]));
  } else res.writeHead(204).end();
  return true;
}

export async function verify({ p, base, password, visit }) {
  await visit("/admin/members", "th", "/admin/login");
  await p.locator("input[type=password]").fill(password);
  await p.locator("main form button").click();
  await p.waitForURL(base + "/admin");
  await visit("/admin/members", "th");
  const editor = p.locator("dialog[open]:has([name=birthYearBe])");
  const select = editor.locator("[name=birthYearBe]");
  const openDates = () => editor.locator("details:has([name=birthYearBe]) summary").click();
  const save = () => editor.locator("button[type=submit]").click();
  for (const [index, width] of [390, 1280].entries()) {
    const row = rows[index];
    await p.setViewportSize({ width, height: 844 });
    await p.locator(".mr-row").filter({ hasText: row.nickname }).locator(".mr-name").click();
    await p.locator(".mr-profile[open] footer .mc-primary").click();
    await openDates();
    const stored = row.birth_year_be;
    assert.equal(await select.inputValue(), String(stored));
    assert.equal(await select.locator("option", { hasText: String(stored) }).count(), 1);
    await editor.locator("[name=firstName]").fill("Edited");
    await save();
    await p.locator(".mr-profile[open]").waitFor();
    assert.equal(writes.at(-1).id, row.id);
    assert.equal(writes.at(-1).body.birth_year_be, stored);
    if (rollback) assert.equal(writes.at(-1).body.lineup_enabled, false);
    else assert(!Object.hasOwn(writes.at(-1).body,"lineup_enabled"));
    await p.keyboard.press("Escape");
    await p.locator(".mc-heading .mc-primary").click();
    await openDates();
    const min = rollback ? 2510 : 2508;
    assert.deepEqual(await select.locator("option").evaluateAll(opts => opts.map(o => o.value)),
      ["", ...Array.from({ length: 2545 - min + 1 }, (_, i) => String(2545 - i))]);
    assert.equal(await select.inputValue(), "");
    if (rollback) {
      await p.keyboard.press("Escape");
      continue;
    }
    await editor.locator("[name=nickname]").fill("New" + stored);
    for (const y of [2510, 2545, "", stored]) await select.selectOption(String(y));
    await save();
    await editor.waitFor({ state: "detached" });
    assert.equal(writes.at(-1).body.birth_year_be, stored);
    assert.equal(writes.at(-1).body.nickname, "New" + stored);
  }
  assert.equal(writes.length, rollback ? 2 : 4);
  console.log("PASS member birth years: Add options, stored values, Edit round-trip", rollback ? "previous app" : "candidate");
}
