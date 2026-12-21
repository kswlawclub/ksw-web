import assert from "node:assert/strict";
import test from "node:test";
import { panelForAnchor, panelStates, selectTeams, standingMark } from "../src/lib/admin-cup-view.ts";
import { loadRatingModule as load } from "./lib/football-rating-test-support.mjs";
import * as engine from "../src/lib/knockout-round-engine.ts";
import * as standings from "../src/lib/cup-group-standings.ts";
import * as tree from "../src/lib/competition-tree.ts";

const workflow = load("src/lib/cup-competition-workflow.ts", {
  "@/lib/cup-qualification": load("src/lib/cup-qualification.ts", {"@/lib/cup-group-standings":standings}),
  "@/lib/knockout-round-engine": engine,
});
load("src/lib/cup-competition-workflow.test.ts",{
  "./competition-tree.ts":tree, "./cup-competition-workflow.ts":workflow,
  "node:assert/strict":assert,"node:test":test,
});

test("Cup navigation preserves section, division and match anchors",()=>{
  for (const [key, panel] of Object.entries({
    "cup-teams":"teams","groups-summary":"group-stage","cup-group-stage":"group-stage",
    "group-match-27":"program","cup-program":"program","cup-qualification":"qualification",
    "cup-knockout-d1":"knockout","cup-knockout-d2":"knockout","cup-division-approval":"knockout",
    "knockout-match-7":"knockout","cup-champion":"champion",
  })) assert.equal(panelForAnchor(key),panel);
  assert.equal(panelForAnchor("random"),undefined);
});

test("folded workflow never counts setup as played, or a winner as closure",()=>{
  const steps = [
    ["teams","complete"], ["groups","complete"],["group_matches","complete"],["qualification","complete"],
    ["knockout_setup","complete"],["knockout_matches","current"],["champion","upcoming"],["completed","locked"],
  ].map(([id,state])=>({id,state}));
  assert.equal(panelStates(steps).knockout,"current");
  steps[5].state = steps[6].state = "complete";
  steps[7].state="current";
  assert.equal(panelStates(steps).champion,"current");
  steps[7].state="complete";
  assert.ok(Object.values(panelStates(steps)).every(s=>s==="complete"));
});

test("name, short name, group, unassigned and KSW filters leave the source draw untouched",()=>{
  const teams = Object.freeze(["b","d","a","c"].map((id,i)=>Object.freeze({
    id,name:["Club 20","Club 3","Club 20","Alpha"][i],short_name:i===1?"KSW":null,is_ksw:i===1,
  })));
  const assignments = new Map([["b","A"],["d","B"],["a","A"],["c",null]]);
  const ids = filter=>selectTeams(teams,assignments,["A","B"],{
    search:"",group:"",ksw:false,sort:"group",...filter,
  }).map(t=>t.id).join("");
  assert.equal(ids({}),"abdc");
  assert.equal(ids({sort:"name"}),"cdab");
  assert.equal(ids({group:"A",search:" CLUB "}),"ab");
  assert.equal(ids({search:"ksw",ksw:true}),"d");
  assert.equal(ids({group:"none"}),"c");
  assert.equal(ids({group:"none",ksw:true}),"");
  assert.equal(teams.map(t=>t.id).join(""),"bdac");
});

test("standings distinguish empty, candidate, tied and official snapshot positions",()=>{
  const row={qualifies:true,tie_unresolved:false};
  assert.equal(standingMark(0,row,false),null);
  assert.equal(standingMark(0,row,true),null);
  assert.equal(standingMark(1,row,false),"candidate");
  assert.equal(standingMark(2,{...row,tie_unresolved:true},false),"tie");
  assert.equal(standingMark(2,row,true),"confirmed");
});
