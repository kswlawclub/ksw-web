import assert from "node:assert/strict";
import test from "node:test";
import { selectEditorialPhoto } from "./editorial-photo.ts";

const talk = { category: "Team Photo", title: "Team Talk", src: "/talk-thumb", fullSrc: "/talk" };
const other = { category: "Other", title: "Together", src: "/other" };
const match = { category: "Matchday", title: "Match", src: "/match" };

test("selects the first Matchday without changing the order of the grid", () => {
  const ordered = Object.freeze([talk, other, match, { ...match, src: "/second" }]);
  assert.equal(selectEditorialPhoto(ordered), match);
  assert.deepEqual(ordered.map(photo => photo.src), ["/talk-thumb", "/other", "/match", "/second"]);
});

test("does not use Team Talk or a renamed copy of its image while an alternative exists", () => {
  const copy = { ...talk, category: "Matchday", title: "Another caption", src: "/another-thumb" };
  assert.equal(selectEditorialPhoto([talk, copy, other]), other);
  assert.equal(selectEditorialPhoto([other, match]), match);
});

test("uses the first available photo without a Matchday, or no photo for an empty list", () => {
  assert.equal(selectEditorialPhoto([other, { ...other, src: "/later" }]), other);
  assert.equal(selectEditorialPhoto([talk]), talk);
  assert.equal(selectEditorialPhoto([]), null);
});
