import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as jsx from "react/jsx-runtime";
import { loadRatingModule, ratingContract, fixtureId, ratingRow } from "./lib/football-rating-test-support.mjs";

const loader = loadRatingModule("src/lib/public-member-football-ratings.ts", { "./member-football-rating": ratingContract });
const memberContract = await import("../src/lib/club-members.ts");
const presentation = loadRatingModule("src/lib/lineup-rating-presentation.ts");
const member = (index, overrides = {}) => ({ id: fixtureId(index), nickname: `Member ${index}`, photo_url: null, shirt_number: index, birth_year_be: 2540,
  membership_type: "ordinary", is_active: true, lineup_enabled: true, ...overrides });

function harness({ preferences = () => ({data:[],count:0}), teams = [], metadata, members = [], ratings = [], failure = false, unavailable = false, authorized = true } = {}) {
  const calls = [];
  const client = { from(table) {
    calls.push(["from", table]);
    if (table === "club_member_football_ratings") return { select(columns) {
      assert.equal(columns, ratingContract.footballRatingColumns);
      return { in(column, ids) {
        assert.equal(column, "member_id");
        calls.push(["ratings", ids]);
        if (failure === "throw") throw new Error("fixture only");
        return Promise.resolve({ data: ratings, error: failure ? {} : null });
      } };
    } };
    assert.ok(["club_members", "teams"].includes(table));
    let embed = false;
    const query = {
      select(columns) { embed = columns.includes("rating:"); calls.push([table, "select", columns]); return query; },
      eq(column, value) { calls.push([table, "eq", column, value]); return query; },
      order(column, options) {
        calls.push([table, "order", column, options]);
        if (embed && failure === "throw") throw Error("fixture read failure");
        const data = table === "teams" ? teams : members.map(member => embed ? {
          ...member, rating: ratings.find(r => r.member_id === member.id) ?? null,
        } : member);
        return Promise.resolve({ data, count:data.length, error: embed && failure ? {} : null });
      },
    };
    return query;
  } };
  const page = loadRatingModule("src/app/lineup-builder/page.tsx", {
    "react/jsx-runtime": jsx,
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
    "next/navigation": { redirect: path => { assert.equal(path,"/member?step=tactical"); throw Error("Denied"); } },
    "@/lib/admin-server-auth": { getAdminSession: async () => false },
    "@/lib/member-access": { canUseTacticalStudio: async () => authorized, tacticalLoginPath: () => "/member?step=tactical" },
    "@/lib/supabase": { getSupabase: () => { assert(authorized,"authorization before client creation"); return unavailable ? null : client; } },
    "@/lib/public-member-football-ratings": loader,
    "@/lib/lineup-preferences": loadRatingModule("src/lib/lineup-preferences.ts", {
      "server-only": {}, "./club-members":memberContract,
      "./supabase-admin": {getSupabaseAdmin:()=>({from:table=>{
        assert.equal(table,"club_lineup_preferences");
        return {select:(fields,opts)=>{
          assert.equal(fields,"member_id,enabled,revision");assert.deepEqual(opts,{count:"exact"});
          return {in:(field,ids)=>{assert.equal(field,"member_id");return preferences(ids);}};
        }};
      }})},
    }),
    "./opponents.server": loadRatingModule("src/app/lineup-builder/opponents.server.ts", {
      "server-only": {},
      "@/lib/supabase-admin": { getSupabaseAdmin: () => {
        calls.push(["classification-client"]);
        if (!metadata) return null;
        return { from: table => ({ select: (fields, options) => ({
          in(key, ids) {
            calls.push([table, fields, options, key, ids]);
            return metadata(ids);
          },
        }) }) };
      } },
    }),
    "./tactical-age": loadRatingModule("src/app/lineup-builder/tactical-age.ts"),
    "./lineup-builder-client": { LineupBuilderClient: () => null },
  });
  return { client, calls, load: async () => (await page.default()).props };
}

test("page independently denies before opening the tactical data client", async () => {
  const h = harness({authorized:false});
  await assert.rejects(h.load(),/Denied/);assert.deepEqual(h.calls,[]);
});

const team = (id, name, fields) => ({ id, name, short_name: null, logo_url: null, ...fields });

test("Studio intersects the public scope with private tags; the full-name prefix wins even over explicit real", async () => {
  const teams = [
    team("a", "River FC", { private_field: "never forward" }), team("b", "ทีมทดสอบ 1"),
    team("c", " ทีมทดสอบ　１２ "), team("d", "ทีมทดสอบ๓"), team("e", "ทีมทดสอบ 4"),
    team("f", "ทีมทดสอบ 5 ยูไนเต็ด"), team("g", "North Test United", { short_name: "TEST" }),
    team("h", "Home", { is_ksw: true }), team("i", "Home", { short_name: "KSW" }),
    team("j", "สโมสรคลองสามวา"), team("k", "Home", { short_name: "คลองสามวา" }),
    team("l", "Lakeside", { is_ksw: false, private_field: "never forward" }),
    team("m", "ทีมทดสอบ"), team("n", "ทีมทดสอบจำลอง"), team("o", "สโมสรทีมทดสอบ"),
    team("p", "Southern FC", { short_name: "ทีมทดสอบ" }),
  ];
  const h = harness({ teams, metadata: () => ({
    data: [{ team_id: "a", classification: "test" }, { team_id: "e", classification: "real" }], count: 2,
  }) });
  assert.deepEqual((await h.load()).opponents, [teams[6], team("l", "Lakeside"), teams[14], teams[15]]);
  assert.deepEqual(h.calls.filter(([op]) => op === "teams" || op === "team_admin_classifications"), [
    ["teams", "select", "id, name, short_name, logo_url, is_ksw"],
    ["teams", "order", "name", { ascending: true }],
    ["team_admin_classifications", "team_id, classification", { count: "exact" }, "team_id", ["a","b","c","d","e","f","g","l","m","n","o","p"]],
  ]);
  const empty = harness({ teams: [teams[7]] });
  assert.deepEqual((await empty.load()).opponents, []);
  assert(!empty.calls.some(([op]) => op === "classification-client"));
});

test("absent client, partial or invalid metadata fail closed without losing the lineup", async () => {
  const teams = Array.from({ length: 101 }, (_, i) => team(fixtureId(i), "Team " + i));
  const row = { team_id: teams[0].id, classification: "real" };
  for (const metadata of [
    undefined, () => { throw Error("offline"); }, () => ({ data: [], count: 0, error: {} }),
    () => ({ data: [] }), () => ({ data: [row], count: 2 }), () => ({ data: [row, row], count: 2 }),
    () => ({ data: [{ ...row, classification: null }], count: 1 }),
    () => ({ data: [{ ...row, team_id: "outsider" }], count: 1 }),
    ids => ({ data: [], count: ids.includes(teams.at(-1).id) ? 1 : 0 }),
  ]) {
    const result = await harness({ teams, metadata, members: [member(1)] }).load();
    assert.equal(result.opponents, null);
    assert.deepEqual(result.members, [member(1)]);
  }
  const legacy = await harness({ teams, metadata: () => ({ data: [], count: 0 }) }).load();
  assert.deepEqual(legacy.opponents, teams);
});

test("real Lineup loader retains public-safe membership SELECT, active + lineup eligibility, and original ordering", async () => {
  const rows = [member(1), member(2, { membership_type: "extraordinary" }), member(3, { is_active: false }), member(4, { lineup_enabled: false })];
  const snapshot = structuredClone(rows);
  const h = harness({ members: rows, ratings: [ratingRow("player", fixtureId(1)), ratingRow("goalkeeper", fixtureId(2)), ratingRow("player", fixtureId(3))] });
  const props = await h.load();
  assert.deepEqual(props.members, rows.slice(0, 2));
  assert.deepEqual(Object.keys(props.ratings), [fixtureId(1), fixtureId(2)]);
  assert.deepEqual(h.calls.filter(([table]) => table === "club_members"), [
    ["club_members", "select", "id, nickname, photo_url, shirt_number, birth_year_be, is_active, lineup_enabled, membership_type, rating:club_member_football_ratings(" + ratingContract.footballRatingColumns + ")"],
    ["club_members", "eq", "is_active", true],
    ["club_members", "order", "nickname", { ascending: true }],
  ]);
  assert.deepEqual(h.calls.filter(([operation]) => operation === "ratings"), []);
  assert.deepEqual(rows, snapshot);
});

test("effective choices supersede both legacy states without exposing excluded ratings or revision tokens", async()=>{
  const rows=[member(1),member(2,{lineup_enabled:false}),member(3,{is_active:false})];
  const result=await harness({members:rows,ratings:rows.map(m=>ratingRow("player",m.id)),
    preferences:ids=>({count:ids.length,data:ids.map(id=>({member_id:id,enabled:id!==rows[0].id,revision:fixtureId(40)}))})}).load();
  assert.deepEqual(result.members,[member(2)]);
  assert.deepEqual(Object.keys(result.ratings),[rows[1].id]);
});

test("a failed, partial, ambiguous or malformed override read cannot fall back to legacy", async()=>{
  const row={member_id:fixtureId(1),enabled:false,revision:fixtureId(50)};
  const members=Array.from({length:101},(_,i)=>member(i+1));
  for(const preferences of [
    ()=>{throw Error("offline");},()=>({error:{},data:[],count:0}),()=>({data:[]}),
    ()=>({data:[row],count:2}),()=>({data:[row,row],count:2}),
    ()=>({data:[{...row,enabled:"false"}],count:1}),()=>({data:[{...row,revision:null}],count:1}),
    ()=>({data:[{...row,member_id:fixtureId(200)}],count:1}),
    ids=>({data:[],count:ids.length===1?1:0}),
  ]) assert.equal((await harness({members,preferences}).load()).role,"alert");
});

test("Rating reads are bounded batches, map by member ID, exclude outsiders and retain DB overall", async () => {
  const ids = Array.from({ length: 405 }, (_, index) => fixtureId(index + 1));
  const h = harness({ ratings: [...ids.map((id) => ratingRow("player", id)), ratingRow("player", fixtureId(999))] });
  const result = await loader.getPublicMemberFootballRatings(h.client, [...ids, ids[0]]);
  assert.equal(Object.keys(result).length, 405);
  assert.deepEqual(h.calls.filter(([operation]) => operation === "ratings").map(([, ids]) => ids.length), [200, 200, 5]);
  const stored = { ...ratingRow(), overall: 81 };
  assert.equal((await harness({ members: [member(1)], ratings: [stored] }).load()).ratings[fixtureId(1)].overall, 81);
});

test("missing/broken Rating never removes selectable members; empty eligibility does not query ratings", async (t) => {
  t.mock.method(console, "error", () => {});
  for (const failure of [false, true, "throw"]) {
    const h = harness({ members: [member(1), member(2)], failure });
    const props = await h.load();
    assert.equal(props.members.length, 2);
    assert.deepEqual(props.ratings, {});
  }
  const empty = harness();
  assert.deepEqual((await empty.load()).ratings, {});
  assert.equal(empty.calls.filter(([operation]) => operation === "ratings").length, 0);
  assert.equal((await harness({ unavailable: true }).load()).role, "alert");
});

test("actual pointer wins over screen size/capability; keyboard keeps the selection workflow", () => {
  for (const canHover of [true, false]) {
    assert.equal(presentation.isTouchLineupActivation("touch", 1, canHover), true);
    assert.equal(presentation.isTouchLineupActivation("pen", 1, canHover), true);
    assert.equal(presentation.isTouchLineupActivation("mouse", 1, canHover), false);
    assert.equal(presentation.isTouchLineupActivation("", 0, canHover), false);
  }
  assert.equal(presentation.isTouchLineupActivation("", 1, false), true);
  assert.equal(presentation.isTouchLineupActivation("", 1, true), false);
});

test("preview positioning never covers its row and stays within mobile/tablet/desktop viewport", () => {
  for (const width of [375, 768, 1440]) for (const height of [600, 900]) {
    for (const top of [24, height / 2, height - 68]) {
      const anchor = { left: width / 4, right: width * 3 / 4, top, bottom: top + 44 };
      const result = presentation.positionLineupRatingPreview(anchor, { width, height }, 540);
      const bottom = result.top + Math.min(540, result.maxHeight);
      assert.ok(result.left >= 12 && result.left + result.width <= width - 12);
      assert.ok(result.top >= 12 && bottom <= height - 12);
      assert.ok(result.left >= anchor.right || result.left + result.width <= anchor.left || result.top >= anchor.bottom || bottom <= anchor.top);
    }
  }
});

test("Lineup reuses Rating rendering, existing change/clear handlers and never adds resting OVR or a write path", () => {
  const component = readFileSync(new URL("../src/components/lineup-member-rating.tsx", import.meta.url), "utf8");
  const client = readFileSync(new URL("../src/app/lineup-builder/lineup-builder-client.tsx", import.meta.url), "utf8");
  const query = readFileSync(new URL("../src/lib/public-member-football-ratings.ts", import.meta.url), "utf8");
  assert.match(component, /<MemberFootballCard /);
  assert.doesNotMatch(component, /<svg|<polygon|footballRadarPoint|\.overall/);
  assert.doesNotMatch(client, /OVR|footballRadarPoint|\.overall/);
  assert.match(client, /change: \(\) => openPositionPicker\(index\), clear: \(\) => clearPosition\(index\)/);
  assert.match(client, /ratingUI\.dismiss\(\); selectPlayer\(positionIndex, member\.id\)/);
  assert.match(component, /ยังไม่มี Football Rating/);
  assert.doesNotMatch(query, /getSupabaseAdmin|\.insert\(|\.upsert\(|\.update\(|\.delete\(|phone|lawyer_license_no/);
});
