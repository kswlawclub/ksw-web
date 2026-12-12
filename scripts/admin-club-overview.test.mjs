import assert from "node:assert/strict";
import test from "node:test";
import { loadRatingModule } from "./lib/football-rating-test-support.mjs";
import * as cash from "../src/lib/club-cashbook.ts";
import * as analytics from "../src/lib/analytics/analytics-dashboard-math.ts";

function subject(auth,client) {
  return loadRatingModule("src/lib/admin-club-overview.ts",{
    "server-only":{}, "@/lib/admin-server-auth":{requireAdminSession:auth},
    "@/lib/supabase-admin":{getSupabaseAdmin:client}, "@/lib/club-cashbook":cash,
    "@/lib/analytics/analytics-dashboard-math":analytics,
  }).loadAdminClubOverview;
}

test("the overview loader itself awaits session authorization before acquiring any privileged client",async()=>{
  let reads=0,deny;
  const pending=new Promise((_,reject)=>{deny=reject;});
  const result=subject(()=>pending,()=>{reads++;return null;})();
  await Promise.resolve(); assert.equal(reads,0);
  deny(Error("Unauthorized admin session."));await assert.rejects(result,/Unauthorized/); assert.equal(reads,0);
});

test("missing or invalid server configuration is unavailable, never a measured zero",async()=>{
  for(const client of [()=>null,()=>{throw Error("private config");}]) {
    const {members,cash,sponsors,activity,competitions}=await subject(async()=>true,client)();
    assert.deepEqual(await Promise.all([members,cash,sponsors,activity,competitions]),Array(5).fill(null));
  }
});
