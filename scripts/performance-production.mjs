// Anonymous document timings only. Sequential, fixed host, no redirects, cookies or asset crawl.
import assert from "node:assert/strict";
import { Agent, get } from "node:https";
import { gunzipSync } from "node:zlib";
import { setTimeout as pause } from "node:timers/promises";

const origin = "https://ksw-web-rho.vercel.app";
function documentRead(path, agent, discover = false) {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const req = get(new URL(path, origin), { agent, headers: { "accept-encoding": "gzip" }, timeout: 30000 }, res => {
      const ttfb = Math.round(performance.now() - start), chunks = [];
      let bytes = 0;
      res.on("data", b => { bytes += b.length; if (discover) chunks.push(b); });
      res.on("error", reject);
      res.on("end", () => {
        if (res.statusCode !== 200) return reject(new Error("Unexpected HTTP " + res.statusCode));
        let detail;
        if (discover) {
          const body = Buffer.concat(chunks);
          const html = (res.headers["content-encoding"] === "gzip" ? gunzipSync(body) : body).toString();
          detail = html.match(/href="(\/competitions\/[^"?#/]+)"/)?.[1];
        }
        resolve({ ttfb, total: Math.round(performance.now() - start), bytes, reused: req.reusedSocket, detail });
      });
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}
const { detail } = await documentRead("/competitions", false, true);
assert(detail?.startsWith("/competitions/") && new URL(detail, origin).origin === origin);
const rows = [];
for (let iteration = 0; iteration < 3; iteration++) {
  for (const path of ["/", "/team", "/gallery", "/partners", "/competitions", detail]) {
    const agent = new Agent({ keepAlive: true, maxSockets: 1, maxCachedSessions: 0 });
    try {
      for (const visit of ["fresh", "reuse"]) {
        const sample = await documentRead(path, agent);
        rows.push({ route: path === detail ? "/competitions/[slug]" : path, visit, iteration, ...sample });
      }
    } finally { agent.destroy(); }
    await pause(350);
  }
}
console.log(JSON.stringify(rows));
