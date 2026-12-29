import assert from "node:assert/strict";
import test from "node:test";
import * as plan from "../src/app/lineup-builder/tactical-plan.ts";
import { tacticalAge } from "../src/app/lineup-builder/tactical-age.ts";
import { loadRatingModule } from "./lib/football-rating-test-support.mjs";

const { assignedBand, bands, canCover, checkQuotas, initialBoard, naturalBand, profiles, updateBoard } =
  loadRatingModule("src/app/lineup-builder/studio-rules.ts", { "./tactical-plan": plan });
const valid = [1,2,3,3,4,4,5,5,6,6];
const person = i => "Player " + i;
function lineup(outfield = valid, keeper = null) {
  const roster = new Map([[person(0), keeper]]);
  let board = updateBoard(initialBoard, { type: "pick", slot: 0, id: person(0) });
  outfield.forEach((natural, i) => {
    roster.set(person(i + 1), natural);
    board = updateBoard(board, { type: "pick", slot: i + 1, id: person(i + 1) });
  });
  return { board, roster };
}
const inspect = (...args) => {
  const { board, roster } = lineup(...args);
  return checkQuotas(board, roster);
};
const pick = (slot, id, natural, band = natural) => ({ type: "place", slot, id, natural, band });
const swap = (slot, from, id) => ({ type: "swap", slot, from, id });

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

test("each cap uses the assigned count, including plans over quota", () => {
  for (const [i,limit] of [1,1,2,2,2].entries()) {
    const over = [...valid];
    over[i === 0 ? 1 : 0] = i + 1;
    const q = inspect(over);
    assert.equal(q.totals[i].count, limit+1);
    assert.equal(q.totals[i].violation,1);
    assert.equal(q.missing,0);
    assert(!q.met);
  }
  assert.deepEqual(inspect().totals.map(row=>row.color),["White","Blue","Yellow","Red","Green","No band"]);
});

test("50+ minimum, no maximum, GK excluded at any age, no incomplete XI claim", () => {
  for (const n of [0,1,2,3,4,10]) {
    const field = [...valid.slice(0,10-n),...Array(n).fill(6)].slice(0,10);
    for(let i=0;i<10-n;i++) if(field[i]===6) field[i]=5;
    for(const age of [1,6,null]) {
      const q=inspect(field,age);
      assert.equal(q.totals[5].count,n);
      assert.equal(q.totals[5].violation,Math.max(0,2-n));
      assert.equal(q.met,n>=2);
    }
  }
  const {board,roster}=lineup();
  const missingGK=checkQuotas(updateBoard(board,{type:"remove",slot:0}),roster);
  assert(!missingGK.met && !missingGK.keeper);
  assert(!inspect(valid.slice(1)).met);
  const unknown=inspect([null,...valid.slice(1)]);
  assert(!unknown.met && unknown.unknown===1 && unknown.missing===0);
  const duplicate={...board,current:{...board.current,selectedPlayers:{...board.current.selectedPlayers,10:person(9)}}};
  assert(!checkQuotas(duplicate,roster).met);
  assert.equal(checkQuotas(duplicate,roster).totals[5].count,1);
});

test("same or younger only and assigned band controls return guidance", () => {
  for(const {id} of bands) for(const {id:target} of bands)
    assert.equal(canCover(id,target),target<=id);
  assert(!canCover(null,1));
  assert.deepEqual(bands.map(b=>b.rolling),[false,false,false,true,true,true]);
  const {board,roster}=lineup();
  for (const bad of [pick(1,person(1),1,2), pick(1,"unknown",null,1),pick(1,"eligible",5,null),
    pick(0,"keeper",6,6), pick(1,person(2),2,1),pick(11,"new",1),pick(2,"x",3,0)])
    assert.equal(updateBoard(board,bad),board);
  const down=updateBoard(board,pick(9,person(9),6,3));
  assert.equal(bands[assignedBand(down,roster,person(9))-1].rolling,false);
  const status=checkQuotas(down,roster);
  assert.equal(status.totals[2].violation,1);
  assert.equal(status.totals[5].violation,1);
  assert(!status.met);
  assert(checkQuotas(updateBoard(down,pick(9,person(9),6)),roster).met);
});

test("preview is pure, replaces one member and never silently reallocates", () => {
  const {board,roster}=lineup();
  roster.set("older",6);
  roster.set("missing",null);
  const before=structuredClone(board);
  const replacement=pick(2,"older",6,2);
  const preview=updateBoard(board,replacement);
  assert(checkQuotas(preview,roster).met);
  assert.deepEqual(board,before);
  assert.deepEqual(updateBoard(board,replacement),preview);
  assert.deepEqual([...preview.overrides],[["older",2]]);
  assert.equal(assignedBand(preview,roster,"older"),2);
  const other=updateBoard(preview,pick(1,"missing",null));
  assert.equal(checkQuotas(other,roster).unknown,1);
  assert.equal(assignedBand(other,roster,"older"),2);
  const changed=updateBoard(preview,pick(2,person(2),2));
  assert.equal(changed.overrides.size,0);
  assert.equal(assignedBand(updateBoard(changed,pick(2,"older",6)),roster,"older"),6);
});

test("outfield overrides follow identity through drag, swap, remap, Undo and reset", () => {
  const {board,roster}=lineup();
  const down=updateBoard(board,pick(10,person(10),6,2));
  const moved=updateBoard(down,{type:"move",slot:10,point:{x:12,y:20}});
  const swapped=updateBoard(moved,swap(3,10,person(10)));
  assert.equal(swapped.current.selectedPlayers[3],person(10));
  for(const formation of plan.formationOptions) {
    const remapped=updateBoard(swapped,{type:"formation",formation});
    assert.equal(assignedBand(remapped,roster,person(10)),2);
    assert.deepEqual(checkQuotas(remapped,roster),checkQuotas(down,roster));
    assert.deepEqual(updateBoard(remapped,{type:"undo"}),swapped);
  }
  assert.equal(updateBoard(swapped,{type:"reset"}).overrides.get(person(10)),2);
  const gap=updateBoard(swapped,{type:"remove",slot:4});
  assert.equal(updateBoard(gap,swap(4,3,person(10))).overrides.get(person(10)),2);
});

test("edits in either mode retire stale overrides on removal, replacement, clear and GK transitions", () => {
  const {board,roster}=lineup(valid,5);
  const down=updateBoard(board,pick(9,person(9),6,1));
  for(const action of [{type:"remove",slot:9},{type:"clear"},{type:"pick",slot:9,id:"new"},pick(9,"new",2)]) {
    const next=updateBoard(down,action);
    assert.equal(next.overrides.size,0);
    assert.equal(assignedBand(updateBoard(next,{type:"pick",slot:9,id:person(9)}),roster,person(9)),6);
  }
  const keeper=updateBoard(down,swap(0,9,person(9)));
  assert.equal(keeper.overrides.size,0);
  assert.equal(assignedBand(keeper,roster,person(9)),null);
  assert.equal(assignedBand(keeper,roster,person(0)),5);
  assert.equal(checkQuotas(keeper,roster).totals[4].count,3);
  assert(checkQuotas(updateBoard(keeper,swap(9,0,person(9))),roster).met);
  assert.equal(updateBoard(down,swap(9,0,person(0))).overrides.size,0);
});
