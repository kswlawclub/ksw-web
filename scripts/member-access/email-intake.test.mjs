import assert from "node:assert/strict";
import test from "node:test";
import * as members from "../../src/lib/club-members.ts";
import { fixtureId, loadRatingModule as load } from "../lib/football-rating-test-support.mjs";

const contract = load("src/lib/email-intake.ts", { "./club-members": members });
const { normalizeAddress, parseIntake } = contract;
const fields = {member:fixtureId(), revision:fixtureId(2), email:"  Example+tag@Example.Invalid  "};
const body = new URLSearchParams(fields).toString();
test("exact request shape, email normalization, length and syntax", () => {
  assert.deepEqual(parseIntake(body), {p_member:fields.member,p_revision:fields.revision,p_email:"example+tag@example.invalid"});
  for (const invalid of ["", "no domain", "abc@x", ".a@x.co","x@-bad.co","a..b@x.co",
    "a@b.c\n", "a@b..c", "k@b.co\0", "a".repeat(65)+"@x.co","a@"+"x".repeat(64)+".co",
    "a@"+("x.".repeat(135))+"com"]) assert.equal(normalizeAddress(invalid),null);
  for (const invalid of [body+"&role=finance",body+"&email=a",body.replace(fields.member,"viewer"),
    body.replace(fields.revision,"bad"),body.replace("member=","name=")]) assert.equal(parseIntake(invalid),null);
});

test("server gate before service client; accept canonical origin only outside loopback fixture",async()=>{
  const old = process.env.KSW_EMAIL_INTAKE_ENABLED;
  try {
    delete process.env.KSW_EMAIL_INTAKE_ENABLED;
    const service = {getSupabaseAdmin:assert.fail};
    const gate=load("src/lib/email-intake-server.ts",{"server-only":{},"@/lib/email-intake":contract,"@/lib/supabase-admin":service});
    assert.equal(gate.intakeHost("kswlawyersclub.com"),"https://kswlawyersclub.com");
    for(const host of [null,"kswlawyersclub.com.example.invalid","ksw-web-rho.vercel.app"]) assert.equal(gate.intakeHost(host),null);
    assert.equal(await gate.intakeStatus(),null);
    const {POST}=load("src/app/api/member/email-registration/route.ts",{
      "@/lib/email-intake":contract,"@/lib/email-intake-server":gate,"@/lib/supabase-admin":service,
    });
    const make=body=>new Request("https://kswlawyersclub.com"+contract.intakeApi,{method:"POST",headers:{
      host:"kswlawyersclub.com",origin:"https://kswlawyersclub.com","x-ksw-intake":"1",
      "content-type":"application/x-www-form-urlencoded"},body});
    assert.equal((await POST(make(body))).status,410);
    process.env.KSW_EMAIL_INTAKE_ENABLED="true";
    assert.equal((await POST(make("x".repeat(1025)))).status,413);
    assert.equal((await POST(make(body+"&member=x"))).status,400);
  } finally {
    if(old===undefined) delete process.env.KSW_EMAIL_INTAKE_ENABLED;
    else process.env.KSW_EMAIL_INTAKE_ENABLED=old;
  }
});

function actions({admin=true,enabled=true,save=assert.fail,review=assert.fail}={}) {
  return load("src/app/admin/members/access/intake-actions.ts",{
    "@/lib/admin-server-auth":{requireAdminSession:async()=>{if(!admin)throw Error("denied");}},
    "@/lib/email-intake":contract,"@/lib/club-members":members,
    "@/lib/email-intake-server":{intakeEnabled:()=>enabled},"@/lib/member-access":{memberAccessEnabled:()=>true},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>{assert.ok(admin && enabled);return {rpc(name,args){
      assert.equal(name,"club_intake_review");
      return {maybeSingle:()=>review(args)};
    }};}},
    "next/cache":{revalidatePath(){}}, "./actions":{saveAccess:save},
  });
}
const enrollment={requestId:fixtureId(1),requestRevision:fixtureId(2),target:fields.member,
  email:"synthetic@example.invalid",level:"member",verified:"on"};
const data=(extra={})=>{const f=new FormData();for(const [k,v] of Object.entries({...enrollment,...extra})) f.set(k,v);return f;};

test("every intake action requires Admin, enabled switch and a current revision",async()=>{
  const guest=actions({admin:false});
  await assert.rejects(guest.enrollFromIntake(data()),/denied/);
  await assert.rejects(guest.manageIntake("open",fixtureId()),/denied/);
  assert.equal((await actions({enabled:false}).enrollFromIntake(data())).ok,false);
  const guarded=actions({review:()=>({data:null})});
  assert.equal((await guarded.manageIntake("take",fixtureId(),fixtureId())).ok,false);
  for(const f of [data(),data({verified:""}),data({level:"finance"}),data({id:fixtureId()}),data({target:"viewer"})])
    assert.equal((await guarded.enrollFromIntake(f)).ok,false);
});

test("no Finance, recovery, retarget or partial-success propagation from the reviewed form",async()=>{
  for(const mode of ["mismatch","partial","receipt-lost","confirmed"]) {
    const calls=[];
    const flow=actions({review(args){
      calls.push(args.p_action);
      if(mode==="receipt-lost" && args.p_action==="complete") return {error:true};
      return {data:{member_id:fields.member,email:mode==="mismatch"?"other@example.invalid":enrollment.email,revision:fixtureId(3)}};
    },save:async f=>{
      calls.push("save");
      assert.deepEqual(Object.fromEntries(f),{target:fields.member,email:enrollment.email,verified:"on",level:"member"});
      return {ok:mode!=="partial",resume:{email:"private@example.invalid"}};
    }});
    const result=await flow.enrollFromIntake(data());
    assert.equal(result.ok,mode==="confirmed");
    assert.equal("resume" in result,false);
    assert.deepEqual(calls,mode==="mismatch"?["take"]:mode==="partial"?["take","save"]:["take","save","complete"]);
  }
});
