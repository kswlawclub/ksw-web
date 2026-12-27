import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import test from "node:test";
import { loadRatingModule as load } from "../lib/football-rating-test-support.mjs";
import * as members from "../../src/lib/club-members.ts";
import { memberNavigation } from "../../src/lib/member-navigation.ts";
import { parseMemberTarget, memberTargetPath } from "../../src/lib/member-target.ts";

test("strict typed destinations: Hub only; future campaigns require positive server authorization", () => {
  const id = crypto.randomUUID();
  assert.equal(memberTargetPath({kind:"hub"}),"/member/hub");
  for (const [kind,section] of [["activity","activities"],["poll","polls"]]) {
    const item = {kind,id};
    assert.equal(memberTargetPath(item),null);
    assert.equal(memberTargetPath(item,()=>false),null);
    assert.equal(memberTargetPath(item,t=>t.kind===kind && t.id===id),"/member/"+section+"/"+id);
  }
  for (const input of [null, [], ["hub"], "/member/hub", "//example.invalid", {kind:"hub",id},
    {kind:"hub",next:"https://example.invalid"}, {kind:["hub","poll"]}, {kind:"admin",id},
    ...["",id.toUpperCase(),id+"/..",id+"#a",id+"?x",id+"%2F",id+"%252f",id+"\n",
      "https://example.invalid","../admin","javascript:x",[id,id],null].map(id=>({kind:"poll",id}))]) {
    assert.equal(parseMemberTarget(input),null);
    assert.equal(memberTargetPath(input,()=>true),null);
  }
});

test("navigation grants no implicit Hub to Admin/Finance/Tactical; preserves account and other tools", () => {
  const flags = {admin:true,finance:true,member:true,tactical:true,enabled:true};
  const links = changes => memberNavigation({...flags,...changes}).header.map(([,href])=>href);
  const tools = ["/lineup-builder","/club-finance","/admin"];
  assert.deepEqual(links({}),tools);
  assert.deepEqual(links({member:false,hub:true}),tools);
  assert.deepEqual(links({enabled:false,hub:true}),tools);
  assert.deepEqual(links({hub:true}),["/member/hub",...tools]);
  assert.deepEqual(links({admin:false,tactical:false}),["/club-finance"]);
  assert.equal(memberNavigation({...flags,hub:true}).footerLabel,"My Account");
});

test("subject uses only a live digest, not a cookie, grant flag or client ID; no profile before authorization",async t=>{
  const env=process.env;
  process.env={...env,KSW_MEMBER_ACCESS_ENABLED:"true",KSW_MEMBER_HUB_ENABLED:"false"};
  t.after(()=>{process.env=env;});
  const value=crypto.randomBytes(32).toString("hex"), id=crypto.randomUUID();
  const args=[],profile=[];
  let result;
  const db={
    async rpc(...parameters){args.push(parameters); if(result instanceof Error) throw result; return result;},
    from(name){profile.push(name);return this;}, select(key){profile.push(key);return this;},
    eq(key,value){profile.push([key,value]);return this;},
    maybeSingle(){return {data:{nickname:"Fixture",membership_type:"extraordinary"}};},
  };
  const imports={"server-only":{}, "node:crypto":crypto,"@/lib/supabase-admin":{getSupabaseAdmin:()=>db},
    "next/headers":{cookies:async()=>({get:()=>({value})})}};
  const access=load("src/lib/member-access.ts",imports);
  const hub=load("src/lib/member-hub.ts",{...imports,"@/lib/member-access":access,"@/lib/club-members":members});
  assert.equal(await hub.currentHubName(),null);
  process.env.KSW_MEMBER_HUB_ENABLED="true";
  process.env.KSW_MEMBER_ACCESS_ENABLED="false";
  assert.equal(await hub.currentHubName(),null);
  process.env.KSW_MEMBER_ACCESS_ENABLED="true";
  for(const bad of [undefined,"",id,"0".repeat(65)]) assert.equal(await hub.hubSubject(bad),null);
  assert.equal(args.length,0);
  for(result of [null,{data:true},{data:[id]},{data:[id,id]},{data:{id}},{data:id,error:true},new Error("offline")])
    assert.equal(await hub.currentHubName(),null);
  assert.deepEqual(profile,[]);
  result={data:id};
  assert.equal(await hub.currentHubName(),"Fixture");
  assert.deepEqual(profile,["club_members","nickname,membership_type",["id",id],["is_active",true]]);
  for(const call of args) assert.deepEqual(call,["club_hub_subject",{p_digest:crypto.createHash("sha256").update(value).digest("hex")}]);
});
