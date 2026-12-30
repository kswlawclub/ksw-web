import assert from "node:assert/strict";
import test from "node:test";
import { loadRatingModule as load } from "./lib/football-rating-test-support.mjs";
import * as models from "../src/lib/chronicle-view-model.ts";
import * as cupTypes from "../src/lib/public-cup-v2-types.ts";
import * as sort from "../src/lib/team-sort.ts";

const standings = load("src/lib/league-template/standings.ts", { "@/lib/team-sort":sort });
const data = load("src/lib/competition-data.ts", {
  "@/lib/supabase":{}, "@/lib/competition-participants":{}, "@/lib/competition-format":{}, "@/lib/league-template/standings":standings,
});
const teams = ["Alpha", "Beta", "Gamma", "Inactive", "Unpublished"].map(name => ({ id:name[0], name }));
const leagues = ["league", "cup", "hidden"].map(id => ({
  id, name:id, slug:id, competition_type:id, season_status:"completed", is_published:id !== "hidden", end_date:"2026-01-01",
}));
const entry = (competition_id, team_id) => ({ competition_id, team_id, is_active:team_id !== "I" });
const match = (id, league_id, home_team_id, away_team_id, home_score, away_score) => ({
  id, league_id, home_team_id, away_team_id, home_score, away_score, status:"finished", league_fixture_version:1,
});
const tables = {
  leagues, teams,
  competition_teams:[...["A","B","G","I"].map(t=>entry("league",t)), entry("cup","A"), entry("cup","B"), entry("hidden","U")],
  matches:[match("1","league","A","B",2,1), match("2","league","B","G",3,0), match("final","cup","B","A",1,0)],
  competition_league_configs:[{competition_id:"league",template_key:"standard_league",fixture_version:1,champion_team_id:"A"}],
  competition_knockout_configs:[{competition_id:"cup",template_key:"ksw_standard"}],
  competition_knockout_partitions:[{competition_id:"cup",partition_key:"main",champion_team_id:"B"}],
  competition_bracket_nodes:[{competition_id:"cup",partition_key:"main",id:"node",linked_match_id:"final",round_index:1}],
  competition_groups:[],
};

async function render({ embed = "ok", failTable, published } = {}) {
  const plain = [], names = [], reads = [];
  const client = { from(table) {
    reads.push(table);
    let rows=tables[table], columns;
    const filters={};
    return {
      select(value) { columns=value; return this; },
      in(key, values) { filters[key]=values; rows=rows.filter(row=>values.includes(row[key])); return this; },
      eq(key, value) { filters[key]=value; rows=rows.filter(row=>row[key]===value); return this; },
      order() { return this; },
      then(ok, fail) {
        return Promise.resolve().then(() => {
          if (table === "competition_teams" && columns.includes("teams(name)")) {
            if (embed === "reject") throw Error("fixture transport");
            if (embed === "error") return {data:null,error:{code:"PGRST200"}};
            rows=rows.map(row=>({...row, teams:row.team_id === "B" && embed !== "ok" ? embed : {name:teams.find(t=>t.id===row.team_id).name}}));
          } else if (table === "competition_teams" && columns === "competition_id, team_id") {
            plain.push(filters);
          } else if (table === "teams" && columns === "id, name") {
            names.push(filters.id);
          }
          return failTable === table ? {data:null,error:{code:"fixture"}} : {data:rows,error:null};
        }).then(ok,fail);
      },
    };
  } };
  const admin = {"server-only":{}, "@/lib/supabase-admin":{getSupabaseAdmin:()=>client}};
  const cup = load("src/lib/public-cup-v2-loader.ts", {...admin,"@/lib/public-cup-v2-types":cupTypes});
  const loader = load("src/lib/chronicle-loader.ts", {
    ...admin, "@/lib/competition-data":data, "@/lib/chronicle-view-model":models,
    "@/lib/standard-cup-operations":{},
    "@/lib/league-template/standings":standings, "@/lib/public-cup-v2-loader":cup,
  });
  return {groups:await loader.loadChronicleGroups(published), plain, names, reads};
}

test("public list and names are reused without adding hidden or unfinished entries", async () => {
  const {groups} = await render();
  const current = {...leagues[0],id:"current",season_status:"active"};
  const reused = await render({published:[...leagues,current]});
  assert.deepEqual(reused.groups,groups);
  assert(!reused.reads.includes("leagues"));
  assert(!reused.reads.includes("teams"));
  const recovered = await render({published:[]});
  assert.deepEqual(recovered.groups,groups);
  assert(recovered.reads.includes("leagues"));
});

test("healthy embed serves both completed archives with no recovery queries", async () => {
  const { groups, plain, names } = await render();
  assert.deepEqual([plain,names],[[],[]]);
  const league = groups[0].entries.find(e=>e.competitionId==="league");
  const cup = groups[0].entries.find(e=>e.competitionId==="cup");
  assert.deepEqual([league.champion,league.runnerUp,league.thirdPlace,league.teamCount,league.completedMatchCount],["Alpha","Beta","Gamma",3,2]);
  assert.deepEqual([cup.champion,cup.finalResult,cup.teamCount,cup.matchCount],["Beta","Beta 1-0 Alpha",2,1]);
});

test("failed embed retries the same active published scope and deduplicates team IDs", async () => {
  const healthy = await render();
  for (const embed of ["error","reject"]) {
    const recovered = await render({embed});
    assert.deepEqual(recovered.groups,healthy.groups);
    assert.deepEqual(recovered.plain,[{competition_id:["league","cup"],is_active:true}]);
    assert.deepEqual(recovered.names,[["A","B","G"]]);
  }
});

test("partial or malformed embed fetches only the unresolved team, once across competitions", async () => {
  const healthy = await render();
  for (const embed of [null, {}, [], {name:"   "}, {name:7}]) {
    const recovered = await render({embed});
    assert.deepEqual(recovered.groups,healthy.groups);
    assert.deepEqual(recovered.plain,[]);
    assert.deepEqual(recovered.names,[["B"]]);
  }
});

test("failed recovery retains the previous empty Chronicle result rather than partial winners", async t => {
  t.mock.method(console,"error",()=>{});
  for (const failTable of ["competition_teams","teams"]) {
    assert.deepEqual((await render({embed:"error",failTable})).groups,[]);
  }
});
