import assert from "node:assert/strict";
import test from "node:test";
import { compareMembers, memberAges, untilBangkokMidnight, fullName, matchesRosterSearch, memberPage, sortOptions } from "../src/app/admin/members/member-register.ts";

const make=(first,overrides={})=>({first_name:first,last_name:"Roster",nickname:"Twin",birth_year_be:2540,birth_month:2,birth_day:10,shirt_number:7,created_at:"2020-01-01",...overrides});
test("six legacy orderings retain ties, incomplete dates, missing numbers and insertion order",()=>{
  const a=make("Alpha"), b=make("Beta",{birth_day:null,created_at:"2022-01-01"}), c=make("Gamma",{birth_year_be:null,shirt_number:null,created_at:"2018-01-01"}), d=make("Delta",{birth_year_be:2530,nickname:"Beta",shirt_number:1});
  const initial=[c,b,d,a];
  const expected={youngest:[a,b,d,c],oldest:[d,a,b,c],birthDate:[d,a,b,c],nickname:[d,c,b,a],shirtNo:[d,a,b,c],recent:[b,d,a,c]};
  for(const {value} of sortOptions)assert.deepEqual([...initial].sort((a,b)=>compareMembers(a,b,value)),expected[value]);
  assert.equal(compareMembers(a,{...a},"youngest"),0);
});
test("shirt order is numeric, breaks ties by name and leaves both unassigned forms last", () => {
  const rows = [null, 29, 10, 0, 29, 2].map((shirt_number, i) =>
    make(["Able","Zulu","Delta","Beta","Alpha","Foxtrot"][i], { shirt_number }));
  const order = (a, b) => compareMembers(a, b, "shirtNo");
  assert.equal(sortOptions.filter(o => o.value === "shirtNo").length, 1);
  assert.deepEqual([...rows].sort(order), [5, 2, 4, 1, 0, 3].map(i => rows[i]));
  assert.equal(order(rows[1], { ...rows[1] }), 0);
  assert.deepEqual(rows.map(row => row.shirt_number), [null, 29, 10, 0, 29, 2]);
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
test("Bangkok calendar, birthdays, month-end clamps and partial dates",()=>{
  const cases=[
    [[2538,9,26,"2026-12-13"],[31,31,2,17]],
    [[2538,9,26,"2026-09-25"],[31,30,11,30]],
    [[2538,9,26,"2026-09-26"],[31,31,0,0]],
    [[2538,9,26,"2026-09-27"],[31,31,0,1]],
    [[2563,2,29,"2021-02-28"],[1,1,0,0]],
    [[2563,2,29,"2024-02-29"],[4,4,0,0]],
    [[2566,1,31,"2023-03-30"],[0,0,1,30]],
    [[2568,1,1,"2025-12-31T17:00:00Z"],[1,1,0,0]],
    [[2568,1,1,"2025-12-31T16:59:59Z"],[0,0,11,30]],
  ];
  for(const [[y,m,d,asOf],[annual,years,months,days]] of cases)
    assert.deepEqual(memberAges(y,m,d,new Date(asOf)),{annual,nextAnnual:annual+1,nextYear:(y-543)+annual+1,birthday:{years,months,days}});
  for(const [y,m,d,expected] of [[2538,null,null,31],[2538,2,29,31],[2538,2,30,31],[2538,13,2,31],
    [null,1,1,null],[2538,1.5,1,31],[2569,12,14,0],[2570,1,1,null]])
    assert.deepEqual(memberAges(y,m,d,new Date("2026-12-13")),{annual:expected,nextAnnual:expected===null?null:expected+1,nextYear:2027,birthday:null});
});
test("next calendar year is Bangkok-local even with only a birth year",()=>{
  const before=memberAges(2538,null,null,new Date("2026-12-31T16:59:59.999Z"));
  const after=memberAges(2538,null,null,new Date("2026-12-31T17:00:00Z"));
  assert.deepEqual(before,{annual:31,nextAnnual:32,nextYear:2027,birthday:null});
  assert.deepEqual(after,{annual:32,nextAnnual:33,nextYear:2028,birthday:null});
  assert.equal(before.nextYear+543,2570);
  assert.equal(untilBangkokMidnight(new Date("2026-12-31T16:59:59.999Z")),1);
  assert.equal(untilBangkokMidnight(new Date("2026-12-31T17:00:00Z")),86400000);
});

test("expanded birth years retain birthday and calendar ages on both sides of the birthday", () => {
  for (const year of [2508, 2509, 2510, 2545]) {
    const annual = 2569 - year;
    const before = memberAges(year, 6, 1, new Date("2026-05-31T16:59:59Z"));
    const birthday = memberAges(year, 6, 1, new Date("2026-05-31T17:00:00Z"));
    assert.equal(before.birthday.years, annual - 1);
    assert.deepEqual(birthday, {
      annual, nextAnnual: annual + 1, nextYear: 2027,
      birthday: {years: annual, months: 0, days: 0},
    });
  }
});
