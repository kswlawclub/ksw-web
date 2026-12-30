import assert from "node:assert/strict";
import test from "node:test";
import * as plan from "../src/app/lineup-builder/tactical-plan.ts";
import { tacticalAge } from "../src/app/lineup-builder/tactical-age.ts";
import { bands, countAgeBands, leagueBands, naturalBand, profiles } from "../src/app/lineup-builder/studio-rules.ts";

test("Cup age uses fixed 2570 and all boundaries without a lower registration threshold", () => {
  assert.equal(profiles.general.year, null);
  assert.equal(profiles.cup28.year, 2570);
  for (const [age, expected] of [[0,1],[1,1],[24,1],[25,1],[29,1],[30,2],[34,2],[35,3],
    [39,3],[40,4],[44,4],[45,5],[49,5],[50,6],[51,6],[100,6]]) {
    assert.equal(naturalBand(tacticalAge(2570-age,profiles.cup28.year,2570)),expected);
  }
  for (const invalid of [null, 2399, 2570, 2571, "2530", 2522.5]) {
    assert.equal(naturalBand(tacticalAge(invalid,2570,2569)),null);
  }
  assert.equal(naturalBand(tacticalAge(2535,2570,2569)),3);
  assert.equal(naturalBand(tacticalAge(2527,2570,2569)),4);
});

function inspect(ages, keeper = null) {
  const roster = new Map([keeper, ...ages].map((age,i) => [String(i), naturalBand(age)]));
  return countAgeBands(Object.fromEntries([...roster.keys()].entries()), roster);
}

test("six official references stay descriptive even above the first five limits", () => {
  assert.deepEqual(bands.map(b => [b.color,b.limit,b.minimum]), [
    ["White",1,false], ["Blue",1,false], ["Yellow",2,false],
    ["Red",2,false], ["Green",2,false], ["No band",2,true],
  ]);
  for (const band of bands.slice(0,5)) {
    const count = band.limit + 1;
    assert.deepEqual(inspect(Array(count).fill(band.start)), {
      totals: bands.map(b => ({...b, count: b.id === band.id ? count : 0})), unknown: 0,
    });
  }
});

test("50+ counts have no ceiling or downward allocation, GK of any age is excluded", () => {
  for (const n of [0,1,2,3,4,10]) for (const keeper of [null,24,55]) {
    const result = inspect(Array(n).fill(50),keeper);
    assert.deepEqual(result.totals.map(b => b.count),[0,0,0,0,0,n]);
    assert.equal(result.unknown,0);
  }
});

test("only unknown outfield players count as unknown, once per player", () => {
  const roster = new Map([["gk", null],["unknown", null],["known",6]]);
  const result = countAgeBands({0:"gk",1:"unknown",2:"absent",3:"known",4:"known"},roster);
  assert.equal(result.unknown,2);
  assert.deepEqual(result.totals.map(b => b.count),[0,0,0,0,0,1]);
  for (const invalid of [-1, NaN, Infinity, 30.5]) assert.equal(naturalBand(invalid),null);
});

test("counts follow the plan through a GK swap, move, formation, Undo, remove and clear", () => {
  const roster = new Map([["a",6],["b",1],["c",null]]);
  let state = plan.initialStudio;
  const apply = action => { state = plan.updatePlan(state,action); };
  const counts = () => {
    const {totals,unknown} = countAgeBands(state.current.selectedPlayers,roster);
    return [...totals.map(row => row.count),unknown];
  };
  ["a","b","c"].forEach((id,slot) => apply({type:"pick",slot,id}));
  assert.deepEqual(counts(),[1,0,0,0,0,0,1]);
  apply({type:"swap",slot:0,from:1,id:"b"});
  apply({type:"swap",slot:9,from:1,id:"a"});
  const saved = state.current;
  for (const formation of plan.formationOptions) {
    if (formation === saved.formation) continue;
    apply({type:"formation",formation});
    assert.deepEqual(counts(),[0,0,0,0,0,1,1]);
    apply({type:"undo"});
    assert.deepEqual(state.current,saved);
  }
  apply({type:"remove",slot:2});
  assert.deepEqual(counts(),[0,0,0,0,0,1,0]);
  apply({type:"clear"});
  assert.deepEqual(counts(),[0,0,0,0,0,0,0]);
});

test("League uses editable year, five original bands without quotas, unknown and GK excluded", () => {
  assert.equal(profiles.league.year,null);
  assert.deepEqual(leagueBands.map(b=>b.color),["Red","Yellow","White","Blue","Gold"]);
  const ages=[52,34,35,39,40,44,45,49,50,56,null];
  const roster=new Map(ages.map((age,i)=>[String(i),naturalBand(age,leagueBands)]));
  assert.deepEqual([...roster.values()],["league-50","league-u35","league-35","league-35","league-40",
    "league-40","league-45","league-45","league-50","league-50",null]);
  const counts=countAgeBands(Object.fromEntries([...roster.keys()].entries()),roster,leagueBands);
  assert.deepEqual(counts.totals.map(b=>b.count),[1,2,2,2,2]);
  assert(counts.totals.every(b=>!("minimum" in b || "limit" in b)));
  assert.equal(counts.unknown,1);
  assert.equal(naturalBand(tacticalAge(2535,2569,2569),leagueBands),"league-u35");
  assert.equal(naturalBand(tacticalAge(2535,2570,2569),leagueBands),"league-35");
});
