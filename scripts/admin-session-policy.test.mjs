// Synthetic issuer, clock and host cookie jar. No live credentials or services.
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import test from "node:test";
import * as auth from "../src/lib/admin-auth.ts";
import { loadRatingModule as load } from "./lib/football-rating-test-support.mjs";

const week = 604800;
const eightHours = 8 * 3600;
const start = Date.UTC(2026, 11, 31, 12);
function fixture(t) {
  const password = randomUUID(), secret = randomUUID();
  const previous = process.env;
  process.env = { ...previous, NODE_ENV:"production", KSW_ADMIN_PASSWORD:password, KSW_ADMIN_SESSION_SECRET:secret };
  t.after(() => { process.env = previous; });
  let now = start, value;
  t.mock.method(Date, "now", () => now);
  const writes = [];
  const jar = {
    get(name) {
      assert.equal(name, auth.ADMIN_SESSION_COOKIE);
      return value ? { value } : undefined;
    },
    set(name, next, options) {
      assert.equal(name, auth.ADMIN_SESSION_COOKIE);
      writes.push(options);
      value = next;
    },
  };
  const server = load("src/lib/admin-server-auth.ts", {
    "server-only":{}, "next/headers":{ cookies:async () => jar }, "@/lib/admin-auth":auth,
  });
  const actions = load("src/app/admin/actions.ts", {
    "@/lib/admin-auth":auth, "@/lib/admin-server-auth":server, "next/navigation":{ redirect:path => { throw Error(path); } },
  });
  // Independent fixture in the original eight-hour issuer's wire format.
  const legacyExpiry = start + eightHours * 1000;
  const legacy = legacyExpiry + "." + createHmac("sha256", secret).update(String(legacyExpiry)).digest("hex");
  return {
    ...server, ...actions, password, writes, legacy, value:() => value,
    install:input => { value = input; },
    elapsed:ms => { now = start + ms; },
  };
}

const flags = { httpOnly:true, secure:true, sameSite:"lax", path:"/" };

test("only a successful password sign-in sets a host-only cookie and signed seven-day deadline", async t => {
  const f = fixture(t);
  assert.equal(auth.ADMIN_SESSION_MAX_AGE, week);
  assert.equal((await f.loginAdmin("wrong")).ok, false);
  assert.equal(f.writes.length, 0);
  assert.equal((await f.loginAdmin(f.password)).ok, true);
  assert.deepEqual(f.writes, [{...flags,maxAge:week}]);
  const original = f.value();
  assert.equal(Number(original.split(".")[0]), start + week * 1000);
  for (const elapsed of [0, eightHours*1000, week*1000-1]) {
    f.elapsed(elapsed);
    await f.requireAdminSession();
    assert.equal(await f.getAdminSession(), true);
  }
  for (const elapsed of [week*1000, week*1000+1]) {
    f.elapsed(elapsed);
    await assert.rejects(f.requireAdminSession(), /Unauthorized/);
  }
  assert(f.value() === original);
  assert.equal(f.writes.length, 1);
  assert.equal((await f.loginAdmin(f.password)).ok, true);
  assert.equal(Number(f.value().split(".")[0]), start + week*2000 + 1);
  assert.equal(f.writes.length, 2);
});

test("unexpired eight-hour cookie stays valid only to its own original deadline, without refresh", async t => {
  const f = fixture(t);
  f.install(f.legacy);
  f.elapsed(eightHours*1000-1);
  await f.requireAdminSession();
  for (const elapsed of [eightHours*1000, eightHours*1000+1]) {
    f.elapsed(elapsed);
    await assert.rejects(f.requireAdminSession(), /Unauthorized/);
  }
  assert.equal(f.writes.length, 0);
});

test("missing, malformed, modified expiry or signature and unconfigured issuer fail closed", async t => {
  const f = fixture(t);
  const [end, signature] = f.legacy.split(".");
  const changed = (signature.startsWith("a") ? "b" : "a") + signature.slice(1);
  for (const invalid of [undefined, "", "malformed", end, end+".", "invalid."+signature,
    (Number(end)+1)+"."+signature, end+"."+changed]) {
    f.install(invalid);
    assert.equal(await f.getAdminSession(), false);
    await assert.rejects(f.requireAdminSession(), /Unauthorized/);
  }
  f.install(f.legacy);
  delete process.env.KSW_ADMIN_SESSION_SECRET;
  assert.equal(await f.getAdminSession(), false);
  assert.equal((await f.loginAdmin(f.password)).ok, false);
  assert.equal(f.writes.length, 0);
});

test("logout expires the local cookie without retroactively revoking an issued token", async t => {
  const f = fixture(t);
  await f.loginAdmin(f.password);
  const issued = f.value();
  await assert.rejects(f.logoutAdmin(), /\/admin\/login/);
  assert.deepEqual(f.writes[1], {...flags,maxAge:0});
  assert.equal(await f.getAdminSession(), false);
  assert.equal(await auth.isValidAdminSessionValue(issued), true);
});
