import assert from "node:assert/strict";
import test from "node:test";
import {cashStatement,money} from "../src/lib/club-cashbook.ts";
import {memberCategory,categoriesByKind,emptyFilters,filterRegister,pageBounds} from "../src/lib/finance-register.ts";

test("member categories are exact, kind-specific labels; legacy values never cross",()=>{
  for(const [kind,labels] of Object.entries(categoriesByKind))for(const label of labels){
    if(kind==="opening")continue;
    assert.equal(memberCategory(kind,label),label);
    assert.equal(memberCategory(kind==="income"?"expense":"income",label),"หมวดอื่น (รายการเดิม)");
    assert.equal(memberCategory(kind,label+" "),"หมวดอื่น (รายการเดิม)");
  }
});

test("full-period filters keep exact ledger order, original balances and separate matching totals across pages",()=>{
  const rows=Array.from({length:1087},(_,i)=>({entry_id:String(i).padStart(5,"0"),kind:i%3?"expense":"income",
    revision:1,operation:"post",recorded_at:"2026-01-08T09:00:00Z",business_date:"2026-01-08",
    amount_satang:107+i,category:i===1086?"last-only":"training",description:i%2?"Training day":"Costs"}));
  const history=[{...rows[0],entry_id:"seed",kind:"opening",business_date:"2025-01-01",amount_satang:0},
    ...rows,{...rows[1],revision:2,operation:"correct",business_date:"2026-01-03"},
    {...rows[2],revision:2,operation:"cancel"}].reverse();
  const statement=cashStatement(history,"2026-01");
  const projected=statement.rows.map(({entry,balance})=>({...entry,income:entry.kind==="income",date:entry.business_date,
    amount:money(entry.amount_satang),balance:money(balance)}));
  assert.equal(statement.rows.length,1086);
  const {matched,categories}=filterRegister(projected,emptyFilters);
  assert(categories.includes("last-only"));
  const output=[];
  for(let n=1;n<=Math.ceil(matched.length/25);n++){const {offset,end}=pageBounds(matched.length,n);output.push(...matched.slice(offset,end));}
  assert.deepEqual(output,projected);assert.equal(new Set(output.map(r=>r.entry_id)).size,1086);
  const f=filterRegister(projected,{type:"expense",category:"last-only",search:"  TRAINING "});
  assert.equal(f.category,"");assert(!f.categories.includes("last-only"));
  const expected=statement.rows.filter(({entry})=>entry.kind==="expense"&&entry.description==="Training day");
  assert.deepEqual(f.matched.map(r=>r.balance),expected.map(r=>money(r.balance)));
  assert.equal(f.expense,expected.reduce((a,{entry})=>a+BigInt(entry.amount_satang),0n));assert.equal(f.income,0n);
  assert.deepEqual(pageBounds(26,100),{offset:25,end:26,page:2,pages:2});
  assert.deepEqual(pageBounds(0,100),{offset:0,end:0,page:1,pages:1});
  const big=Array(10001).fill({...projected[0],income:true,amount:"9,999,999,999.99"});
  assert.equal(filterRegister(big,{...emptyFilters,type:"income"}).income,999999999999n*10001n);
});
