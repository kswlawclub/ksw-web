import assert from "node:assert/strict";
import test from "node:test";
import * as cash from "../src/lib/club-cashbook.ts";
import * as register from "../src/lib/finance-register.ts";
import {loadRatingModule as load} from "./lib/football-rating-test-support.mjs";

const today="2026-12-05";
const entry=(entry_id,kind,business_date,amount_satang,revision=1,operation="post")=>({
  entry_id,kind,business_date,amount_satang,revision,operation,description:"Fixture",
  category:"PRIVATE_CATEGORY",private_note:"PRIVATE_NOTE",actor:"PRIVATE_ACTOR",
});
function preview(history, date=today) {
  let calls=0,authorized=false;
  const read=load("src/app/club-finance/statement.ts",{
    "server-only":{}, "@/lib/finance-register":register, "@/lib/club-cashbook":{...cash,bangkokDate:()=>date},
    "@/lib/admin-server-auth":{getAdminSession:async()=>{authorized=true;return true}},
    "@/lib/member-access":{currentMemberAccess:assert.fail},"next/navigation":{redirect:assert.fail},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>{assert(authorized);return {rpc:async name=>{
      assert.equal(name,"club_cashbook_history");calls++;return {data:history};
    }}}},
  }).readPreview;
  return async period=>{authorized=false;const before=calls;const result=await read(period);assert.equal(calls,before+1);return result};
}

test("original post instants order effective movements and running balances, not period totals",async()=>{
  const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
  const row=(n,kind,date,amount,time,rev=1,op="post")=>({
    ...entry(id(n),kind,date,amount,rev,op),description:"Synthetic "+n,recorded_at:time,
  });
  const tie="2026-12-05T01:02:03.123451Z";
  const history=[
    row(10,"expense",today,20,"2026-12-20T01:00:00Z"),
    row(30,"expense",today,50,"2026-12-25T00:00:00Z",2,"correct"),
    row(90,"income",today,650,"2026-12-24T00:00:00Z",2,"correct"),
    row(40,"expense",today,130,tie),
    row(80,"opening","2026-11-30",1000,"2026-11-30T01:00:00Z"),
    row(90,"income",today,500,"2026-12-05T08:02:03.12345+07:00"),
    row(99,"income",today,400,tie,2,"cancel"),
    row(50,"income","2026-12-04",120,"2026-12-20T10:00:00Z"),
    row(30,"expense","2026-12-07",99,"2026-12-04T20:02:03.123451-05:00"),
    row(99,"income",today,400,tie),
    row(20,"income","2027-01-02",50,"2026-12-07T01:00:00Z"),
  ];
  const order=[50,90,30,40,10,20],balances=[1120n,1770n,1720n,1590n,1570n,1620n];
  for(const rows of [history,history.toReversed()]){
    const read=preview(rows);
    for(const [period,first,end,totals] of [
      ["",0,6,[1000n,820n,200n,1620n]],["2026",0,5,[1000n,770n,200n,1570n]],
      ["2026-12",0,5,[1000n,770n,200n,1570n]],[today,1,5,[1120n,650n,200n,1570n]],
      ["2027-01",5,6,[1570n,50n,0n,1620n]],["2026-10",0,0,[0n,0n,0n,0n]],
    ]){
      const s=cash.cashStatement(rows,period);
      assert.deepEqual(s.rows.map(r=>r.entry.entry_id),order.slice(first,end).map(id));
      assert.deepEqual(s.rows.map(r=>r.balance),balances.slice(first,end));
      assert.deepEqual([s.opening,s.income,s.expense,s.closing],totals);
      assert.equal(s.initialized,period!=="2026-10");
      if(period===today)continue; // Day is the internal current-fund cutoff, not a picker option.
      const v=await read(period||"all");
      assert.equal(v.current.balance,"15.70");
      assert.deepEqual([v.opening,v.income,v.expense,v.closing],totals.map(cash.money));
      assert.deepEqual(v.rows.map(r=>r.description),s.rows.map(r=>r.entry.description));
      assert.deepEqual(v.rows.map(r=>r.balance),balances.slice(first,end).map(cash.money));
      if(v.rows.length)assert.equal(v.rows.at(-1).balance,v.closing);
      for(const r of v.rows){
        assert.deepEqual(Object.keys(r).sort(),["amount","balance","category","date","description","income"]);
        assert.equal(r.category,"หมวดอื่น (รายการเดิม)");
      }
    }
    const visible=cash.cashStatement(rows,"2026-12").rows.filter(r=>r.entry.kind==="expense");
    assert.deepEqual(visible.map(r=>r.balance),[1720n,1590n,1570n]);
  }
});

test("unknown original instants follow known posts, then sort by ID without borrowing a correction time",()=>{
  const rows=[
    {...entry("seed","opening",today,0),recorded_at:"2026-12-05T01:00:00Z"},
    {...entry("a","income",today,10,2,"correct"),recorded_at:"2026-12-01T01:00:00Z"},
    {...entry("b","expense",today,5),recorded_at:"2026-02-30T00:00:00Z"},
    {...entry("c","expense",today,1),recorded_at:"not a timestamp"},
    {...entry("z","income",today,20),recorded_at:"2026-12-05T02:00:00Z"},
  ];
  for(const h of [rows,rows.toReversed()]){
    assert.deepEqual(cash.cashStatement(h,today).rows.map(r=>[r.entry.entry_id,r.balance]),
      [["z",20n],["a",30n],["b",25n],["c",24n]]);
  }
});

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
    assert.deepEqual(v.rows.map(r=>r.balance),admin.rows.map(r=>cash.money(r.balance)));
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
