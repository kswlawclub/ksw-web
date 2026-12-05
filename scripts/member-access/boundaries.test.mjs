import assert from "node:assert/strict";
import test from "node:test";
import {memberNavigation} from "../../src/lib/member-navigation.ts";
import {loadRatingModule as load} from "../lib/football-rating-test-support.mjs";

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
  for(const action of [actions.provisionAccess,actions.recoverAccess,actions.changeAccess])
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
