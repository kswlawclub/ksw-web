// Local Test only. Build with the loopback URL from the member fixture.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import next from "next";
import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_MAX_AGE, createAdminSessionValue, isValidAdminSessionValue } from "../src/lib/admin-auth.ts";

assert.equal(process.env.NODE_ENV, "production");
for (const f of [".env",".env.local",".env.production",".env.production.local"]) assert(!existsSync(f));
const fixture = "http://127.0.0.1:49517";
const password = randomUUID();
Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: fixture, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture-only",
  SUPABASE_SERVICE_ROLE_KEY:"fixture-only", KSW_ADMIN_PASSWORD:password, KSW_ADMIN_SESSION_SECRET:randomUUID(),
});
const origins = new Set([fixture]);
const original = globalThis.fetch;
globalThis.fetch = (resource, init) => {
  assert(origins.has(new URL(resource instanceof Request ? resource.url : resource).origin));
  return original(resource, init);
};
const now = Date.now;
const expiry = ADMIN_SESSION_MAX_AGE * 1000;
assert.equal(expiry, 604800000);
const issued = now();
let expired;
try {
  Date.now = () => issued;
  const session = await createAdminSessionValue();
  assert.equal(Number(session.split(".")[0]), issued + expiry);
  for (const [elapsed, expected] of [[0,true],[expiry-1,true],[expiry,false],[expiry+1,false]]) {
    Date.now = () => issued + elapsed;
    assert.equal(await isValidAdminSessionValue(session), expected);
  }
  Date.now = () => issued - expiry - 1;
  expired = await createAdminSessionValue();
} finally { Date.now = now; }
console.log("PASS absolute clock and exact expiry");
let reads = 0;
const db = createServer((req,res) => {
  if(!["HEAD","GET"].includes(req.method)) { res.writeHead(405); res.end(); return; }
  if(req.url.startsWith("/rest/v1/club_members?")) reads++;
  res.writeHead(200, {"content-type":"application/json","content-range":"*/0"});
  res.end("[]");
});
let app, server, browser;
try {
  db.listen(49517,"127.0.0.1");
  await once(db,"listening");
  app = next({ dev:false, hostname:"127.0.0.1" });
  await app.prepare();
  server = createServer(app.getRequestHandler());
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const other = base.replace("127.0.0.1","localhost");
  origins.add(base);
  origins.add(other);
  console.log("Local Test",process.pid,process.ppid,server.address().port,db.address().port);
  const { chromium } = createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
  browser = await chromium.launch({channel:"chrome",headless:true,args:["--disable-sync","--disable-background-networking","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost"]});
  const ctx = await browser.newContext({serviceWorkers:"block"});
  ctx.setDefaultTimeout(6000);
  let offline = false, expireRead = false;
  await ctx.route("**/*", async route=>{
    const url = new URL(route.request().url());
    if(!origins.has(url.origin) || (offline && url.pathname==="/api/admin/session")) return route.abort();
    if(expireRead && url.pathname==="/admin/members" && route.request().method()==="POST"){
      await ctx.addCookies([{name:ADMIN_SESSION_COOKIE,value:expired,url:base,secure:true,httpOnly:true}]);
    }
    await route.continue();
  });
  const sessionPath = "/api/admin/session", login = "/admin/login", members = "/admin/members";
  // Browser transport honors Secure cookies on trustworthy loopback origins.
  const probe = await ctx.newPage();
  const status = async (origin=base) => {
    const result = await probe.goto(origin+sessionPath);
    assert.match(result.headers()["cache-control"],/no-store/);
    return (await result.json()).authenticated;
  };
  const guard = async (valid, origin=base) => {
    assert.equal(await status(origin),valid);
    for(const headers of [{},{RSC:"1"},{RSC:"1","Next-Router-Prefetch":"1",purpose:"prefetch"}]){
      const path = await probe.evaluate(async ({members,headers})=>{
        const r = await fetch(members,{headers,cache:"no-store"});
        return new URL(r.url).pathname;
      },{members,headers});
      assert.equal(path,valid?members:login);
    }
  };
  const validSample = await createAdminSessionValue();
  const modified = validSample.slice(0,-1) + (validSample.endsWith("a") ? "b" : "a");
  for (const value of [null,"malformed",modified,expired]) {
    if(value) await ctx.addCookies([{name:ADMIN_SESSION_COOKIE,value,url:base,secure:true,httpOnly:true}]);
    await guard(false);
  }
  await ctx.clearCookies();
  console.log("PASS absent, malformed, tampered, expired on document/RSC/prefetch");
  const a = await ctx.newPage(), b = await ctx.newPage();
  await a.goto(base+members);
  await b.goto(base+members);
  for(const page of [a,b]) await page.locator('input[type="password"]').waitFor();
  await a.bringToFront();
  await a.locator("input").fill(password);
  const loginStart = Date.now();
  const submitted = a.waitForResponse(r=>r.request().method()==="POST" && r.url()===base+login);
  await a.locator("main form button").click();
  await a.waitForURL(base+"/admin");
  const headers = await (await submitted).headerValues("set-cookie");
  const issuedCookie = headers.find(line => line.startsWith(ADMIN_SESSION_COOKIE+"="));
  assert(issuedCookie);
  const attributes = issuedCookie.split(";").slice(1).map(s=>s.trim().toLowerCase());
  for (const attr of ["max-age=604800","httponly","secure","samesite=lax","path=/"]) assert(attributes.includes(attr));
  assert(!attributes.some(s=>s.startsWith("domain=")));
  const current = async () => (await ctx.cookies()).find(c=>c.name===ADMIN_SESSION_COOKIE && c.domain===new URL(base).hostname);
  const initial = await current();
  assert(initial);
  const deadline = Number(initial.value.split(".")[0]);
  assert(deadline >= loginStart + expiry && deadline <= Date.now() + expiry);
  assert(Math.abs(initial.expires * 1000 - deadline) < 5000);
  console.log("PASS seven-day signed deadline and host-only production cookie attributes");
  await guard(true);
  await guard(false,other);
  await a.locator('aside a[href="/admin/members"]').click();
  await a.locator(".mr-count").waitFor();
  assert(reads>0);
  const resume = page => page.evaluate(()=>{
    window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}));
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });
  await resume(a);
  await a.reload();
  await a.locator(".mr-count").waitFor();
  await a.goBack();
  await a.waitForURL(base+"/admin");
  await a.goForward();
  await a.locator(".mr-count").waitFor();
  await guard(true);
  console.log("PASS same-host valid resume, action read, history, other host denied");
  await b.bringToFront();
  await resume(b);
  await b.waitForURL(base+"/admin",{timeout:3000}).catch(()=>{});
  assert.equal(await status(),true);
  const stale = b.url()===base+login && await b.locator("input[type=password]").isVisible();
  console.log("valid session with stale password prompt on resumed sibling",stale);
  if(stale) await b.reload();
  await b.waitForURL(base+"/admin");
  const resumed = await current();
  assert(resumed.value === initial.value && resumed.expires === initial.expires);
  console.log("PASS stale login recovery without renewal");
  await a.bringToFront();
  await a.locator(".mc-tools form button").click();
  await a.waitForURL(base+login);
  assert(!await current());
  await guard(false);
  await b.reload();
  await b.waitForURL(base+login);
  assert.equal(await status(),false);
  console.log("PASS logout and sibling denial");
  // Resume while offline must not navigate. A fresh auth failure cannot
  // authorize a protected Server Action even when its page was loaded earlier.
  offline = true;
  const failure = b.waitForEvent("requestfailed",req=>req.url()===base+sessionPath);
  await resume(b);
  await failure;
  assert.equal(b.url(),base+login);
  offline = false;
  await b.locator("input").fill(password);
  await b.locator("main form button").click();
  await b.waitForURL(base+"/admin");
  await b.goto(base+members);
  await b.locator(".mr-count").waitFor();
  const previous = reads;
  expireRead = true;
  const denied = b.waitForResponse(r=>r.request().method()==="POST" && r.url()===base+members);
  await b.reload();
  const result = await denied;
  assert([303,307,403].includes(result.status()));
  await guard(false);
  assert.equal(reads,previous);
  console.log("PASS offline login, expired action stopped before member read");
  await ctx.close();
  assert.equal(stale,false,"resumed login must not prompt again with a verified same-host session");
} catch(error) {
  process.exitCode=1;
  console.error(error.name, error.stack.split("\n").filter(s=>s.includes("browser.mjs")).join(" "));
} finally {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
  db.closeAllConnections();
  db.close();
  await app?.close();
}
