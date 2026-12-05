import assert from "node:assert/strict";
import test from "node:test";
import * as crypto from "node:crypto";
import {memberNavigation} from "../../src/lib/member-navigation.ts";
import {loadRatingModule as load} from "../lib/football-rating-test-support.mjs";

test("only a fresh verified provider response and a live database deadline can issue a cookie",async()=>{
  const user=crypto.randomUUID(),sid=crypto.randomUUID(),email="test@example.invalid";
  const now=Math.floor(Date.now()/1000), token=(exp,sub=user)=>"x."+Buffer.from(JSON.stringify({sub,session_id:sid,exp})).toString("base64url")+".x";
  let writes=0,issued=0,result;
  const {issueMemberSession}=load("src/lib/member-access.ts",{"server-only":{},"node:crypto":crypto,
    "next/headers":{cookies:async()=>({set:()=>issued++})},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>({rpc:(name,args)=>{
      assert.equal(name,"club_access_start_persistent");
      assert.deepEqual(Object.keys(args).sort(),["p_digest","p_email","p_session","p_user"]);
      assert.equal(args.p_session,sid);writes++;return result;
    }})}});
  for(const [jwt,expiry] of [[token(now-1),now+60],[token(now+60),now-1],[token(now+60,"other"),now+60]])
    assert.equal(await issueMemberSession(user,email,jwt,expiry),false);
  assert.equal(writes,0);
  for(result of [null,{error:true},{data:null},{data:"invalid"},{data:new Date((now-1)*1000).toISOString()}])
    assert.equal(await issueMemberSession(user,email,token(now+60),now+60),false);
  assert.equal(issued,0);
});

test("desktop/mobile menu model separates sign-in, member, Finance and Admin",()=>{
  const links=(admin,member,finance,enabled=true)=>memberNavigation({admin,member,finance,enabled}).map(([,url])=>url);
  assert.deepEqual(links(false,false,false,false),[]);
  assert.deepEqual(links(false,false,false),["/member"]);
  assert.deepEqual(links(false,true,false),["/member"]);
  assert.deepEqual(links(false,true,true),["/club-finance","/member"]);
  assert.deepEqual(links(true,false,true),["/club-finance","/admin"]);
  assert.deepEqual(links(true,true,true),["/club-finance","/admin","/member"]);
});

test("registry mutation requires independent Admin authorization before database access",async()=>{
  const actions=load("src/app/admin/members/access/actions.ts",{
    "@/lib/admin-server-auth":{requireAdminSession:async()=>{throw Error("Admin required");}},
    "@/lib/member-access":{memberAccessEnabled:assert.fail},
    "@/lib/supabase-admin":{getSupabaseAdmin:assert.fail},
    "next/cache":{revalidatePath:assert.fail},"next/navigation":{redirect:assert.fail},
  });
  for(const action of [actions.provisionAccess,actions.recoverAccess,actions.changeAccess,actions.retireAccess])
    await assert.rejects(action(new FormData()),/Admin required/);
});

test("statement gate independently denies before obtaining the privileged cashbook client",async()=>{
  const {readPreview}=load("src/app/club-finance/statement.ts",{
    "server-only":{}, "@/lib/admin-server-auth":{getAdminSession:async()=>false},
    "@/lib/member-access":{currentMemberAccess:async()=>({finance:false})},
    "@/lib/supabase-admin":{getSupabaseAdmin:assert.fail},"@/lib/club-cashbook":{},
    "next/navigation":{redirect:path=>{assert.equal(path,"/member");throw Error("Denied");}},
  });
  await assert.rejects(readPreview("all"),/Denied/);
});

test("Admin correction requires separate confirmation, matching operation and an out-of-band verified new email",async()=>{
  const id=crypto.randomUUID(), revision=crypto.randomUUID(), calls=[];
  let answer={data:"conflict",error:null};
  const shared={"@/lib/admin-server-auth":{requireAdminSession:async()=>{}},
    "@/lib/member-access":{memberAccessEnabled:()=>true},"next/cache":{revalidatePath:()=>{}},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>({rpc:async(name,args)=>{calls.push([name,args]);return answer;}})}};
  const actions=load("src/app/admin/members/access/actions.ts",shared);
  const form=(extra={})=>{const f=new FormData();for(const [k,v] of Object.entries({
    id,revision,operation:"correct",old_email:"old@example.invalid",new_email:" New@example.invalid ",verified:"on",confirmed:"on",...extra})) f.set(k,v);
    return f;};
  for(const bad of [{verified:""},{confirmed:""},{old_email:"not-an-email"},{new_email:"old@example.invalid"},{operation:"delete"},{revision:""}])
    assert.equal((await actions.retireAccess(form(bad))).ok,false);
  assert.equal(calls.length,0);
  const failed=await actions.retireAccess(form());
  assert.equal(failed.ok,false);
  assert.deepEqual(calls[0],["club_access_retire_unused",{p_id:id,p_revision:revision,p_old_email:"old@example.invalid",p_new_email:"new@example.invalid",p_legacy_reviewed:false}]);
  answer={data:"legacy_review",error:null};assert.equal((await actions.retireAccess(form())).legacyReview,true);
  assert.equal((await actions.retireAccess(form({operation:"replace_legacy"}))).ok,false);
  answer={data:"busy",error:null};assert.match((await actions.retireAccess(form())).message,/กำลังถูกแก้ไข/);
  for(const invalid of [null,"used","uncertain","canceled","stale","unexpected"]){
    answer={data:invalid,error:null};
    assert.equal((await actions.retireAccess(form())).ok,false);
  }
  answer={data:"corrected",error:null};assert.equal((await actions.retireAccess(form())).ok,true);
  answer={data:"canceled",error:null};assert.equal((await actions.retireAccess(form({operation:"cancel",verified:""}))).ok,true);
  assert.equal(calls.at(-1)[1].p_new_email,null);
  answer={data:"corrected",error:{message:"PRIVATE_DB_ERROR"}};
  const dbError=await actions.retireAccess(form());assert.equal(dbError.ok,false);assert.doesNotMatch(dbError.message,/PRIVATE_DB_ERROR/);
});
