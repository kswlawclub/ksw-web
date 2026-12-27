// Called only inside the disposable member-access Compose stack.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { prepareTacticalFixture } from "./navigation-fixture.mjs";

const hub = "/member/hub";
const login = "?step=hub";
const unavailable = "?step=hub-unavailable";
const flight = { RSC: "1" };
const prefetch = { ...flight, "Next-Router-Prefetch": "1" };
const privateResponse = response => {
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  assert.match(response.headers.get("x-robots-tag"), /noindex/);
};

export async function verifyHub({sql,get,nav,submit,authLogin,base,member,email,viewer,admin,a,b,fixture,until,
  reservation,manageAccess,reads}) {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(fixture,"http://127.0.0.1:49517");
  const digest = createHash("sha256").update(a.split("=")[1]).digest("hex");
  const unchanged = () => sql("select md5(string_agg(pg_get_functiondef(oid)||coalesce(proacl::text,''),',' order by oid))"+
    " from pg_proc where proname like 'club_access_%'; select relname,relacl from pg_class"+
    " where relnamespace='ksw_access'::regnamespace or relname='club_access_grants' order by oid;");
  const destination = r => new URL(r.headers.get("location"),base);
  async function deny(cookie,step=login) {
    const before = reads();
    assert.equal((await nav(cookie)).hub,undefined);
    for(const headers of [{},flight,prefetch]){
      const r=await get(hub,cookie,headers);
      privateResponse(r);
      assert.equal(r.status,307);
      assert.equal(destination(r).href,base+"/member"+step);
      assert.doesNotMatch(await r.text(),/Synthetic member|ทางลัดของฉัน/);
    }
    assert.equal(reads(),before,"denied requests did not open the profile");
  }
  async function allow(cookie,finance) {
    const flags = await nav(cookie);
    assert.equal(flags.hub,true);
    assert.equal(flags.finance,finance);
    assert.equal(flags.tactical,true);
    assert.deepEqual(Object.keys(flags).sort(),["authenticated","finance","hub","member","memberAccessEnabled","tactical"]);
    for(const headers of [{},flight]){
      const before=reads();
      const r=await get(hub,cookie,headers);
      privateResponse(r);
      assert.equal(r.status,200);
      const body=await r.text();
      assert.ok(body.includes("ทนายSynthetic member"));
      assert.equal(reads(),before+1,"one server name projection per authorized render");
      for(const secret of [email,member,digest,a.split("=")[1]]) assert.ok(!body.includes(secret));
      assert.equal(body.includes("/club-finance"),finance);
      assert.ok(body.includes("/lineup-builder"));
    }
    const before=reads();
    const r=await get(hub,cookie,prefetch);
    privateResponse(r);
    assert.equal(r.status,200,"Flight shell");
    assert.doesNotMatch(await r.text(),/Synthetic member|ทางลัดของฉัน/);
    assert.equal((await get(hub,cookie,{purpose:"prefetch"})).status,204);
    assert.equal(reads(),before);
  }

  await deny(a,unavailable);
  assert.equal((await get("/member",a)).status,200);
  const before=unchanged();
  sql(readFileSync("supabase/migrations/20261227000200_member_hub_subject.sql","utf8"));
  assert.equal(unchanged(),before);
  assert.equal(sql(readFileSync("scripts/sql/verify_member_hub_subject.sql","utf8")),"t");
  assert.equal(sql("begin read only; set local role service_role; select club_hub_subject('"+digest+"')='"+member+"'; rollback;"),"t");
  prepareTacticalFixture(sql);
  await deny(a,unavailable);
  process.env.KSW_MEMBER_HUB_ENABLED="true";
  await until(async()=> (await nav(a)).hub,"service-only Hub reader");
  console.log("PASS off before and after additive RPC, ACL, projection, real digest, unchanged access definitions");
  await allow(a,true);
  await allow(a+"; "+admin,true);
  for(const cookie of ["",admin,"ksw-member-session="+"a".repeat(64)]) await deny(cookie);
  for(const cookie of [b,b+"; "+admin]) await deny(cookie,unavailable);
  for(const cookie of ["",admin,a,b]){
    for(const path of [hub+"/unknown","/member/polls/"+member,"/api/member/hub","/member/activities/"+member]){
      const r=await get(path,cookie,flight);
      privateResponse(r);
      assert.equal(r.status,404);
    }
    const post=await fetch(base+hub,{method:"POST",headers:{origin:base,cookie,"Next-Action":"unsupported"},redirect:"manual"});
    privateResponse(post);
    assert.equal(post.status,405);
  }
  for(const suffix of ["&step=hub","&next=https://example.invalid","&id="+member]){
    const r=await get("/member"+login+suffix);
    assert.equal(destination(r).href,base+"/member"+unavailable);
  }
  assert.equal(destination(await get("/lineup-builder")).search,"?step=tactical");
  assert.equal((await get("/lineup-builder",a)).status,200);
  assert.equal((await get("/club-finance",a)).status,200);
  assert.equal((await get("/admin",a)).status,307);
  console.log("PASS HTML, Flight, prefetch, POST, nested/API, guest/admin/viewer/dual, no profile leaks");

  const row="where digest='"+digest+"'";
  const provider="where id=(select session_id from ksw_access.sessions "+row+")";
  const grant="where member_id='"+member+"'";
  const original=sql("select expires_at from ksw_access.sessions "+row);
  for(const [set,restore] of [
    ["update ksw_access.sessions set revision=gen_random_uuid() "+row,
      "update ksw_access.sessions set revision=(select revision from club_access_grants "+grant+") "+row],
    ["update auth.sessions set not_after=now() "+provider,"update auth.sessions set not_after=null "+provider],
    ["update ksw_access.sessions set expires_at=now() "+row,"update ksw_access.sessions set expires_at='"+original+"' "+row],
    ["update club_members set is_active=false","update club_members set is_active=true,updated_at=now()-interval '1 day'"],
    ["update club_members set updated_at=now()","update club_members set updated_at=now()-interval '1 day'"],
    ["revoke execute on function club_hub_subject(text) from service_role","grant execute on function club_hub_subject(text) to service_role"],
  ]){
    sql(set);
    await deny(a,set.startsWith("revoke")?unavailable:login);
    sql(restore);
    await allow(a,true);
  }
  assert.equal(sql("select expires_at from ksw_access.sessions "+row),original);
  sql("update club_access_grants set finance_read=false "+grant+"; update club_access_grants set finance_read=true where email='"+viewer+"'");
  await deny(a); await deny(b);
  await delay(1200);
  const linked=await authLogin(email,"/member"), external=await authLogin(viewer,"/club-finance");
  await allow(linked,false);
  await allow(linked+"; "+admin,true);
  await deny(external,unavailable);
  assert.equal((await get("/club-finance",external)).status,200);
  assert.equal((await get("/club-finance",linked)).status,307);
  assert.equal((await get("/lineup-builder",external)).status,307);
  assert.equal((await get("/lineup-builder",linked)).status,200);
  console.log("PASS revision, revocation, provider/app expiry, roster changes, RPC outage, default redirects, Finance and Tactical rights");

  const { verifyHubBrowser }=await import("./hub-browser.mjs");
  await verifyHubBrowser({base,fixture,sql,manageAccess,until,admin,external});

  const old=reservation(email);
  assert.equal((await manageAccess({...old,email:"changed@example.invalid",level:"member",verified:"on"})).ok,true);
  await deny(linked);
  assert.equal(sql("select count(*) from club_access_grants where retired_member_id='"+member+"'"),"1");
  assert.equal((await submit("/member",{operation:"logout"},external)).status,303);
  assert.equal((await nav(external)).member,false);
  console.log("PASS synthetic used-address retirement, stale session denial and logout");
}
