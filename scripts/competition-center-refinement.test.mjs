import test from "node:test";
import assert from "node:assert/strict";
import { loadRatingModule as load } from "./lib/football-rating-test-support.mjs";
import * as dates from "../src/lib/competition-announcement.ts";
import * as order from "../src/lib/cup-display-order.ts";
import * as publication from "../src/lib/competition-publication.ts";
import * as contract from "../src/lib/home-competition-contract.ts";

const center = load("src/lib/public-competition-center.ts", {
  "./cup-display-order": order, "@/i18n/knockout-round": {}, "./standard-cup-operations": {}, "./standard-cup-schedule": {},
});
const priority = load("src/lib/home-competition-data.ts", {
  "server-only": {}, "@/lib/competition-format": {}, "@/lib/competition-publication": publication,
  "@/lib/home-competition-contract": contract, "@/lib/league-template/standings": {}, "@/lib/supabase-admin": {},
});
const data = load("src/lib/competition-data.ts", {
  "@/lib/supabase": {}, "@/lib/competition-participants": {}, "@/lib/competition-format": {}, "@/lib/league-template/standings": {},
});
const home = load("src/lib/home-spotlight.ts", {
  "server-only": {}, "./supabase": {}, "./competition-participants": {}, "./competition-data": data,
  "./home-competition-contract": contract, "./home-competition-data": priority, "./public-cup-v2-loader": {},
  "./public-competition-center": center, "./competition-announcement": dates,
});
const midnight = Date.parse("2026-12-31T17:00:00Z");
const event = { is_published:true, id:"a", slug:"alpha", season_status:"upcoming", start_date:"2027-01-31", end_date:"2027-02-01" };

test("announcement: inclusive 30 Bangkok calendar days, valid date range and published state",()=>{
  assert.equal(dates.bangkokDay(midnight-1),"2026-12-31");
  assert(!dates.announcementEligible(event,midnight-1));
  assert(dates.announcementEligible(event,midnight));
  for (const changes of [{is_published:false},{season_status:"completed"},{season_status:"active"},
    {start_date:null},{end_date:null},{end_date:"2027-02-30"},{end_date:"2027-01-01"}]) {
    assert(!dates.announcementEligible({...event,...changes},midnight));
  }
  const active = {...event,season_status:"in_progress"};
  const end = Date.parse("2027-02-01T17:00:00Z");
  assert(dates.announcementEligible(active,end-1));
  assert(!dates.announcementEligible(active,end));
  assert(!dates.announcementEligible(event,end));
});

test("priority within eligible set: active, featured, nearest upcoming and stable tie-break",()=>{
  const active = {...event,id:"b",season_status:"active",start_date:"2026-12-25"};
  const featured = {...active,id:"c",is_featured:true};
  const nearest = {...event,id:"d",start_date:"2027-01-02"};
  for (const rows of [[active,featured,event,nearest],[nearest,event,featured,active]]) {
    assert.equal(home.selectHomeEvents(rows,midnight).announcement.id,"c");
  }
  const stale = {...featured,end_date:"2026-12-31"};
  const split = home.selectHomeEvents([event,stale,nearest],midnight);
  assert.equal(split.spotlight.id,"c");
  assert.equal(split.announcement.id,"d");
  assert.equal(home.selectHomeEvents([{...event,id:"z"},event],midnight).announcement.id,"a");
  assert(!home.selectHomeEvents([{...event,is_published:false}],midnight).spotlight);
});

test("club identity requires a registered flag, never a name, logo or an unrelated ID",()=>{
  const teams = [{team_id:"a",name:"KSW L.C."},{team_id:"b",name:"Club"}];
  const badges = [{id:"a",logoUrl:"ksw",isKsw:false},{id:"not-registered",isKsw:true}];
  assert(!center.organizerRoster({teams},badges).some(t=>t.ksw));
  assert.deepEqual(center.organizerRoster({teams},[...badges,{id:"b",isKsw:true}]).filter(t=>t.ksw).map(t=>t.id),["b"]);
  const away = {away_team_is_ksw:true,match_date:"2027-01-03",status:"scheduled"};
  const last = {home_team_is_ksw:true,match_date:"2026-12-20",status:"completed",home_score:0,away_score:0};
  assert.equal(home.clubFixture([last,{...away,away_team_is_ksw:false},away],midnight),away);
  assert.equal(home.clubFixture([last,{...last,home_score:null}],midnight),last);
});

test("kickoff changes cannot reorder menus or mutate draw and fixture arrays",()=>{
  const groups = [..."EHFDAGBC"].map(name=>({id:"id"+name,name}));
  const fixtures = groups.map(g=>({kind:"group",group:g.id,stage:g.name}));
  fixtures.push({kind:"final",round:4,stage:"FNL"},{kind:"title",round:2,stage:"QF"},
    {kind:"bronze",round:4,stage:"3rd"},{kind:"title",round:1,stage:"16"},{kind:"title",round:3,stage:"SF"});
  const slots = fixtures.map((s,i)=>({...s,venue:i%2?"Field 2":"Field 11",day:i%2?"2027-01-03":"2027-01-02"}));
  const before = structuredClone({groups,slots});
  const options = order.cupOptions(groups,slots);
  assert.deepEqual(options.stages,[..."ABCDEFGH","16","QF","SF","3rd","FNL"]);
  assert.deepEqual(options.rounds.map(r=>r.value),["1","2","3","bronze","4"]);
  assert.deepEqual(options.venues,["Field 2","Field 11"]);
  assert.deepEqual(options.days,["2027-01-02","2027-01-03"]);
  const moved = [...slots].reverse().map(s=>s.stage==="E"?{...s,day:"2027-01-03"}:s);
  assert.deepEqual(order.cupOptions(groups,moved),options);
  assert.deepEqual({groups,slots},before);
  assert.deepEqual(order.displayGroups([{name:"Pool 10"},{name:"Pool 2"}]).map(g=>g.name),["Pool 2","Pool 10"]);
});
