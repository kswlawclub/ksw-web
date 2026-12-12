// Render the real server page with an in-memory read-only public client. No network/credentials.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";
import * as grouping from "../src/lib/public-team-members.ts";
import * as memberPresentation from "../src/lib/club-members.ts";
import { publicCopy, loadRatingModule, ratingContract, publicRating, fixtureId, ratingRow } from "./lib/football-rating-test-support.mjs";

const source = readFileSync(new URL("../src/app/team/page.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
} });
const row = (id, values = {}) => ({ id, nickname: id, photo_url: null, membership_type: "ordinary", club_role: "member", is_active: true, ...values });
const migration = readFileSync(new URL("../supabase/migrations/202609060002_stage_static_team_staff.sql", import.meta.url), "utf8");
const staffManifest = JSON.parse(migration.match(/staff_manifest CONSTANT jsonb := \$staff\$([\s\S]*?)\$staff\$::jsonb;/)[1]);
const staffRows = staffManifest.map((staff) => row(staff.id, { ...staff, membership_type: "extraordinary", club_role: "staff" }));

async function renderPage(rows, { available = true, queryError = false, random = Math.random, ratings = [], ratingError = false, ratingThrows = false, cover = null } = {}) {
  const calls = [];
  const shuffledGroups = [];
  const snapshot = structuredClone(rows);
  const client = { from(table) {
    if (table === "club_member_football_ratings") {
      calls.push(["ratingFrom", table]);
      return { select(columns) {
        assert.equal(columns, ratingContract.footballRatingColumns);
        return { in(column, ids) {
          assert.equal(column, "member_id");
          calls.push(["ratingBatch", ids]);
          if (ratingThrows) throw new Error("Simulated network failure");
          return Promise.resolve({ data: ratings, error: ratingError ? { message: "Read failed" } : null });
        } };
      } };
    }
    assert.equal(table, "club_members");
    calls.push(["from", table]);
    let embedded = false;
    const query = {
      select(columns) { calls.push(["select", columns]); embedded = columns.includes("rating:"); return query; },
      eq(column, value) { calls.push(["eq", column, value]); return query; },
      order(column, options) {
        calls.push(["order", column, options]);
        if (embedded && ratingThrows) throw Error("fixture read failure");
        const data = rows.filter(member => member.is_active).map(member => embedded ? {
          ...member, rating: ratings.find(r => r.member_id === member.id) ?? null,
        } : member);
        return Promise.resolve(queryError || (embedded && ratingError) ? { data: null, error: { message: "Simulated read failure" } } : { data, error: null });
      },
    };
    return query;
  } };
  const imports = {
    react: { use: value => value },
    "@/i18n/public-server": {getCopy:()=>publicCopy},
    "react/jsx-runtime": jsxRuntime,
    "next/image": ({ unoptimized, ...props }) => { assert.equal(unoptimized, true); return createElement("img", props); },
    "./team-portrait": { getTeamPortrait: async () => cover },
    "./team-portrait.module.css": {},
    "@/components/public-signature.module.css": {},
    "@/lib/club-members": memberPresentation,
    "@/lib/public-team-members": { ...grouping, shuffleTeamMembers: (members) => {
      shuffledGroups.push(members.map((member) => member.id));
      return grouping.shuffleTeamMembers(members, random);
    } },
    "@/lib/supabase": { getSupabase: () => available ? client : null },
    "@/lib/member-football-rating": ratingContract,
    "@/lib/public-member-football-ratings": loadRatingModule("src/lib/public-member-football-ratings.ts", { "./member-football-rating": ratingContract }),
    "@/components/public-member-rating": publicRating,
  };
  const loaded = { exports: {} };
  new Function("require", "module", "exports", outputText)((name) => {
    assert.ok(Object.hasOwn(imports, name), `Unmocked import blocked: ${name}`);
    return imports[name];
  }, loaded, loaded.exports);
  const html = renderToStaticMarkup(await loaded.exports.default());
  assert.deepEqual(rows, snapshot);
  const sections = [...html.matchAll(/<section\b[^>]*>([\s\S]*?)<\/section>/g)].map((match) => match[1]);
  assert.equal(sections.length, 4);
  return { html, calls, shuffledGroups, hero: sections[0], ordinary: sections[1], extraordinary: sections[2], coaching: sections[3] };
}
const names = (section) => [...section.matchAll(/<h3\b[^>]*>([^<]*)<\/h3>/g)].map((match) => match[1]);
const countText = (label, count) => `<dt>${label}</dt><dd>${count} <span>คน</span></dd>`;

test("the portrait read filters active exact titles and never substitutes a namesake", async () => {
  for (const outcome of ["namesake", "missing", "error", "offline"]) {
    const filters = [];
    const query = {
      select(fields) { assert.equal(fields, "id, image_url"); return this; },
      eq(key, value) {
        filters.push([key, value]);
        if (filters.length < 2) return this;
        if (outcome === "offline") return Promise.reject(new Error("offline"));
        const data = outcome === "namesake" ? [{ id: fixtureId(), image_url: "/wrong.webp" }] : [];
        return { data, error: outcome === "error" ? { message: "unavailable" } : null };
      },
    };
    const { getTeamPortrait } = loadRatingModule("src/app/team/team-portrait.ts", {
      "server-only": {}, "node:crypto": { createHash },
      "@/lib/supabase": { getSupabase: () => ({ from(table) { assert.equal(table, "gallery_items"); return query; } }) },
    });
    assert.equal(await getTeamPortrait(), null);
    assert.deepEqual(filters, [["is_active", true], ["title", "ภาพทีม KSW L.C."]]);
  }
});

test("only the supplied full portrait appears; missing cover keeps the same title and live counts", async () => {
  const rows = [row("one")];
  for (const cover of ["/fixture/full-portrait.webp", null]) {
    const { hero } = await renderPage(rows, { cover });
    assert.ok(hero.includes("สมาชิกชมรม KSW") && hero.includes(publicCopy("Different roles. One club.")));
    assert.ok(hero.includes(countText("สมาชิกปัจจุบัน", 1)));
    assert.equal(/<img\b/.test(hero), !!cover);
    if (cover) assert.ok(hero.includes(`src="${cover}"`));
    assert.doesNotMatch(hero, /href=|thumbnail/);
  }
});

test("real Team page uses the public-safe SELECT and unchanged active filter/created_at ordering", async () => {
  const rendered = await renderPage([]);
  assert.deepEqual(rendered.calls, [
    ["from", "club_members"],
    ["select", "id, nickname, photo_url, membership_type, club_role, is_active, rating:club_member_football_ratings(" + ratingContract.footballRatingColumns + ")"],
    ["eq", "is_active", true],
    ["order", "created_at", { ascending: false }],
  ]);
  assert.doesNotMatch(source, /getSupabaseAdmin|\.insert\(|\.update\(|\.delete\(|\.rpc\(|phone|lawyer_license_no/);
  assert.match(source, /dynamic = "force-dynamic"/);
  assert.match(source, /revalidate = 0/);
});

test("all six inactive staged Staff are absent, with no static-name/photo fallback", async () => {
  const result = await renderPage(staffRows.map((member) => ({ ...member, is_active: false })));
  assert.deepEqual(names(result.extraordinary), []);
  for (const staff of staffRows) {
    assert.ok(!result.html.includes(staff.nickname));
    assert.ok(!result.html.includes(staff.photo_url));
  }
  assert.match(result.extraordinary, /ข้อมูลสมาชิกวิสามัญจะอัปเดตเร็ว ๆ นี้/);
  assert.match(result.coaching, /เร็ว ๆ นี้/);
  assert.ok(result.html.includes(countText("สมาชิกปัจจุบัน", 0)));
});

test("hero and section counts use unique active IDs by type including separately displayed coaches", async () => {
  const ordinaryCoach = row("ordinary-coach", { club_role: "coach" });
  const result = await renderPage([
    row("ordinary"), ordinaryCoach, ordinaryCoach,
    row("extraordinary", { membership_type: "extraordinary" }),
    row("extraordinary-coach", { membership_type: "extraordinary", club_role: "assistant_coach" }),
    row("inactive-coach", { club_role: "coach", is_active: false }),
    ...staffRows.map((staff) => ({ ...staff, is_active: false })),
  ]);
  assert.ok(result.html.includes(countText("สมาชิกปัจจุบัน", 4)));
  assert.ok(result.html.includes(countText("สมาชิกสามัญ", 2)));
  assert.ok(result.html.includes(countText("สมาชิกวิสามัญ", 2)));
  for (const section of [result.ordinary, result.extraordinary]) {
    assert.match(section, /<h2[^>]*>[^<]+<span[^>]*>2 คน<\/span><\/h2>/);
    assert.equal(names(section).length, 1);
  }
  assert.equal(names(result.coaching).length, 2);
  assert.equal(new Set([...names(result.ordinary), ...names(result.extraordinary), ...names(result.coaching)]).size, 4);
});

test("fresh public render after status changes updates counts without changing SELECT or grouping", async () => {
  const member = row("coach", { club_role: "coach" });
  assert.ok((await renderPage([member])).html.includes(countText("สมาชิกปัจจุบัน", 1)));
  const inactive = await renderPage([{ ...member, is_active: false }]);
  assert.ok(inactive.html.includes(countText("สมาชิกปัจจุบัน", 0)));
  assert.deepEqual(names(inactive.ordinary), []);
  assert.match(inactive.coaching, /เร็ว ๆ นี้/);
  const reactivated = await renderPage([member]);
  assert.ok(reactivated.html.includes(countText("สมาชิกปัจจุบัน", 1)));
  assert.deepEqual(names(reactivated.coaching), ["ทนายcoach"]);
});

test("partial activation displays only active DB Staff and other extraordinary members", async () => {
  const result = await renderPage([
    ...staffRows.map((member, index) => ({ ...member, is_active: index < 3, nickname: `DB-${index}` })),
    row("other-extraordinary", { nickname: "ผู้สนับสนุน", membership_type: "extraordinary" }),
    row("ordinary-go", { nickname: "โก้" }),
  ]);
  assert.deepEqual(names(result.extraordinary).sort(), ["DB-0", "DB-1", "DB-2", "ผู้สนับสนุน"].sort());
  assert.deepEqual(names(result.ordinary), ["ทนายโก้"]);
  assert.doesNotMatch(result.html, /DB-[345]/);
});

test("active Staff use DB names/photos and never render a second list", async () => {
  const result = await renderPage(staffRows.map((member, index) => ({ ...member, nickname: `DB-${index}`, photo_url: `/updated-${index}.webp` })));
  assert.deepEqual(names(result.extraordinary).sort(), staffRows.map((_, index) => `DB-${index}`));
  assert.doesNotMatch(result.html, /\/images\/staff\/|scale\(1\.9\)/);
  for (let index = 0; index < 6; index++) assert.match(result.extraordinary, new RegExp(`src="/updated-${index}\\.webp"`));
});

test("coaches appear only in the final section, using membership-aware names and real roles", async () => {
  const result = await renderPage([
    row("lawyer-coach", { nickname: "ทนายเอ", club_role: "coach" }),
    row("supporter-coach", { nickname: "บี", membership_type: "extraordinary", club_role: "assistant_coach" }),
    row("inactive-coach", { nickname: "INACTIVE", club_role: "coach", is_active: false }),
  ]);
  assert.deepEqual(names(result.coaching), ["ทนายเอ", "บี"]);
  assert.match(result.coaching, /โค้ช/);
  assert.match(result.coaching, /ผู้ช่วยโค้ช/);
  assert.doesNotMatch(result.coaching, /เร็ว ๆ นี้|INACTIVE/);
  assert.doesNotMatch(result.ordinary + result.extraordinary, /ทนายเอ|>บี</);
  assert.match(result.ordinary, />สมาชิกสามัญ<span[^>]*>1 คน<\/span><\/h2>/);
  assert.match(result.extraordinary, />สมาชิกวิสามัญ<span[^>]*>1 คน<\/span><\/h2>/);
  assert.match(result.coaching, />ทีมงานผู้ฝึกสอน<\/h2>/);
});

test("unavailable public client shows empty states without inventing any people", async () => {
  const result = await renderPage([], { available: false });
  assert.deepEqual(result.calls, []);
  assert.match(result.ordinary, /ข้อมูลสมาชิกจะอัปเดตเร็ว ๆ นี้/);
  assert.equal(names(result.extraordinary).length, 0);
  assert.match(result.coaching, /เร็ว ๆ นี้/);
});

test("existing responsive grid/photo crops and links are preserved without a runtime Staff array", async () => {
  const result = await renderPage([row("member", { nickname: "ชื่อยาวสำหรับทดสอบการตัดบรรทัด" }), ...staffRows]);
  assert.match(result.ordinary, /grid-cols-2.*md:grid-cols-3 lg:grid-cols-4/);
  assert.match(result.extraordinary, /grid-cols-2.*md:grid-cols-3 lg:grid-cols-4/);
  assert.match(result.ordinary, /size-\[130px\]/);
  assert.match(result.ordinary, /max-w-full break-words/);
  assert.doesNotMatch(result.hero, /href=/);
  assert.match(result.extraordinary, /scale\(1\.9\)/);
  assert.match(source, /shuffleTeamMembers\(groups\.ordinary\)/);
  assert.match(source, /shuffleTeamMembers\(groups\.extraordinary\)/);
  const helperSource = readFileSync(new URL("../src/lib/public-team-members.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source + helperSource, /staticTeamStaff|usingStaticStaffFallback|static_staff/);
  for (const staff of staffRows) assert.ok(!helperSource.includes(staff.id));
});

test("ordinary and extraordinary share identical container/header/grid/card geometry", async () => {
  const classes = (section) => [...section.matchAll(/class="([^"]*)"/g)].map((match) => match[1]);
  for (const count of [1, 2, 5, 9]) {
    const members = Array.from({ length: count }, (_, index) => row(`o-${index}`));
    const supporters = Array.from({ length: count }, (_, index) => row(`e-${index}`, { membership_type: "extraordinary" }));
    const result = await renderPage([...members, ...supporters]);
    assert.deepEqual(classes(result.extraordinary), classes(result.ordinary));
    assert.equal(names(result.ordinary).length, count);
    assert.equal(names(result.extraordinary).length, count);
  }
});

test("a single extraordinary member retains column one of the same mobile/tablet/desktop grid", async () => {
  const result = await renderPage([
    ...Array.from({ length: 9 }, (_, index) => row(`o-${index}`)),
    row("only-extraordinary", { membership_type: "extraordinary" }),
  ]);
  const geometry = (section) => ({
    container: section.match(/^<div class="([^"]*)"/)[1],
    grid: section.match(/<div class="(grid [^"]*)"/)[1],
    card: section.match(/<article class="([^"]*)"/)[1],
    photo: section.match(/<article[^>]*><div class="([^"]*)"/)[1],
    name: section.match(/<h3 class="([^"]*)"/)[1],
  });
  const ordinary = geometry(result.ordinary);
  const extraordinary = geometry(result.extraordinary);
  assert.deepEqual(extraordinary, ordinary);
  assert.equal(extraordinary.container, "mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-10");
  assert.equal(extraordinary.grid, "grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-x-5 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4");
  assert.doesNotMatch(extraordinary.grid, /justify|place|auto-fit|auto-fill/);
  assert.doesNotMatch(extraordinary.card, /col-start|col-span|mx-auto|translate/);
  assert.deepEqual(names(result.extraordinary), ["only-extraordinary"]);
  assert.equal((source.match(/<MembershipSection\b/g) ?? []).length, 2);
  assert.doesNotMatch(source, /compact|lg:grid-cols-6/);
});

test("inactive ordinary/extraordinary/coaches never render, independent of membership and role", async () => {
  const rows = [];
  for (const membership_type of ["ordinary", "extraordinary"]) {
    for (const club_role of ["member", "staff", "coach", "assistant_coach"]) {
      rows.push(row(`${membership_type}-${club_role}`, { membership_type, club_role, is_active: false }));
    }
  }
  const result = await renderPage(rows);
  assert.deepEqual(names(result.ordinary), []);
  assert.deepEqual(names(result.extraordinary), []);
  assert.deepEqual(names(result.coaching), [publicCopy("Coming Soon")]);
  for (const member of rows) assert.ok(!result.html.includes(member.nickname));
});

test("each server render shuffles extraordinary independently after grouping, never coaching", async () => {
  const rows = [
    row("o1"), row("e1", { membership_type: "extraordinary" }), row("c2", { club_role: "coach" }),
    row("o2"), row("e2", { membership_type: "extraordinary" }), row("c1", { club_role: "assistant_coach" }),
    row("e3", { membership_type: "extraordinary" }),
  ];
  const first = await renderPage(rows, { random: () => 0 });
  const second = await renderPage(rows, { random: () => 0.999 });
  for (const result of [first, second]) {
    assert.deepEqual(result.shuffledGroups, [["o1", "o2"], ["e1", "e2", "e3"]]);
    assert.deepEqual(names(result.ordinary).sort(), ["ทนายo1", "ทนายo2"]);
    assert.deepEqual(names(result.extraordinary).sort(), ["e1", "e2", "e3"]);
    assert.deepEqual(names(result.coaching), ["ทนายc2", "ทนายc1"]);
  }
  assert.notDeepEqual(names(first.extraordinary), names(second.extraordinary));
  assert.doesNotMatch(source, /["']use client["']|useEffect|useState|shuffleTeamMembers\(groups\.coaching\)/);
});

test("deactivation is reflected on the next request without resurrecting a static profile", async () => {
  const before = await renderPage(staffRows);
  const after = await renderPage(staffRows.map((member, index) => ({ ...member, is_active: index !== 0 })));
  assert.equal(names(before.extraordinary).length, 6);
  assert.equal(names(after.extraordinary).length, 5);
  assert.ok(!after.html.includes(staffRows[0].nickname));
  assert.ok(!after.html.includes(staffRows[0].photo_url));
});

test("query failure keeps people hidden instead of replacing them with static records", async (context) => {
  context.mock.method(console, "error", () => {});
  const result = await renderPage(staffRows, { queryError: true });
  assert.equal(names(result.ordinary).length, 0);
  assert.equal(names(result.extraordinary).length, 0);
  assert.deepEqual(names(result.coaching), [publicCopy("Coming Soon")]);
});

test("ratings map to rendered IDs without changing membership counts/grouping or inventing profiles", async () => {
  const rows = [row(fixtureId(), { nickname: "Player" }), row(fixtureId(2), { nickname: "Goalie", membership_type: "extraordinary" }), row(fixtureId(3), { nickname: "Coach", club_role: "coach" }), row(fixtureId(4), { nickname: "Inactive", is_active: false }), row(fixtureId(5), { nickname: "NoRating" })];
  const ratings = [ratingRow(), ratingRow("goalkeeper", fixtureId(2)), ratingRow("player", fixtureId(3)), ratingRow("player", fixtureId(4)), ratingRow("player", fixtureId(99))];
  const result = await renderPage(rows, { ratings, random: () => 0.99 });
  assert.deepEqual(names(result.ordinary), ["ทนายPlayer", "ทนายNoRating"]);
  assert.deepEqual(names(result.extraordinary), ["Goalie"]);
  assert.deepEqual(names(result.coaching), ["ทนายCoach"]);
  assert.ok(result.html.includes(countText("สมาชิกปัจจุบัน", 4)));
  assert.equal((result.html.match(/popover="auto"/g) ?? []).length, 3);
  assert.doesNotMatch(result.html, /Inactive|Football Rating ทนายNoRating/);
  assert.match(result.extraordinary, /ผู้รักษาประตู/);
  assert.equal(result.calls.filter(([name]) => name === "ratingFrom").length, 0);
});

test("rating failure falls back to identical normal member presentation, not an empty team", async (context) => {
  context.mock.method(console, "error", () => {});
  const rows = [row(fixtureId())];
  const normal = await renderPage(rows, { random: () => 0 });
  for (const failure of [{ ratingError: true }, { ratingThrows: true }]) {
    const failed = await renderPage(rows, { ...failure, ratings: [ratingRow()], random: () => 0 });
    assert.equal(failed.html, normal.html);
    assert.doesNotMatch(failed.html, /OVR|popover="auto"/);
  }
});
