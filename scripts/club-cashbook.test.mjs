import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import * as cash from "../src/lib/club-cashbook.ts";
import * as members from "../src/lib/club-members.ts";
import {loadRatingModule as loadModule} from "./lib/football-rating-test-support.mjs";

test("exact THB, dates and Bangkok midnight",()=>{
  assert.equal(cash.satang("12.09"),1209);
  for(const bad of ["1.001","","1e2","-2","+1","1."]) assert.throws(()=>cash.satang(bad));
  assert.equal(cash.validDate("2026-02-30"),false);
  assert.equal(cash.bangkokDate(new Date("2026-12-31T17:00:00Z")),"2027-01-01");
  assert.equal(cash.money(-1),"-0.01");
});

test("month/year/all time reflect revisions, cancellations, backdating and stable same-day ordering",()=>{
  const row=(entry_id,kind,business_date,amount_satang,revision=1,operation="post")=>({entry_id,kind,business_date,amount_satang,revision,operation});
  const rows=[row("seed","opening","2026-01-01",1000),row("b","expense","2026-02-01",90),row("a","income","2026-02-01",101),
    row("c","income","2026-03-01",700),row("c","income","2026-01-31",900,2,"correct"),
    row("d","expense","2026-01-01",500),row("d","expense","2026-01-01",500,2,"cancel"),
    row("e","expense","2027-01-01",200)];
  const s=cash.cashStatement(rows.toReversed(),"2026-02");
  assert.deepEqual([s.opening,s.income,s.expense,s.closing],[1900n,101n,90n,1911n]);
  assert.deepEqual(s.rows.map(r=>[r.entry.entry_id,r.balance]),[["a",2001n],["b",1911n]]);
  assert.equal(cash.cashStatement(rows,"2026").closing,1911n);
  assert.equal(cash.cashStatement(rows,"").closing,1711n);
});

test("opening is effective once, including zero, before same-day movements and never in earlier periods",()=>{
  const seed={entry_id:"z",revision:1,operation:"post",kind:"opening",business_date:"2027-03-15",amount_satang:900};
  const income={...seed,entry_id:"a",kind:"income",amount_satang:100};
  for (const amount of [0,900]) {
    const rows=[income,{...seed,amount_satang:amount}];
    for(const period of ["2026","2027-02"]) {
      const s=cash.cashStatement(rows,period);
      assert.deepEqual([s.initialized,s.opening,s.income,s.expense,s.closing,s.rows],[false,0n,0n,0n,0n,[]]);
    }
    for(const period of ["2027-03","2027",""]) {
      const s=cash.cashStatement(rows,period);
      assert.deepEqual([s.initialized,s.opening,s.income,s.rows[0].balance],[true,BigInt(amount),100n,BigInt(amount)+100n]);
    }
    assert.equal(cash.cashStatement(rows,"2027-04").opening,BigInt(amount)+100n);
  }
  const correction={...seed,operation:"correct",revision:2,business_date:"2027-02-01",amount_satang:200};
  assert.equal(cash.cashStatement([correction,income,seed],"2027-02").closing,200n);
});

function harness(authorized=true,dbCode) {
  const writes=[];
  const db={from:()=>({
    insert:async row=>{
      if(dbCode)return {error:{code:dbCode}};
      if(writes.some(r=>r.request_id===row.request_id || (r.entry_id===row.entry_id && r.revision===row.revision)))
        return {error:{code:"23505"}};
      writes.push({...row});return {error:null};
    },
    select:columns=>{
      const filters={};
      const query={
        eq:(key,value)=>{filters[key]=value;return query;},
        maybeSingle:async()=>{
          const row=writes.find(r=>Object.entries(filters).every(([key,value])=>r[key]===value));
          return {data:row?Object.fromEntries(columns.split(",").map(k=>[k,row[k]??null])):null,error:null};
        },
      };
      return query;
    },
  })};
  const auth={requireAdminSession:async()=>{if(!authorized)throw Error("denied");},getAdminSession:async()=>authorized};
  const imports={"@/lib/admin-server-auth":auth,"@/lib/supabase-admin":{getSupabaseAdmin:()=>{assert.ok(authorized);return db;}},
    "@/lib/club-members":members,"@/lib/club-cashbook":cash,"next/cache":{revalidatePath(){}},sharp};
  return {writes,save:loadModule("src/app/admin/finance/actions.ts",imports).postCashRevision,
    get:loadModule("src/app/admin/finance/evidence/[id]/[revision]/route.ts",imports).GET};
}
function form(){
  const f=new FormData();
  for(const [k,v] of Object.entries({request:crypto.randomUUID(),operation:"post",revision:"1",date:"2026-12-03",kind:"income",category:"Example",description:"Synthetic",note:"",amount:"45.09",confirmed:"yes"}))f.set(k,v);
  return f;
}
test("server checks authorization for direct save and evidence requests before database access",async()=>{
  const h=harness(false);
  await assert.rejects(()=>h.save(form()),/denied/);
  assert.equal((await h.get(new Request("http://localhost/"),{params:Promise.resolve({})})).status,403);
  assert.equal(h.writes.length,0);
});
test("confirmed direct post, validation and private evidence processing",async()=>{
  const h=harness(),f=form();
  f.set("amount","0");assert.equal((await h.save(f)).ok,false);
  f.set("kind","opening");assert.equal((await h.save(f)).ok,true);
  f.set("request",crypto.randomUUID());f.set("kind","expense");f.set("amount","45.09");f.delete("confirmed");assert.equal((await h.save(f)).ok,false);
  f.set("confirmed","yes");f.set("evidence",new File(["bad"],"test.png",{type:"image/png"}));assert.equal((await h.save(f)).ok,false);
  const bytes=await sharp({create:{width:5,height:5,channels:3,background:"white"}}).png().toBuffer();
  f.set("evidence",new File([bytes],"synthetic.png",{type:"image/png"}));assert.equal((await h.save(f)).ok,true);
  assert.equal(h.writes[1].amount_satang,4509);
  assert.equal(h.writes[1].evidence_revision,1);
  assert.equal((await sharp(Buffer.from(h.writes[1].evidence_webp.slice(2),"hex")).metadata()).format,"webp");
});

test("post acknowledgement retry, conflicting payload, correction and cancellation through the action",async()=>{
  const h=harness(),f=form(),id=f.get("request");
  assert.equal((await h.save(f)).ok,true);
  assert.equal((await h.save(f)).ok,true);
  f.set("amount","99.99");assert.equal((await h.save(f)).ok,false);
  assert.equal(h.writes.length,1);
  f.set("operation","correct");f.set("entry",id);f.set("revision","2");f.set("request",crypto.randomUUID());
  assert.equal((await h.save(f)).ok,false);
  f.set("reason","Synthetic correction");assert.equal((await h.save(f)).ok,true);
  assert.equal(h.writes[0].amount_satang,4509);assert.equal(h.writes[1].amount_satang,9999);
  f.set("operation","cancel");f.set("request",crypto.randomUUID());f.set("revision","3");f.set("reason","Synthetic cancellation");
  assert.equal((await h.save(f)).ok,true);
  assert.equal(cash.cashStatement(h.writes,"").closing,0n);
  f.set("operation","correct");f.set("request",crypto.randomUUID());f.set("revision","4");
  assert.equal((await h.save(f)).ok,false);
  assert.equal(h.writes.length,3);
});

test("action explains opening-date rejections without exposing database errors",async()=>{
  for (const [code,text] of [["KC001","ตั้งยอดเริ่มต้นก่อน"],["KC002","วันที่รายการต้องไม่ก่อน"],["KC003","วันที่ยอดตั้งต้นต้องไม่อยู่หลัง"]]) {
    const r=await harness(true,code).save(form());
    assert.equal(r.ok,false);assert.ok(r.message.startsWith(text));
  }
});
