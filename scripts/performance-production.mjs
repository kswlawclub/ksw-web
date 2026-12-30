// Anonymous document timings only. Sequential, fixed host, no redirects, cookies or asset crawl.
import { Agent, get } from "node:https";

import { setTimeout as pause } from "node:timers/promises";

const origin = "https://kswlawyersclub.com";
function documentRead(path, agent) {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const req = get(new URL(path, origin), { agent, headers: { "accept-encoding": "gzip" }, timeout: 30000 }, res => {
      const ttfb = Math.round(performance.now() - start);
      let bytes = 0;
      res.on("data", b => { bytes += b.length; });
      res.on("error", reject);
      res.on("end", () => {
        if (res.statusCode !== 200) return reject(new Error("Unexpected HTTP " + res.statusCode));
        resolve({ ttfb, total: Math.round(performance.now() - start), bytes, reused: req.reusedSocket });
      });
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}
const rows = [];
const routes = ["/", "/team", "/gallery", "/partners", "/competitions",
  "/competitions/lawyers-cup-28-general", "/competitions/thai-lawyers-league-season-6"];
for (let iteration = 0; iteration < 3; iteration++) {
  for (const path of routes) {
    const agent = new Agent({ keepAlive: true, maxSockets: 1, maxCachedSessions: 0 });
    try {
      for (const visit of ["fresh", "reuse"]) {
        const sample = await documentRead(path, agent);
        rows.push({ route: path, visit, iteration, ...sample });
      }
    } finally { agent.destroy(); }
    await pause(350);
  }
}
console.log(JSON.stringify(rows));
