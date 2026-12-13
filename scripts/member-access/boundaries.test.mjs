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
  const nav=(admin,member,finance,enabled=true,tactical=false)=>memberNavigation({admin,member,finance,enabled,tactical});
  const club=["Club Finance","/club-finance"], admin=["Admin","/admin"], studio=["Tactics Board","/lineup-builder"];
  for(const [flags,header,footerLabel] of [
    [[false,false,false,false],[],null], [[true,false,true,false],[studio,club,admin],null],
    [[false,false,false],[],"Member Access"], [[false,false,true],[],"Member Access"],
    [[false,true,false],[],"My Account"], [[false,true,true],[club],"My Account"],
    [[false,true,false,true,true],[studio],"My Account"], [[false,true,true,true,true],[studio,club],"My Account"],
    [[true,false,true],[studio,club,admin],"Member Access"], [[true,true,true],[studio,club,admin],"My Account"],
  ]) assert.deepEqual(nav(...flags),{header,footerLabel});
});

test("registry mutation requires independent Admin authorization before database access",async()=>{
  const actions=load("src/app/admin/members/access/actions.ts",{
    "@/lib/admin-server-auth":{requireAdminSession:async()=>{throw Error("Admin required");}},
    "@/lib/member-access":{memberAccessEnabled:assert.fail},
    "@/lib/supabase-admin":{getSupabaseAdmin:assert.fail},
    "next/cache":{revalidatePath:assert.fail},"next/navigation":{redirect:assert.fail},
  });
  assert.deepEqual(Object.keys(actions).sort(),["cancelAccess","recoverCanceledAccess","saveAccess"]);
  for(const action of Object.values(actions))
    await assert.rejects(action(new FormData()),/Admin required/);
});

test("statement gate independently denies before obtaining the privileged cashbook client",async()=>{
  const {readPreview}=load("src/app/club-finance/statement.ts",{
    "server-only":{}, "@/lib/admin-server-auth":{getAdminSession:async()=>false},
    "@/lib/member-access":{currentMemberAccess:async()=>({finance:false})},
    "@/lib/supabase-admin":{getSupabaseAdmin:assert.fail},"@/lib/club-cashbook":{},"@/lib/finance-register":{memberCategory:assert.fail},
    "next/navigation":{redirect:path=>{assert.equal(path,"/member");throw Error("Denied");}},
  });
  await assert.rejects(readPreview("all"),/Denied/);
});

test("feature flag denies both registry actions before opening the service client",async()=>{
  let opened=0;
  const actions=load("src/app/admin/members/access/actions.ts",{
    "@/lib/admin-server-auth":{requireAdminSession:async()=>{}},
    "@/lib/member-access":{memberAccessEnabled:()=>false},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>{opened++;}},
    "next/cache":{revalidatePath:assert.fail},
  });
  for(const action of Object.values(actions)) assert.equal((await action(new FormData())).ok,false);
  assert.equal(opened,0);
});
