import assert from "node:assert/strict";
import { createRequire } from "node:module";
import sharp from "sharp";

const { parse } = createRequire(import.meta.url)("next/dist/compiled/node-html-parser");
const origin = "https://kswlawyersclub.com";
const agents = ["facebookexternalhit/1.1", "Line-Poker/1.0", "Line/13.0"];
const schedule = "8–10 ม.ค. 2570 · 36 ทีม · 8 กลุ่ม · 80 นัด";

async function read(base, path, agent, status) {
  const response = await fetch(base + path, { redirect: "manual", headers: { "user-agent": agent } });
  assert.equal(response.status, status, agent + " " + path);
  const html = await response.text();
  const head = parse(html).querySelector("head");
  assert(head, agent + " initial head: " + path);
  const meta = key => head.querySelector(`meta[${key.startsWith("og:") ? "property" : "name"}="${key}"]`)?.getAttribute("content");
  return { html, head, meta };
}

export async function checkDenied(base, path, title, id) {
  for (const key of [path, "/competitions/missing-fixture"]) {
    const { html, head } = await read(base, key, agents[0], 404);
    assert(!head.querySelector('meta[property^="og:"],meta[name^="twitter:"],link[rel="canonical"]'));
    for (const value of [title, schedule, id, "/share/", "80 นัด"]) assert(!html.includes(value), value);
  }
}

export async function checkPreview(base, path, title, isEvent) {
  const art = isEvent ? "/share/lawyers-cup-28-general-v1.png" : "/share/ksw-competition-center-v1.png";
  let description;
  for (const agent of agents) {
    const { head, meta } = await read(base, path, agent, 200);
    const expected = {
      "og:url": origin + path, "og:title": title, "og:type": "website", "og:site_name": "KSW Competition Center",
      "og:image": origin + art, "og:image:type": "image/png", "og:image:width": "1200", "og:image:height": "630",
      "og:image:alt": isEvent ? title + " · " + schedule : "KSW Competition Center",
      "twitter:card": "summary_large_image", "twitter:title": title, "twitter:image": origin + art,
    };
    for (const [key, value] of Object.entries(expected)) assert.equal(meta(key), value, agent + " " + key);
    assert.equal(head.querySelector('link[rel="canonical"]').getAttribute("href"), origin + path);
    description = meta("description");
    assert(description && description.startsWith(schedule) === isEvent);
    assert.equal(meta("og:description"), description);
    assert.equal(meta("twitter:description"), description);
    assert.equal(meta("twitter:image:alt"), meta("og:image:alt"));
    if (!isEvent) assert.doesNotMatch(head.text, /LAWYER’S CUP|36 ทีม|80 นัด/);
  }
  const image = await fetch(base + art, { redirect: "manual" });
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("content-type"), "image/png");
  const bytes = Buffer.from(await image.arrayBuffer());
  assert(bytes.length < 500000);
  const { width, height } = await sharp(bytes).metadata();
  assert.deepEqual([width, height], [1200, 630]);
  console.log("PASS anonymous initial head, canonical, OG/Twitter and PNG", path, bytes.length);
  return { title, description, art };
}

// Neutral size proof; not a screenshot of a third-party app. All requests stay on loopback.
export async function mobileProof(ctx, base, url, preview, capture) {
  const page = await ctx.newPage();
  try {
    await page.setViewportSize({ width: 390, height: 370 });
    await page.setContent(`<!doctype html><html lang="th"><meta charset="UTF-8"><style>
      body{background:#eef1f4;margin:14px;font:15px/1.4 system-ui;color:#172638}
      a{display:block;background:white;color:inherit;text-decoration:none;overflow:hidden;border-radius:8px}
      img{display:block;width:100%}div{padding:12px}small{color:#596875}strong{display:block;margin:4px 0}
      span{display:block;color:#405467;font-size:14px}
    </style><a><img alt=""><div><small></small><strong></strong><span></span></div></a></html>`);
    await page.evaluate(async ({ href, src, domain, title, description }) => {
      document.querySelector("a").href = href;
      document.querySelector("small").textContent = domain;
      document.querySelector("strong").textContent = title;
      document.querySelector("span").textContent = description;
      document.images[0].src = src;
      await document.images[0].decode();
    }, { ...preview, href: base + new URL(url).pathname, src: base + preview.art, domain: new URL(url).hostname });
    await capture("share-card-390", { fullPage: true }, page);
    await page.locator("img").tap();
    await page.getByRole("heading", { name: preview.title, exact: true }).waitFor();
  } finally { await page.close(); }
}
