import assert from "node:assert/strict";
import test from "node:test";
import { selectHomeGallery } from "../src/lib/home-gallery.ts";

const image = (id, props = {}) => ({
  id,
  title: `Photo ${id}`,
  category: "matchday",
  image_url: `https://example.invalid/full/${id}.webp`,
  thumbnail_url: `https://example.invalid/thumb/${id}.webp`,
  is_active: true,
  is_featured: true,
  ...props,
});

test("the first active featured team photo is the cover; the journal preserves Gallery order", () => {
  const { hero, journal } = selectHomeGallery([
    image("first"),
    image("hidden", { category: "team-photo", is_active: false }),
    image("unfeatured", { category: "team-photo", is_featured: false }),
    image("hero", { category: "team-photo" }),
    image("second", { category: "sideline" }),
    image("third", { category: "community" }),
    image("fourth"),
  ]);
  assert.equal(hero.id, "hero");
  assert.equal(hero.fullSrc, "https://example.invalid/full/hero.webp");
  assert.deepEqual(journal.map(({ id, category }) => [id, category]), [
    ["first", "matchday"], ["second", "sideline"], ["third", "community"],
  ]);
  assert.equal(journal[0].thumbnailSrc, "https://example.invalid/thumb/first.webp");
});

test("never reuses the cover or fills empty slots with duplicates, inactive or unfeatured records", () => {
  const cover = image("cover", { category: "team-photo" });
  const { journal } = selectHomeGallery([
    image("cover-copy", { image_url: cover.image_url + "#photo" }),
    cover,
    image("only", { image_url: "/images/gallery/published.jpg", thumbnail_url: null }),
    image("only", { image_url: "/images/gallery/another.jpg" }),
    image("hidden", { is_active: false }),
    image("not-featured", { is_featured: false }),
  ]);
  assert.deepEqual(journal.map(({ id }) => id), ["only"]);
  assert.equal(journal[0].thumbnailSrc, "/images/gallery/published.jpg");
});

test("missing cover stays empty and invalid image references are not rendered", () => {
  const { hero, journal } = selectHomeGallery([
    image("external-protocol", { image_url: "//example.invalid/image.jpg", category: "team-photo" }),
    image("script", { image_url: "javascript:alert(0)" }),
    image("bad-thumb", { thumbnail_url: "data:image/png,invalid" }),
    image("untitled", { title: " " }),
  ]);
  assert.equal(hero, undefined);
  assert.deepEqual(journal.map(({ id }) => id), ["bad-thumb"]);
  assert.equal(journal[0].thumbnailSrc, journal[0].fullSrc);
  assert.deepEqual(selectHomeGallery([]), { hero: undefined, journal: [] });
});
