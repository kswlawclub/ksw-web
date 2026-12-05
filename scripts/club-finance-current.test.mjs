import assert from "node:assert/strict";
import test from "node:test";
import * as cash from "../src/lib/club-cashbook.ts";
import {loadRatingModule as load} from "./lib/football-rating-test-support.mjs";

const today="2026-12-05";
const entry=(entry_id,kind,business_date,amount_satang,revision=1,operation="post")=>({
  entry_id,kind,business_date,amount_satang,revision,operation,description:"Fixture",
  category:"PRIVATE_CATEGORY",private_note:"PRIVATE_NOTE",actor:"PRIVATE_ACTOR",
});
function preview(history, date=today) {
  let calls=0,authorized=false;
  const read=load("src/app/club-finance/statement.ts",{
    "server-only":{}, "@/lib/club-cashbook":{...cash,bangkokDate:()=>date},
    "@/lib/admin-server-auth":{requireAdminSession:async()=>{authorized=true}},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>{assert(authorized);return {rpc:async name=>{
      assert.equal(name,"club_cashbook_history");calls++;return {data:history};
    }}}},
  }).readPreview;
  return async period=>{authorized=false;const before=calls;const result=await read(period);assert.equal(calls,before+1);return result};
}

test("current uses effective business dates, not raw revision dates or the reporting period",async()=>{
  const rows=[
    entry("seed","opening","2025-01-01",3000),
    entry("out","income",today,5000),entry("out","income","2027-01-01",5000,2,"correct"),
    entry("in","expense","2027-01-01",300),entry("in","expense",today,4000,2,"correct"),
    entry("cancel","income","2026-01-01",8888),entry("cancel","income","2027-01-02",8888,2,"cancel"),
    entry("backdated","income","2026-11-30",201),entry("future","income","2026-12-06",500),
  ].reverse();
  const read=preview(rows);
  for(const period of ["2024","2025","2026-11","2026-12","2026","2027","all"]){
    const v=await read(period),admin=cash.cashStatement(rows,period==="all"?"":period);
    assert.deepEqual(v.current,{date:today,balance:"-7.99"});
    for(const key of ["opening","income","expense","closing"])assert.equal(v[key],cash.money(admin[key]));
    assert.equal(v.initialized,admin.initialized);
    for(const row of v.rows)assert.deepEqual(Object.keys(row).sort(),["amount","date","description","income"]);
    assert(!JSON.stringify(v).includes("PRIVATE_"));
  }
});

test("today's zero opening differs from missing/future opening and read failure",async()=>{
  assert.equal((await preview([])("all")).current.balance,null);
  assert.equal(await preview(null)("all"),null);
  const zero=await preview([entry("seed","opening",today,0)])("2025");
  assert.equal(zero.current.balance,"0.00");assert.equal(zero.initialized,false);
  const future=await preview([entry("seed","opening",today,0),entry("seed","opening","2027-01-01",55,2,"correct")])("all");
  assert.equal(future.current.balance,null);assert.equal(future.initialized,true);assert.equal(future.closing,"0.55");
});

test("Bangkok midnight includes today's movements exactly once",async()=>{
  const rows=[entry("seed","opening","2026-12-01",1),entry("midnight","income",today,10)];
  for(const [instant,expected] of [["2026-12-04T16:59:59Z","0.01"],["2026-12-04T17:00:00Z","0.11"]]){
    assert.equal((await preview(rows,cash.bangkokDate(new Date(instant)))("all")).current.balance,expected);
  }
});

test("aggregate above Number.MAX_SAFE_INTEGER remains exact to the satang",async()=>{
  const rows=Array.from({length:10001},(_,i)=>entry(String(i),"income",today,999999999999));
  rows.push(entry("seed","opening",today,2));
  const result=await preview(rows)("2020-01");
  assert.equal(result.current.balance,"100,009,999,999,900.01");assert.equal(result.initialized,false);
});
