import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import test from "node:test";
import * as jsx from "react/jsx-runtime";
import * as dates from "../../src/lib/bangkok-date-time.ts";
import * as members from "../../src/lib/club-members.ts";
import { loadRatingModule as load } from "../lib/football-rating-test-support.mjs";

const path = "src/app/admin/members/access/";
const server = load(path+"sign-in-server.ts", {"server-only":{}});
const { signInReport, signInSummary } = load(path+"sign-in.ts", {
  "@/lib/bangkok-date-time":dates, "@/lib/club-members":members,
});
const latest = "2025-12-31T19:23:22.012345Z";
const asOf = "2026-01-02T11:04:00Z";
function entry(n) {
  const member = {id:"m"+n, nickname:"Demo "+n, is_active:true, membership_type:n%2 ? "ordinary" : "extraordinary"};
  const row = {id:"grant-"+n, revision:"rev-"+n, member_id:member.id, email:n+"@example.invalid",
    status:"eligible", login_enabled:true, finance_read:false};
  const meta = {id:row.id, revision:row.revision, user_id:"provider-"+n, history_complete:true};
  const user = {id:meta.user_id, email:" "+row.email.toUpperCase()+" ", role:"authenticated",
    email_confirmed_at:"2025-01-01T00:00:00Z", app_metadata:{ksw_enrollment_id:row.id},
    last_sign_in_at:null, user_metadata:{private:"hidden"}};
  return { row, member, meta, user, evidence: {grant_id:row.id,revision:row.revision,confirmed:false} };
}

async function project(entries, read = id => ({data:{user:entries.find(e => e.user?.id===id)?.user}})) {
  return server.registryRows({auth:{admin:{getUserById:read}}}, entries.map(e=>e.row),
    entries.map(e=>e.member), entries.flatMap(e => e.meta ? [e.meta] : []), [...new Set(entries)].map(e=>e.evidence));
}

test("only the current account, including legacy bindings; no Auth data forwarded", async()=>{
  const a=entry(1), b=entry(2), c=entry(3);
  a.user.last_sign_in_at=latest;
  b.user.last_sign_in_at=latest; // Auth success alone is not a visit.
  a.evidence.confirmed=true;
  for (const item of [a,b]) {
    item.meta.history_complete=false;
    delete item.user.app_metadata.ksw_enrollment_id;
  }
  delete c.user.last_sign_in_at;
  const rows=await project([a,b,c]);
  assert.deepEqual(rows.map(r=>r.signIn),[{kind:"confirmed"},
    {kind:"waiting"},{kind:"waiting"}]);
  assert.deepEqual(rows.map(r=>r.cancelCandidate),[false,false,true]);
  assert.doesNotMatch(JSON.stringify(rows),/provider-|history_complete|hidden|metadata|user_id|email_confirmed|2025-12-31/);
});

test("uncertain proof, stale metadata and provider failures never imply no sign-in", async()=>{
  for (const patch of [{id:"wrong"},{email:"wrong@example.invalid"},{email:123},{email_confirmed_at:null},{deleted_at:latest},
    {new_email:"other@example.invalid"},{banned_until:"2099-01-01T00:00:00Z"},{is_anonymous:true},{is_sso_user:true},
    {app_metadata:{ksw_enrollment_id:"old"}},{email_confirmed_at:"2025-02-30T12:00:00Z"},{email_change_sent_at:latest}]) {
    const [r]=await project([entry(1)],()=>({data:{user:{...entry(1).user,...patch}}}));
    assert.equal(r.signIn.kind,"unknown",JSON.stringify(patch));
  }
  for (const read of [()=>({data:{user:null}}),()=>({data:{user:entry(1).user},error:{}}),()=>{throw Error("private");}]) {
    const [r]=await project([entry(1)],read);
    assert.equal(r.signIn.kind,"unknown");
    assert.equal(r.cancelCandidate,false);
  }
  for (const meta of [null,{revision:"stale"},{user_id:null},{id:"another"},{history_complete:undefined}]) {
    const a=entry(1); a.meta=meta && {...a.meta,...meta};
    let reads=0;
    const [r]=await project([a],()=>{reads++;});
    assert.equal(reads,0);
    assert.equal(r.signIn.kind,"unknown");
    assert.equal(r.cancelCandidate,false);
  }
});

test("missing, stale, duplicated or unreadable evidence is unknown without changing cancellation", async()=>{
  const {row,member,meta,user,evidence}=entry(7);
  for(const data of [[],null,[null],[{...evidence,revision:"stale"}],[{...evidence,confirmed:"false"}],
    [evidence,{...evidence,confirmed:true}],"invalid","throw","error",[evidence]]){
    let calls=0;
    const db={rpc(name){
      assert.equal(name,"club_first_access_report");calls++;
      return {abortSignal(signal){assert.ok(signal instanceof AbortSignal);return this;},returns:()=>{
        if(data==="throw")throw Error("private");
        return data==="error"?{error:{},data:[evidence]}:{data};
      }};
    },auth:{admin:{getUserById:()=>({data:{user}})}}};
    const [r]=await server.registryRows(db,[row],[member],[meta],await server.readReceipts(db));
    assert.equal(calls,1);
    assert.equal(r.signIn.kind,data?.length===1 && data[0]===evidence ? "waiting":"unknown");
    assert.equal(r.cancelCandidate,true);
  }
});

test("rights and enrollment controls stay independent from the member report",async()=>{
  const items=Array.from({length:9},(_,n)=>entry(n));
  items[0].row.member_id=null; // viewer
  items[1].row.login_enabled=false;
  items[2].member.is_active=false;
  items[2].row.status="inactive";
  items[3].row.status="identity_unavailable";
  for(const i of [4,5,6]){
    items[i].row.status="unbound";items[i].row.login_enabled=false;items[i].meta.user_id=null;
  }
  items[5].meta.history_complete=false;
  items[6].row.finance_read=true;
  items[7].user.last_sign_in_at=latest;
  items[8].user.app_metadata={};
  const rows=await project(items);
  assert.deepEqual(rows.map(r=>r.cancelCandidate),[true,true,false,false,true,false,false,false,false]);
  assert.equal(rows.slice(0,7).every(r=>r.signIn.kind==="excluded"),true);
  assert.equal(signInReport(rows).total,2);
  const a=entry(10);
  a.member.is_active=false;
  a.meta.history_complete=false;
  const [inactive]=await project([a]);
  assert.equal(inactive.signIn.kind,"excluded");
});

test("bounded, once per identity including cancellation; normalized counts and grouped private copy",async()=>{
  const entries=Array.from({length:48},(_,n)=>entry(n));
  entries[0].user.last_sign_in_at=latest;
  entries[0].evidence.confirmed=true;
  entries[1].row.finance_read=true;
  entries[3].member.nickname="private@example.invalid";
  entries[4].member.nickname="ทนายทนายDemo 4";
  let active=0, high=0;
  const calls=[];
  const rows=await project([...entries,entries[0]],async id=>{
    calls.push(id);
    high=Math.max(high,++active);await wait(1);active--;
    if(id===entries[2].meta.user_id)throw Error("unavailable");
    return {data:{user:entries.find(e=>e.user.id===id).user}};
  });
  assert.equal(calls.length,48);
  assert.ok(high>1 && high<=4);
  const report=signInReport(rows);
  assert.equal(report.total,48);
  assert.deepEqual(Object.values(report.groups).map(g=>g.length),[1,46,1]);
  assert.equal(new Set(Object.values(report.groups).flat().map(g=>g.member_id)).size,48);
  for(const en of [true,false]){
    const text=signInSummary(report,entries.map(e=>e.member),asOf,en);
    assert.ok(text.includes(en?"02/01/2026 18:04":"02/01/2569 18:04"));
    assert.ok(text.includes(en?"No confirmed access yet (46)":"ยังไม่พบการเข้าใช้งาน (46)"));
    assert.ok(text.includes(en?"Unable to verify (1)":"ตรวจสอบไม่ได้ (1)"));
    assert.match(text,/ทนายDemo 1\n/);
    assert.doesNotMatch(text,/ทนายทนาย|ทนายDemo 4\n|@|grant-|rev-|provider-|login_enabled|finance|การเงิน|02:23|private|hidden/);
    assert.equal(text.match(/^\d+\. /gm).length,48);
  }
});

test("Admin guard and feature gate precede any private lookups",async()=>{
  let allowed=false,enabled=true,opens=0;
  const {default:page}=load(path+"page.tsx",{
    "react/jsx-runtime":jsx,"@/components/admin-page-heading":{AdminPageHeading:"header"},
    "@/i18n/admin-server":{getCopy:async()=>s=>s},
    "@/lib/admin-server-auth":{requireAdminSession:async()=>{if(!allowed)throw Error("denied");}},
    "@/lib/member-access":{memberAccessEnabled:()=>enabled},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>{opens++;}},
    "@/lib/email-intake-server":{intakeEnabled:()=>false,intakeStatus:async()=>null},
    "./access-editor":{AccessEditor:"section"},"./sign-in-server":server,
  });
  await assert.rejects(page(),/denied/);
  allowed=true;enabled=false;await page();
  assert.equal(opens,0);
  enabled=true;await page();
  assert.equal(opens,1);
});

test("the private register accepts only the Admin session, never membership alone",async()=>{
  const {proxy}=load("src/proxy.ts",{
    "next/server":{NextResponse:{next:()=>new Response(),redirect:url=>new Response(null,{status:307,headers:{location:url.href}})}},
    "@/lib/admin-auth":{ADMIN_SESSION_COOKIE:"admin",isValidAdminSessionValue:async value=>value==="verified-admin"},
    "@/lib/member-access":{memberCookie:"member",memberAccess:assert.fail},
    "@/lib/email-intake":{},"@/lib/member-hub":{},"@/lib/activity-server":{},"@/lib/member-target":{},
  });
  const url="http://127.0.0.1/admin/members/access";
  for (const cookies of [{},{member:"member-only"},{admin:"verified-admin"}]){
    const response=await proxy({url,nextUrl:new URL(url),method:"GET",cookies:{get:name=>({value:cookies[name]})}});
    assert.equal(response.status,cookies.admin?200:307);
    if(!cookies.admin)assert.equal(new URL(response.headers.get("location")).pathname,"/admin/login");
    assert.equal(response.headers.get("cache-control"),"private, no-store");
    assert.match(response.headers.get("x-robots-tag"),/noindex/);
  }
});
