import assert from "node:assert/strict";
import test from "node:test";
import { loadRatingModule as load } from "./lib/football-rating-test-support.mjs";
import * as sort from "../src/lib/team-sort.ts";
import * as format from "../src/lib/competition-format.ts";

function fixture({ historical = false, brokenEmbed = false } = {}) {
  const teams = ["home", "away", "former"].map(id => ({ id, name:id.toUpperCase(), logo_url:"/" + id, is_active:true }));
  const participants = teams.map((team, index) => ({ team_id:team.id, competition_id:"cup", is_active:index !== 2,
    display_order:1-index, teams:team }));
  const matches = [{ league_id:"cup", status:"finished", home_team_id:"home", away_team_id:historical ? "former" : "away", home_score:2, away_score:1 }];
  const lookups = [];
  const client = { from(table) {
    let rows = ({ competition_teams:participants, teams, matches })[table] ?? [];
    let error = null;
    return {
      select(columns) { if (brokenEmbed && columns.includes("teams(")) error = { code:"fixture" }; return this; },
      order() { return this; },
      eq(key, value) { rows=rows.filter(r=>r[key]===value); return this; },
      in(key, ids) { if (table==="teams") lookups.push(ids); rows=rows.filter(r=>ids.includes(r[key])); return this; },
      then(ok, fail) { return Promise.resolve({ data:error ? null : rows, error }).then(ok,fail); },
    };
  } };
  const db = { getSupabase:() => client };
  const roster = load("src/lib/competition-participants.ts", { "@/lib/team-sort":sort, "@/lib/supabase":db });
  const data = load("src/lib/competition-data.ts", {
    "@/lib/supabase":db, "@/lib/competition-participants":roster, "@/lib/competition-format":format,
    "@/lib/league-template/standings":load("src/lib/league-template/standings.ts", { "@/lib/team-sort":sort }),
  });
  return { lookups, run:() => data.loadCompetitionDetailData({ id:"cup", competition_type:"tournament" }) };
}

test("detail reuses participants in display order; no duplicate lookup for match teams", async () => {
  const f=fixture(), detail=await f.run();
  assert.deepEqual(detail.teams.map(t=>t.id), ["away","home"]);
  assert.deepEqual(f.lookups, []);
  assert.equal(detail.matches[0].away_team_name,"AWAY");
  assert.equal(detail.matches[0].score,"2 - 1");
});

test("a historical opponent outside the active roster is still resolved, by its own ID only", async () => {
  const f=fixture({historical:true}), detail=await f.run();
  assert.deepEqual(f.lookups,[["former"]]);
  assert.equal(detail.matches[0].away_team_logo_url,"/former");
  assert.equal(detail.matches[0].away_team_name,"FORMER");
  assert.deepEqual(detail.teams.map(t=>t.id),["away","home"]);
});

test("unavailable relationship uses the original participant reads and gives the same detail", async () => {
  const f=fixture({brokenEmbed:true});
  assert.deepEqual(await f.run(),await fixture().run());
  assert.deepEqual(f.lookups,[["home","away"]]);
});

test("published legacy season keeps its public table, absent config differs from a denied read", async t => {
  const calls = [];
  const slug = "thai-lawyers-league-season-6";
  let fail = false;
  const season = { id:"season", competition_type:"league", slug, is_published:true };
  const client = { from(table) {
    calls.push(table);
    assert(["sponsors","league_standings_view","league_standings_snapshots","matches"].includes(table));
    return {
      select(){ return this; }, eq(){ return this; }, in(){ return this; }, order(){ return this; }, limit(){ return this; },
      then(ok, bad) { return Promise.resolve({
        data:table==="league_standings_view" ? [{team_name:"Historical",points:42}] : [], error:null,
      }).then(ok,bad); },
    };
  } };
  const admin = { from(table) {
    assert.equal(table,"competition_league_configs");
    calls.push(table);
    return {
      select(fields){ assert(!fields.includes("*")); return this; },
      eq(column,id){ assert.deepEqual([column,id],["competition_id","season"]); return this; },
      async maybeSingle(){ return {data:null,error:fail ? {code:"42501"} : null}; },
    };
  } };
  const dependencies = {
    "server-only":{}, "@/lib/supabase":{getSupabase:()=>client},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>admin},
    "@/lib/competition-participants":{loadPublicCompetitionParticipants:async()=>[]},
    "@/lib/competition-format":format, "@/lib/league-template/standings":{},
    "@/lib/cup-group-standings":{}, "@/lib/public-competition-group-loader":{}, "@/lib/public-cup-v2-loader":{},
  };
  const data = load("src/lib/competition-data.ts",dependencies);
  const {loadPublishedDetail:read} = load("src/lib/public-competition-detail.ts",{
    ...dependencies,"@/lib/competition-data":data,
  });
  assert.equal(await read({...season,is_published:false}),null);
  assert.equal(await read({...season,id:""}),null);
  assert.deepEqual(calls,[]);
  for (const event of [season,{...season,slug:null}]) {
    assert.deepEqual((await read(event)).standings,[{team_name:"Historical",points:42}]);
  }
  assert.equal(calls.filter(table=>table==="competition_league_configs").length,2);
  t.mock.method(console,"error",()=>{});
  fail=true;
  assert.equal(await read(season),null);
});
