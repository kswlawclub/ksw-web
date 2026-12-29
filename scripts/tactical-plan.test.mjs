import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { formationOptions, formationPositions, initialStudio, updatePlan } from "../src/app/lineup-builder/tactical-plan.ts";
import { bangkokYearBE, referenceYears, tacticalAge } from "../src/app/lineup-builder/tactical-age.ts";

test("Studio uses the Bangkok new year and a five-year window on each side", () => {
  assert.equal(bangkokYearBE(new Date("2026-12-31T16:59:59.999Z")),2569);
  assert.equal(bangkokYearBE(new Date("2026-12-31T17:00:00Z")),2570);
  assert.deepEqual(referenceYears(2569),[2564,2565,2566,2567,2568,2569,2570,2571,2572,2573,2574]);
});

test("Studio age uses the selected calendar year without validating a future birth or producing a negative age", () => {
  for (const [birth,age] of [[2527,42],[2535,34],[2569,0],[2400,169]]) {
    assert.equal(tacticalAge(birth,2569,2569),age);
    assert.equal(tacticalAge(birth,2570,2569),age+1);
  }
  assert.equal(tacticalAge(2569,2568,2569),null);
  for (const birth of [null,undefined,0,2399,2570,NaN,Infinity,2535.1,"2535"]) {
    assert.equal(tacticalAge(birth,2570,2569),null);
  }
});

const all = Array.from({ length: 11 }, (_, i) => i);
const switchTo = (state, formation) => updatePlan(state, { type: "formation", formation });
const undo = state => updatePlan(state, { type: "undo" });
const ids = state => Object.values(state.current.selectedPlayers).sort();

function fixture(formation, slots = all) {
  const selectedPlayers = Object.fromEntries(slots.map(i => [i, "person-" + (23 - i)]));
  const customPositions = { 3: { x: 93.25, y: 25.75 }, 9: { x: 5, y: 95 } };
  return { current: { formation, selectedPlayers, customPositions }, previous: null };
}

test("33 reviewed shapes match their role, side, row and tactical number table", () => {
  const table = readFileSync(new URL("../docs/evidence/issue-138-v1-1-1/MAPPING.md", import.meta.url), "utf8");
  assert.equal(formationOptions.length, 33);
  for (const name of formationOptions) {
    const slots = formationPositions(name);
    assert.deepEqual(slots.map(s => s.number).sort((a,b) => a-b), all.map(i => i+1), name);
    assert.equal(slots[0].label, "GK");
    assert.equal(slots[0].number, 1);
    assert.equal(slots.filter(s => s.label === "GK").length, 1);
    const lines = [...new Set(slots.map(s => s.y))].map(y => slots.filter(s => s.y === y)
      .map(s => s.number + " " + s.label + "-" + (s.x < 50 ? "L" : s.x > 50 ? "R" : "C")).join(", "));
    assert(table.includes("| " + name + " | " + lines.join(" / ") + " |"), name);
  }
});

test("33 x 33: empty, GK only, two partial XIs, outfield only and full; precise undo", () => {
  const subsets = [[], [0], [2,3,5,8,10], [0,1,4,6,7,9], all.slice(1), all];
  for (const from of formationOptions) {
    for (const slots of subsets) {
      const initial = fixture(from, slots);
      const originalSlots = formationPositions(from);
      const original = structuredClone(initial);
      for (const to of formationOptions) {
        const next = switchTo(initial, to);
        const description = from + " to " + to + " (" + slots.length + ")";
        if (from === to) assert.equal(next, initial);
        else assert.deepEqual(next.current.customPositions, {});
        assert.equal(next.current.formation, to);
        assert.deepEqual(ids(next), ids(original), description);
        assert.equal(new Set(ids(next)).size, slots.length);
        assert(Object.keys(next.current.selectedPlayers).every(key => all.includes(Number(key))));
        assert.equal(next.current.selectedPlayers[0], original.current.selectedPlayers[0]);
        if (slots === all) {
          const target = formationPositions(to);
          for (const [slot, id] of Object.entries(next.current.selectedPlayers)) {
            const prior = Object.values(original.current.selectedPlayers).indexOf(id);
            assert.notEqual(originalSlots[prior].side * target[slot].side, -1, description);
          }
        }
        assert.deepEqual(next, switchTo(initial, to), description);
        assert.deepEqual(undo(next), original, description);
        assert.deepEqual(initial, original);
      }
    }
  }
});

test("back four, holding pivot and repeated roles use lane and role, not a copied index", () => {
  const start = fixture("4-3-3");
  for (const name of ["4-2-3-1", "4-4-2", "4-1-4-1", "4-3-3 False 9"]) {
    const next = switchTo(start, name);
    const byNumber = state => formationPositions(state.current.formation)
      .map((slot,i) => [slot.number, state.current.selectedPlayers[i]]).sort(([a],[b]) => a-b);
    assert.deepEqual(byNumber(next), byNumber(start), name);
  }
  const holding = switchTo(start, "4-3-3 Holding");
  assert.deepEqual(holding.current.selectedPlayers, {
    ...start.current.selectedPlayers, 5:start.current.selectedPlayers[6], 6:start.current.selectedPlayers[5],
  });
  const attacking = switchTo(holding, "4-3-3 Attack");
  assert.equal(attacking.current.selectedPlayers[5], holding.current.selectedPlayers[5]); // DM 6 -> left CM 6
  assert.equal(attacking.current.selectedPlayers[7], holding.current.selectedPlayers[6]); // CM 10 -> AM 10
  for (const name of ["3-5-2", "5-3-2"]) {
    const next = switchTo(start, name);
    const slots = formationPositions(name);
    const left = name === "3-5-2" ? "LWB" : "LB";
    const right = name === "3-5-2" ? "RWB" : "RB";
    const labels = slots.map(s => s.label + s.side);
    for (const [index, label] of [[1,left+"-1"],[2,"CB-1"],[3,"CB1"],[4,right+"1"],[6,"CB0"]]) {
      assert.equal(next.current.selectedPlayers[labels.indexOf(label)],start.current.selectedPlayers[index]);
    }
  }
  // No. 6 in a back three is a defender. A single DM should not become a CB.
  const partial = switchTo(fixture("4-1-4-1", [5]), "3-3-3-1");
  const slot = formationPositions("3-3-3-1")[Object.keys(partial.current.selectedPlayers)[0]];
  assert.equal(slot.label, "DM");
  assert.notEqual(slot.number, 6);
});

test("successive switches retain the XI but replace the sole undo snapshot", () => {
  let state = fixture("4-3-3", [0, 2, 3, 5, 8, 10]);
  const people = ids(state);
  for (const formation of formationOptions) {
    const prior = state.current;
    state = switchTo(state, formation);
    assert.deepEqual(ids(state), people);
    assert.equal(switchTo(state, formation), state);
    const restored = undo(state);
    assert.deepEqual(restored.current, prior);
    assert.equal(restored.previous, null);
    assert.equal(undo(restored), restored);
  }
});

test("swap exchanges occupied slots, moves to a gap and rejects stale sources and duplicates", () => {
  const state = fixture("4-3-3", [0,2,3]);
  const { selectedPlayers: players, customPositions } = state.current;
  const action = { type: "swap", from: 2, slot: 3, id: players[2] };
  const swapped = updatePlan(state, action);
  assert.deepEqual(swapped.current.selectedPlayers, {0:players[0], 2:players[3], 3:players[2]});
  assert.equal(swapped.current.customPositions, customPositions);
  assert.equal(updatePlan(swapped, action), swapped);
  const moved = updatePlan(state, { ...action, slot: 5 });
  assert.deepEqual(moved.current.selectedPlayers, {0:players[0], 3:players[3], 5:players[2]});
  assert.equal(moved.current.customPositions, customPositions);
  for (const invalid of [
    { ...action, slot: 2 }, { ...action, slot: 11 }, { ...action, from: -1 },
    { ...action, from: 1 }, { ...action, id: players[0] }, { type: "pick", id: players[2], slot: 3 },
    { type: "pick", id: players[2], slot: 1 }, { type: "remove", slot: 10 },
  ]) assert.equal(updatePlan(state, invalid), state);
});

test("explicit edits retire undo; clear and reset each preserve the other half of a plan", () => {
  const start = fixture("4-3-3");
  assert.deepEqual(updatePlan(start,{type:"clear"}).current, { ...start.current, selectedPlayers:{} });
  assert.deepEqual(updatePlan(start,{type:"reset"}).current, { ...start.current, customPositions:{} });
  const state = switchTo(start, "4-2-3-1");
  const id = state.current.selectedPlayers[2];
  assert.equal(updatePlan(state, { type:"pick", slot:2, id }), state);
  for (const edit of [
    { type:"swap", from:2, slot:3, id }, { type:"pick", slot:2, id:"new" },
    { type:"remove", slot:2 }, { type:"move", slot:2, point:{x:24,y:61} },
    { type:"clear" }, { type:"reset" },
  ]) {
    const edited = updatePlan(state, edit);
    assert.equal(edited.previous, null);
    assert.equal(undo(edited), edited);
  }
  const picked = updatePlan(switchTo(initialStudio, "3-5-2"), { type:"pick", slot:2, id:"new" });
  assert.deepEqual(undo(picked).current.selectedPlayers, { 2:"new" });
});
