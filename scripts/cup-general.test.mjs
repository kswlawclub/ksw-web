import assert from "node:assert/strict";
import test from "node:test";
import { loadRatingModule as load, publicCopy } from "./lib/football-rating-test-support.mjs";
import * as standings from "../src/lib/cup-group-standings.ts";
import * as order from "../src/lib/cup-display-order.ts";
import * as engine from "../src/lib/knockout-round-engine.ts";
import * as tree from "../src/lib/competition-tree.ts";

const schedule = load("src/lib/standard-cup-schedule.ts", { "@/lib/competition-tree": tree });
const cup = load("src/lib/cup-qualification.ts", { "@/lib/cup-group-standings": standings });
const ops = load("src/lib/standard-cup-operations.ts", {
  "@/lib/standard-cup-schedule": schedule, "@/lib/knockout-round-engine": engine, "@/lib/cup-qualification": cup,
});
const { projectCenter } = load("src/lib/public-competition-center.ts", {
  "./standard-cup-operations": ops, "./cup-display-order": order, "./standard-cup-schedule": schedule,
  "@/i18n/knockout-round": {},
});
const edition = "lawyers-cup-28-general";
const cutoff = ["AB00","CA20","CB20","CD10","AD31","BD20"];
function fixture(scores = cutoff, ids = "BACD") {
  return {
    id:"cup", competitionSlug:edition, revision:10, snapshot:[], completed:false,
    groups:[{id:"group",name:"A",qualifiers_count:2}],
    teams:[...ids].map(id=>({team_id:id,group_id:"group",name:id})),
    slots:scores.map(([home,away,h,a],i)=>({
      ref:i+1, start:"2027-01-01T10:00:00+07:00", end:"2027-01-01T10:55:00+07:00",
      home, away, kind:"group", groupId:"group",
      match:{id:String(i+1),home_team_id:home,away_team_id:away,status:"finished",home_score:+h,away_score:+a},
    })),
  };
}
const rows = state => ops.qualification(state).standings[0].rows;
const approve = {type:"approve",confirm:true,reason:"Organizer fixture ruling"};

test("LCFC 4.2 uses 3/1/0 then direct result even against overall GD, then GD after a draw",()=>{
  const direct=rows(fixture(["BA01","CA50","BC20","CD00","AD10","BD30"]));
  assert.deepEqual(direct.map(r=>[r.team_id,r.points]),[["A",6],["B",6],["C",4],["D",1]]);
  assert(direct[0].goal_difference<direct[1].goal_difference);
  assert(direct.every(r=>!r.tie_unresolved));
  const drawn=rows(fixture([...cutoff.slice(0,4),"AD30","BD20"]));
  assert.deepEqual(drawn.map(r=>r.team_id),["C","A","B","D"]);
  assert(!drawn[1].tie_unresolved);
});

test("original audit case leaves A2 unnamed pending lots regardless of GF or display order",()=>{
  for(const order of ["BACD","ABCD"]){
    const state=fixture(cutoff,order);
    const q=ops.qualification(state);
    assert.deepEqual(q.ties.map(t=>[t.key,t.decision]),[["group:2","lots"]]);
    assert.deepEqual(q.entries.map(e=>e.teamId),["C"]);
    assert.equal(q.preview[1].teamId,"");
    assert(q.preview[1].temporary);
    assert.deepEqual(q.ties[0].options.map(o=>o.id).sort(),["A","B"]);
    const projected=projectCenter(state,[],publicCopy).groups[0].rows;
    assert(projected.every(r=>!r.approved));
    assert.deepEqual(projected.filter(r=>r.decision==="lots").map(r=>r.rank),[null,null]);
    assert.throws(()=>ops.confirmedChange(state,approve),/คำตัดสิน/);
    assert.throws(()=>ops.confirmedChange(state,{...approve,choices:{"group:2":"D"}}),/คำตัดสิน/);
    const decision={...approve,choices:{"group:2":"B"}};
    assert.throws(()=>ops.confirmedChange(state,{...decision,reason:" "}),/เหตุผล/);
    assert.throws(()=>ops.confirmedChange(state,{...decision,confirm:false}),/ยืนยัน/);
    state.snapshot=ops.confirmedChange(state,decision).approved;
    assert.deepEqual(state.snapshot.map(e=>[e.teamId,e.temporary]),[["C",false],["B",false]]);
    const official=ops.officialStandings(state)[0].rows;
    assert.deepEqual(official.map(r=>r.team_id),["C","B","A","D"]);
    assert(official.every(r=>!r.tie_unresolved));
    assert.deepEqual(projectCenter(state,[],publicCopy).groups[0].rows.filter(r=>r.approved).map(r=>r.id),["C","B"]);
  }
});

test("wins never break equal points, meeting, GD and goals scored",()=>{
  const state=fixture(["AB00","AC20","DA10","EA10","BC22","BD00","BE00","DC10","EC10","DE00"],"ABCDE");
  const pair=rows(state).filter(r=>["A","B"].includes(r.team_id));
  assert.deepEqual(pair.map(r=>[r.points,r.goal_difference,r.goals_for,r.won,r.decision]),
    [[4,0,2,1,"lots"],[4,0,2,0,"lots"]]);
});

test("three equal on points with different GD stay together. The organizer must fill distinct seeds",()=>{
  const state=fixture(["AB40","BC10","CA20","AD10","BD10","CD10"]);
  const q=ops.qualification(state);
  assert.equal(q.ties.length,2);
  for(const t of q.ties){
    assert.equal(t.decision,"organizer");
    assert.deepEqual(t.options.map(o=>o.id).sort(),["A","B","C"]);
  }
  assert.equal(q.entries.length,0);
  const choices={"group:1":"C","group:2":"C"};
  assert.throws(()=>ops.confirmedChange(state,{...approve,choices}),/ซ้ำ/);
  choices["group:2"]="A";
  state.snapshot=ops.confirmedChange(state,{...approve,choices}).approved;
  assert.deepEqual(ops.officialStandings(state)[0].rows.map(r=>r.team_id),["C","A","B","D"]);
});

test("unfinished, missing, duplicate and invalid meetings cannot open an official decision",()=>{
  for(const change of [
    s=>s.slots.pop(),s=>s.slots[0].match.status="scheduled",s=>s.slots[0].match.home_score=null,
    s=>s.slots[0].match=s.slots[1].match,s=>s.slots[0].match.home_score=-1,s=>s.slots[0].match.away_team_id="X",
  ]){
    const state=fixture();
    change(state);
    const q=ops.qualification(state);
    assert(!q.ready && !q.ties.length && !q.entries.length);
    assert(rows(state).every(r=>!r.qualifies && !r.tie_unresolved && !r.decision));
    assert.throws(()=>ops.confirmedChange(state,approve),/ยังไม่ครบ/);
  }
});

test("corrections honor official seeds, require a new ruling on a tie and protect a played dependent fixture",()=>{
  const state=fixture();
  state.snapshot=ops.confirmedChange(state,{...approve,choices:{"group:2":"B"}}).approved;
  const frozen=structuredClone(state.snapshot);
  state.slots.push({kind:"title",ref:7,home:"@A1",away:"@A2",
    match:{id:"7",home_team_id:"C",away_team_id:"B",status:"scheduled",home_score:null,away_score:null}});
  const correction={...approve,type:"score",score:{ref:5,home:4,away:2}};
  assert.throws(()=>ops.confirmedChange(state,correction),/คำตัดสิน/);
  const revised={...correction,choices:{"group:2":"A"}};
  assert.deepEqual(ops.confirmedChange(state,revised).bindings,[{ref:7,home:"C",away:"A"}]);
  Object.assign(state.slots.at(-1).match,{status:"finished",home_score:1,away_score:0,winner_team_id:"C"});
  assert.deepEqual(ops.proposeChange(state,revised).blocked,[7]);
  assert.throws(()=>ops.confirmedChange(state,revised),/มีผลการแข่งขันแล้ว/);
  assert.deepEqual(state.snapshot,frozen);
});

test("legacy policy is unchanged for every other slug, including lookalikes",()=>{
  for(const competitionSlug of [undefined,"league","lawyers-cup-28","lawyers-cup-28-general-2","Lawyers-Cup-28-General"]){
    const q=ops.qualification({...fixture(),competitionSlug});
    assert.deepEqual(q.entries.map(e=>e.teamId),["C","A"]);
    assert.equal(q.ties.length,0);
  }
});

test("server re-reads the competition by ID and ignores submitted slug, policy and proposed seeds",async()=>{
  const s=fixture();
  delete s.competitionSlug;
  let slug=edition, admin=false, lookups=0, writes=0;
  const db={
    from(table){
      assert.equal(table,"leagues");
      return {
        select(){return this;},
        eq(field,id){assert.deepEqual([field,id],["id","cup"]);return this;},
        async maybeSingle(){lookups++;return {data:slug ? {id:"cup",slug} : null};},
      };
    },
    async rpc(name,args){
      assert(admin);
      assert.equal(args.p_id,s.id);
      if(name==="standard_cup_state")return {data:s};
      assert.equal(name,"apply_standard_cup");
      assert.equal(args.p_revision,s.revision);
      assert.deepEqual(args.p_change.approved.map(e=>e.teamId),["C","B"]);
      writes++;
      return {error:null};
    },
  };
  const supabase={"@/lib/supabase-admin":{getSupabaseAdmin:()=>db}};
  const server=load("src/lib/standard-cup-server.ts",{"server-only":{},...supabase});
  const actions=load("src/app/admin/competitions/[id]/organizer-actions.ts",{
    ...supabase,"next/cache":{revalidatePath(){}}, "node:crypto":{},
    "@/lib/admin-server-auth":{requireAdminSession(){if(!admin)throw Error("session");}},
    "@/lib/standard-cup-server":server,"@/lib/standard-cup-schedule":schedule,"@/lib/standard-cup-operations":ops,
  });
  const cmd={...approve,competitionSlug:"league",policy:"legacy",approved:[{teamId:"A"}]};
  const save=(revision,command)=>actions.saveOrganizerCup("cup",revision,command);
  await assert.rejects(save(s.revision,cmd),/session/);
  assert.equal(lookups,0);
  admin=true;
  assert.equal(await server.readStandardCup("cup",{id:"another",slug:"league"}),null);
  assert.match((await save(s.revision-1,cmd)).error,/โหลดใหม่/);
  assert.match((await save(s.revision,cmd)).error,/คำตัดสิน/);
  slug=null;
  assert.match((await save(s.revision,cmd)).error,/โหลดใหม่/);
  assert.equal(writes,0);
  slug=edition;
  assert.equal((await save(s.revision,{...cmd,choices:{"group:2":"B"}})).error,"");
  assert.equal(writes,1);
});

test("multi-team peers outside the approved seeds remain unresolved without another tie-break",()=>{
  const s=fixture(["AB00","CA00","CB00","CD00","AD00","BD00"]);
  s.snapshot=ops.confirmedChange(s,{...approve,choices:{"group:1":"A","group:2":"C"}}).approved;
  const group=projectCenter(s,[],publicCopy).groups[0];
  assert.deepEqual(group.rows.map(r=>r.rank),[1,2,null,null]);
  assert(group.rows.slice(2).every(r=>!r.approved && r.decision==="organizer"));
});
