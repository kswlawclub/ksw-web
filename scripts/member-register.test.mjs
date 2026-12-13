import assert from "node:assert/strict";
import test from "node:test";
import { compareMembers, calculatedAge, displayAge, fullName, matchesRosterSearch, memberPage, sortOptions } from "../src/app/admin/members/member-register.ts";

const make=(first,overrides={})=>({first_name:first,last_name:"Roster",nickname:"Twin",birth_year_be:2540,birth_month:2,birth_day:10,shirt_number:7,created_at:"2020-01-01",...overrides});
test("six legacy orderings retain ties, incomplete dates, missing numbers and insertion order",()=>{
  const a=make("Alpha"), b=make("Beta",{birth_day:null,created_at:"2022-01-01"}), c=make("Gamma",{birth_year_be:null,shirt_number:null,created_at:"2018-01-01"}), d=make("Delta",{birth_year_be:2530,nickname:"Beta",shirt_number:1});
  const initial=[c,b,d,a];
  const expected={youngest:[a,b,d,c],oldest:[d,a,b,c],birthDate:[d,a,b,c],nickname:[d,c,b,a],shirtNo:[d,a,b,c],recent:[b,d,a,c]};
  for(const {value} of sortOptions)assert.deepEqual([...initial].sort((a,b)=>compareMembers(a,b,value)),expected[value]);
  assert.equal(compareMembers(a,{...a},"youngest"),0);
});
test("search normalizes spacing and case, preserves stored names, finds duplicates and exact shirt display",()=>{
  const m=make("Alpha"); for(const q of [" ALPHA   Roster ","tWin","ทนายTwin","7","#7"])assert(matchesRosterSearch(m,q,"ทนายTwin"));
  assert(!matchesRosterSearch(m,"#8","ทนายTwin"));assert.equal(fullName(m),"Alpha Roster");
});
test("20 per page; after a shorter result clamp to last or empty page",()=>{
  const rows=Array.from({length:121},(_,i)=>i);
  assert.deepEqual(memberPage(rows,7),{page:7,pages:7,rows:[120],start:121,end:121});
  assert.deepEqual(memberPage(rows.slice(1),7).rows,rows.slice(-20));
  assert.deepEqual(memberPage([],9),{page:1,pages:1,rows:[],start:0,end:0});
});
test("display age remains year-based while exact age respects month/day",()=>{
  const now=new Date(), year=now.getFullYear()+543-30;
  assert.equal(displayAge(year),"30");assert.equal(calculatedAge(year),"30");
  assert.equal(calculatedAge(year,12,31),now.getMonth()===11&&now.getDate()===31?"30":"29");
  assert.equal(calculatedAge(null,1,5),"-");assert.equal(displayAge(2300),"-");
});
