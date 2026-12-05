import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import test from "node:test";
import { loadRatingModule as load } from "../lib/football-rating-test-support.mjs";

const name = "ksw-member-otp-flow";
const email = "member@example.invalid";

function fixture(t) {
  const env = process.env;
  process.env = { ...env, NODE_ENV: "production", KSW_ADMIN_SESSION_SECRET: "fixture-secret" };
  t.after(() => { process.env = env; });
  const jar = {
    value: undefined, writes: [],
    get(key) { assert.equal(key, name); return { value: this.value }; },
    set(key, value, options) {
      assert.equal(key, name);
      this.value = value;
      this.writes.push(options);
    },
  };
  const helper = load("src/lib/member-otp-flow.ts", {
    "server-only": {}, "node:crypto": crypto, "next/headers": { cookies: async () => jar },
  });
  return { helper, jar };
}

test("flow stores an opaque address with a random ID and an enforced 600-second deadline", async t => {
  const { helper, jar } = fixture(t);
  const now = Date.now();
  t.mock.method(Date, "now", () => now);
  const first = await helper.startMemberOtpFlow("  MEMBER@Example.Invalid ");
  assert.equal(first.email, email);
  assert.deepEqual(Object.keys(first).sort(), ["email", "id"]);
  const bytes = Buffer.from(jar.value, "base64url");
  for (const text of [email, first.id]) assert.equal(bytes.includes(Buffer.from(text)), false);
  assert.deepEqual(jar.writes, [{
    httpOnly: true, sameSite: "lax", secure: true, path: "/member",
    maxAge: 600, expires: new Date(now + 600_000),
  }]);
  Date.now.mock.mockImplementation(() => now + 599_999);
  assert.deepEqual(await helper.readMemberOtpFlow(), first);
  Date.now.mock.mockImplementation(() => now + 600_000);
  assert.equal(await helper.readMemberOtpFlow(), null);
  assert.equal(jar.writes.length, 1, "read never renews or clears a cookie");
  assert.notEqual((await helper.startMemberOtpFlow(email)).id, first.id);
  await helper.clearMemberOtpFlow();
  assert.deepEqual(jar.writes.at(-1), { httpOnly: true, sameSite: "lax", secure: true, path: "/member", maxAge: 0 });
  assert.equal(await helper.readMemberOtpFlow(), null);
});

test("missing key, malformed addresses, rotated key, and modified cookies fail closed", async t => {
  const { helper, jar } = fixture(t);
  for (const input of [null, {}, "invalid", "a".repeat(250) + "@x.invalid"]) {
    assert.equal(await helper.startMemberOtpFlow(input), null);
  }
  assert.equal(jar.writes.length, 0);
  await helper.startMemberOtpFlow(email);
  const original = jar.value;
  const bytes = Buffer.from(original, "base64url");
  for (const index of [0, 12, bytes.length - 1]) {
    const modified = Buffer.from(bytes);
    modified[index] ^= 1;
    jar.value = modified.toString("base64url");
    assert.equal(await helper.readMemberOtpFlow(), null);
  }
  for (jar.value of [undefined, "", "!", "a", original + "=", "A".repeat(4000)]) {
    assert.equal(await helper.readMemberOtpFlow(), null);
  }
  jar.value = original;
  process.env.KSW_ADMIN_SESSION_SECRET = "rotated";
  assert.equal(await helper.readMemberOtpFlow(), null);
  delete process.env.KSW_ADMIN_SESSION_SECRET;
  assert.equal(await helper.startMemberOtpFlow(email), null);
  assert.equal(jar.writes.length, 1);
});

test("stale forms cannot touch the current flow; verify and resend use only its address", async t => {
  const { helper, jar } = fixture(t);
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const attempts = [], sent = [], verified = [];
  let allowed = false;
  const actions = load("src/app/member/actions.ts", {
    "@/lib/member-otp-flow": helper,
    "@/lib/member-access": { memberAccessEnabled: () => true, issueMemberSession: () => true,
      currentMemberAccess: () => ({ finance: true }), endMemberSession: () => Promise.resolve(true) },
    "@/lib/supabase-admin": { getSupabaseAdmin: () => ({ rpc: (name, args) => {
      attempts.push([name, args]); return { data: allowed };
    } }) },
    "@/lib/supabase": { getSupabase: () => ({ auth: {
      signInWithOtp: args => sent.push(args),
      verifyOtp: args => {
        verified.push(args);
        if (args.token !== "012345") return { data: {}, error: true };
        return { data: { user: { id: "user", email, email_confirmed_at: "confirmed" },
          session: { expires_at: 1, access_token: "fixture" } } };
      },
    } }) },
    "next/navigation": { redirect: path => { throw new Error(path); } },
  });
  const submit = (fields, path) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    return assert.rejects(actions.memberSignIn(form), { message: path });
  };
  const other = "other@example.invalid";
  await submit({ operation: "send", email: other }, "/member?step=code");
  const stale = await helper.readMemberOtpFlow();
  assert.equal(stale.email, other);
  await submit({ operation: "send", email }, "/member?step=code");
  assert.deepEqual(await helper.readMemberOtpFlow(), stale);
  assert.equal(attempts.length, 1);
  await submit({ operation: "verify", flow: stale.id, intent: "change" }, "/member");
  await submit({ operation: "send", email }, "/member?step=code");
  assert.equal(sent.length, 0);
  const flow = (await helper.readMemberOtpFlow()).id;
  const current = jar.value;
  for (const intent of ["verify", "resend", "change"]) {
    for (const supplied of [{}, { flow: stale.id }]) {
      await submit({ operation: "verify", intent, ...supplied }, "/member?step=expired");
    }
  }
  assert.equal(attempts.length, 2);
  assert.equal(jar.value, current);
  const fields = { operation: "verify", email: other, flow };
  now += 599_999;
  await submit({ ...fields, intent: "resend" }, "/member?step=code");
  assert.equal(sent.length, 0);
  assert.equal(jar.writes.at(-1).expires.getTime(), now + 600_000);
  const renewed = await helper.readMemberOtpFlow();
  assert.notEqual(renewed.id, fields.flow, "even a throttled resend rotates the flow");
  await submit({ ...fields, intent: "resend" }, "/member?step=expired");
  fields.flow = renewed.id;
  now += 599_999;
  allowed = true;
  await submit({ ...fields, intent: "resend" }, "/member?step=code");
  assert.deepEqual(sent, [{ email, options: { shouldCreateUser: false } }]);
  assert.deepEqual(attempts.at(-1), ["club_access_attempt", { p_email: email, p_operation: "send" }]);
  assert.equal(jar.writes.at(-1).expires.getTime(), now + 600_000);
  const delivered = await helper.readMemberOtpFlow();
  assert.notEqual(delivered.id, renewed.id);
  fields.flow = delivered.id;
  const unchanged = jar.value;
  now += 500;
  await submit({ ...fields, code: "0123456" }, "/member?step=retry");
  assert.deepEqual(verified, []);
  await submit({ ...fields, code: "999999" }, "/member?step=retry");
  assert.equal(jar.value, unchanged, "wrong code must not extend expiry");
  await submit({ ...fields, code: "012345" }, "/club-finance");
  assert.deepEqual(attempts.at(-1), ["club_access_attempt", { p_email: email, p_operation: "verify" }]);
  assert.deepEqual(verified.map(v => [v.email, v.type, v.token]), [
    [email, "email", "999999"], [email, "email", "012345"],
  ]);
  assert.equal(await helper.readMemberOtpFlow(), null);
  const next = await helper.startMemberOtpFlow(email);
  await submit({ ...fields, flow: next.id, intent: "change" }, "/member");
  assert.equal(await helper.readMemberOtpFlow(), null);
  await helper.startMemberOtpFlow(email);
  await assert.rejects(actions.memberLogout(), { message: "/member" });
  assert.equal(await helper.readMemberOtpFlow(), null);
});
