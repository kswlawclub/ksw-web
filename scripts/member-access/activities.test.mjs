import assert from "node:assert/strict";
import test from "node:test";
import { eventTime, bandLabel, latestCutoff, lineInvitation, lineSummary, mapPin, mapSearch, partitionRoster } from "../../src/lib/activities.ts";
import { dateInput, dateDigits, dateTimeFields, isoDate, localMinute, parseBangkok, timeDigits } from "../../src/lib/bangkok-date-time.ts";
import { activityCategory, activityIndex, matchingTitles, registration } from "../../src/lib/activity-index.ts";

const upcoming = {
  id: "b", title: "Cup B", status: "open", canceled_at: null,
  as_of: "2030-12-31T17:00:00Z", cutoff: "2031-01-01T09:00+07:00",
  starts_at: "2031-01-01T10:00+07:00", ends_at: null,
};

test("Snapshot time separates event date from registration across Bangkok New Year",()=>{
  const ongoing = {...upcoming, starts_at:"2030-12-31T16:00Z", cutoff:upcoming.as_of, ends_at:"2031-01-02T10:00Z"};
  assert.match(eventTime(ongoing),/31 ธ.ค. 2573 23:00.*2 ม.ค. 2574 17:00/);
  for (const [row, category, state] of [
    [upcoming, "upcoming", "open"],
    [ongoing, "upcoming", "elapsed"],
    [{...ongoing, ends_at:ongoing.as_of}, "upcoming", "elapsed"],
    [{...ongoing, ends_at:null}, "history", "elapsed"],
    [{...ongoing, ends_at:null, status:"draft"}, "drafts", "draft"],
    [{...upcoming, status:"closed"}, "upcoming", "closed"],
    [{...upcoming, cutoff:upcoming.as_of, status:"closed"}, "upcoming", "elapsed"],
    [{...upcoming, status:"closed", canceled_at:upcoming.as_of}, "history", "canceled"],
  ]) {
    assert.equal(activityCategory(row),category);
    assert.equal(registration(row),state);
  }
});

test("Empty, single and 100 activities: deterministic ordering, all searchable within category",()=>{
  assert.deepEqual(activityIndex([]),{upcoming:[],drafts:[],history:[]});
  assert.deepEqual(activityIndex([upcoming]).upcoming,[upcoming]);
  const rows = Array.from({length:100},(_,i)=>({...upcoming,id:String(i).padStart(2,"0"),
    title:i%2 ? "ทดสอบ "+i : "Cup "+i,status:i<10?"draft":"open",
    starts_at:i<20?"2030-12-31T12:00Z":i===21?"2030-12-31T18:00Z":upcoming.starts_at,
    ends_at:i===14?"2030-12-31T13:00Z":null}));
  const lists=activityIndex(rows.toReversed());
  assert.deepEqual(lists,activityIndex(rows));
  assert.equal(lists.upcoming[0].id,"21");
  assert.equal(lists.history[0].id,"14");
  assert.equal(lists.drafts[0].id,"00");
  assert.equal(new Set(Object.values(lists).flat().map(row=>row.id)).size,100);
  assert.equal(matchingTitles(lists.upcoming," cUP ").length,40);
  assert.equal(matchingTitles(lists.drafts,"ทดสอบ").length,5);
  assert.deepEqual(matchingTitles(lists.history,"Cup 20"),[]);
  assert.equal(matchingTitles(lists.history,"  ").length,10);
});

test("Thai and English keyboard input preserves Bangkok civil minutes including leap day and rollover",()=>{
  for(const en of [false,true]){
    for(const stamp of ["2028-02-29T00:00","2029-12-31T23:59","2030-01-01T00:00"]){
      const values=dateTimeFields(new Date(parseBangkok(stamp)).toISOString(),en);
      assert.equal(localMinute(values,en),stamp);
      assert.equal(values.date.slice(-4),String(Number(stamp.slice(0,4))+(en?0:543)));
    }
    for(const time of ["24:00","07:60","7:00","99:01",""])assert.equal(localMinute({date:en?"01/01/2030":"01/01/2573",time},en),null);
  }
  assert.equal(isoDate(dateDigits("29022571"),false),"2028-02-29");
  assert.equal(isoDate("29/02/2570",false),null);
  assert.equal(isoDate("01/01/2030",false),null);
  assert.equal(timeDigits("0730"),"07:30");
  const start="2030-01-08T07:00",end="2030-01-10T18:00";
  assert.equal(latestCutoff("formal",start,end),end);
  for(const [kind,to] of [["ordinary",end],["formal",null],["formal","2030-01-08T18:00"]])
    assert.equal(latestCutoff(kind,start,to),start);
});

test("Dotted, colon and four-digit times use the same strict Bangkok parser",()=>{
  for(const [input,canonical] of [["07.30","07:30"],["07:30","07:30"],["0730","07:30"],["00.00","00:00"],["23.59","23:59"]]){
    const time=timeDigits(input);
    assert.equal(time,canonical);
    assert.equal(localMinute({date:"08/01/2573",time},false),"2030-01-08T"+canonical);
  }
  for(const input of ["24.00","07.60","99.99","7.30","07.","07.3","07..30","07,30","07x30","2400","23:60"]){
    assert.equal(localMinute({date:"08/01/2030",time:timeDigits(input)},true),null,input);
  }
  assert.equal(parseBangkok("2030-01-08T07.30"),null);
});

test("Bangkok controls round-trip across midnight; calendar normalization is not accepted", () => {
  const local = "2028-02-29T00:15";
  const value = parseBangkok(local);
  assert.equal(dateInput(value), local);
  assert.equal(new Date(value).toISOString(), "2028-02-28T17:15:00.000Z");
  for (const raw of ["2027-02-29T18:30", "2027-01-01T24:00", local+"Z", local+":00", ""]) {
    assert.equal(parseBangkok(raw), null);
  }
});

test("Manual summary includes only joining display names and the dated canonical snapshot", () => {
  const event = {
    id:"00000000-0000-4000-8000-000000000001", title:"ซ้อมเย็น", starts_at:"2030-04-23T10:00:00Z",
    as_of:"2030-04-21T02:35:00Z", joined:2, declined:5, unanswered:4, note:"ส่วนตัว",
    kind:"ordinary", groups:[{band:null,names:["หนึ่ง","สอง"]}],
  };
  const text = lineSummary(event);
  assert.match(text,/เข้าร่วม 2 คน\n\n1. หนึ่ง\n2. สอง\n\n🕒 ข้อมูล ณ .*09:35/);
  assert.ok(text.endsWith("https://kswlawyersclub.com/member/activities/" + event.id));
  assert.doesNotMatch(text,/ตรวจสอบ|รุ่นอายุ|ไม่เข้าร่วม|ส่วนตัว|ยังไม่ตอบ/);
  assert.equal(bandLabel(50),"50+ ปี");
  assert.equal(bandLabel(25),"25–29 ปี");
});

test("Only parsed, direct Google Maps pins and scoped short links; no redirects or private text",()=>{
  for(const pin of [mapSearch("สนาม 1 & 2"),"https://www.google.com/maps/place/KSW/@13.42,100.12,17z",
    "https://www.google.com/maps/search/KSW","https://maps.google.com/?q=13.123456,100.234567",
    "https://goo.gl/maps/Test","https://maps.app.goo.gl/Ksw123?g_st=ic",
    "https://google.com/maps?q=KSW","https://www.google.com/maps/@13.45,100.23,15z"])
    assert.equal(mapPin(pin),pin);
  for(const bad of ["http://maps.app.goo.gl/Test","//maps.app.goo.gl/Test","javascript:alert(1)",
    "https://maps.app.goo.gl.evil.invalid/pin","https://evil.invalid/?q=google.com/maps",
    "https://user:pass@maps.google.com/?q=test","https://google.com:443/maps?q=test",
    "https://google.com/maps/../url?q=test","https://www.google.com/maps/redirect?url=x",
    "https://goo.gl/other","https://google.com/maps/place/%2e%2e/search",
    "https://www.google.com/maps?q=0800000000","https://www.google.com/maps/place/0800000000",
    "https://maps.app.goo.gl/Pin?link=x","https://maps.google.com/?q=x%40example.invalid",
    "https://google.com/maps?q=https%3A%2F%2Fexample.invalid","https://maps.app.goo.gl/Pin%0a",
    "https://google.com/maps/search/?api=1","https://www.google.com/maps?q=a&q=b"])
    assert.equal(mapPin(bad),null,bad);
});

test("Bangkok one registration range, zero and large joining lists, canceled copy and private fields",()=>{
  const event={id:"event",kind:"ordinary",title:"ซ้อม",venue:"สนาม 1",map_url:"https://goo.gl/maps/Pin",
    starts_at:parseBangkok("2027-01-08T09:00"),ends_at:parseBangkok("2027-01-10T11:30"),
    as_of:parseBangkok("2027-01-06T11:00"),groups:[],joined:0};
  const invite=lineInvitation(event);
  assert.match(invite,/8 .*2570.*09:00.*10 .*2570.*11:30/);
  assert.ok(invite.includes(event.map_url) && invite.includes(event.venue));
  assert.match(lineSummary(event),/เข้าร่วม 0 คน/);
  const names=Array.from({length:180},(_,i)=>"Sample "+i);
  const summary=lineSummary({...event,groups:[{band:null,names}],joined:names.length});
  assert.equal(new Set(summary.match(/^\d+\. Sample \d+$/gm)).size,180);
  assert.doesNotMatch(summary,/รุ่นอายุ/);
  for(const make of [lineInvitation,lineSummary]){
    const text=make({...event,title:"0800000000",venue:"hidden@example.invalid",map_url:"https://evil.invalid",
      canceled_at:event.as_of,note:"private"});
    assert.match(text,/^ยกเลิกกิจกรรมแล้ว/);
    assert.doesNotMatch(text,/0800000000|hidden|private|evil|และตอบรับ/);
  }
});

test("Active categories are exhaustive; historical responses have a separate denominator",()=>{
  const rows=[["join",true,false],["decline",true,true],[null,true,true],[null,true,false],
    ["join",false,false],["decline",false,false]].map(([choice,active,eligible])=>({choice,active,eligible}));
  const groups=partitionRoster(rows);
  assert.deepEqual(Object.values(groups).map(group=>group.length),[1,1,1,1,2]);
  assert.deepEqual(Object.values(groups).flat(),rows);
});

test("LINE copy has landmarks, no empty/private fields, and truthful actions",()=>{
  const t=parseBangkok("2030-01-01T05:00");
  const a={id:"fixture",title:"Cup",kind:"formal",venue:"ไม่ระบุสถานที่",starts_at:t,as_of:t,edited_at:t,
    cutoff:parseBangkok("2030-01-01T04:35"),note:"private",joined:2,groups:[{band:50,names:["A"]},{band:null,names:["B"]}]};
  const invitation=lineInvitation(a);
  assert.match(invitation,/^อัปเดตรายละเอียด\n🏆 Cup\n\n📅 วันและเวลา:/);
  assert.doesNotMatch(invitation,/👥|ข้อมูล ณ|1\. A/);
  assert.match(lineSummary(a),/👥 ผู้เข้าร่วม 2 คน\n\n25–29 ปี \(0\)/);
  assert.match(lineSummary(a),/\n50\+ ปี \(1\)\n1\. A\n\n──────\nรอตรวจสอบรุ่นอายุ \(1\)\n2\. B\n\n🕒 ข้อมูล ณ /);
  for(const make of [lineInvitation,lineSummary]){
    assert.match(make(a),/🔗 ลงชื่อและดูข้อมูลล่าสุด\nhttps:\/\/kswlawyersclub\.com\/member\/activities\/fixture$/);
    assert.doesNotMatch(make(a),/📍|🗺|private|04:35|ปิดรับ/);
    const closed=make({...a,status:"closed"});
    assert.match(closed,/^ปิดรับแล้ว/);
    assert.match(closed,/🔗 ดูรายละเอียดล่าสุด/);
    assert.doesNotMatch(closed,/ลงชื่อ/);
    assert.match(make({...a,kind:"ordinary",venue:"สนาม 1",map_url:"https://goo.gl/maps/Pin"}),/⚽ Cup[\s\S]*📍 สนาม\/สถานที่: สนาม 1\n🗺️ พิกัด:\nhttps:\/\/goo.gl\/maps\/Pin/);
  }
});

test("Formal LINE always has six ordered bands, real counts and continuous numbering",()=>{
  const now=parseBangkok("2030-01-01T05:00");
  const cup={id:"fixture",title:"Cup",kind:"formal",starts_at:now,as_of:now,note:"private"};
  const headings=["25–29 ปี","30–34 ปี","35–39 ปี","40–44 ปี","45–49 ปี","50+ ปี"];
  const review="รอตรวจสอบรุ่นอายุ";
  for(const [groups,counts,names] of [
    [[],[0,0,0,0,0,0],[]],
    [[{band:null,names:["C"]},{band:40,names:["A","B"]}],[0,0,0,2,0,0,1],["A","B","C"]],
    [[50,45,40,35,30,25].map(band=>({band,names:["T"+band]})),[1,1,1,1,1,1],["T25","T30","T35","T40","T45","T50"]],
  ]){
    const event={...cup,groups,joined:names.length};
    const lines=lineSummary(event).split("\n");
    assert.ok(lines.includes("👥 ผู้เข้าร่วม "+names.length+" คน"));
    assert.deepEqual(lines.filter(s=>/ ปี \(\d+\)$|^รอตรวจสอบรุ่นอายุ/.test(s)),
      counts.map((n,i)=>(headings[i]??review)+" ("+n+")"));
    assert.equal(lines.filter(s=>s==="ยังไม่มี").length,counts.filter(n=>!n).length);
    assert.equal(lines.filter(s=>s==="──────").length,counts.length-1);
    assert.deepEqual(lines.filter(s=>/^\d+\. /.test(s)),names.map((name,i)=>(i+1)+". "+name));
    assert.doesNotMatch(lineInvitation(event),/ยังไม่มี| ปี \(|รอตรวจสอบ|👥/);
    assert.doesNotMatch(lineSummary({...event,kind:"ordinary"}),/ยังไม่มี| ปี \(|รอตรวจสอบ|──────/);
    const canceled=lineSummary({...event,canceled_at:now});
    assert.ok(canceled.includes("👥 ตอบรับก่อนยกเลิก "+names.length+" คน"));
    assert.match(canceled,/🔗 ดูรายละเอียดล่าสุด\nhttps:\/\/kswlawyersclub.com\/member\/activities\/fixture$/);
    assert.doesNotMatch(canceled,/ลงชื่อ|private/);
  }
});

test("Formal LINE headings are plain text, with exact invitation and ordinary copy preserved",()=>{
  const event={id:"fixture",title:"Cup",kind:"formal",starts_at:parseBangkok("2030-01-01T05:00"),
    as_of:parseBangkok("2030-01-01T05:05"),joined:3,groups:[{band:null,names:["C"]},{band:40,names:["A","B"]}]};
  const time="📅 วันและเวลา: 1 ม.ค. 2573 05:00 น. (ไทย)";
  const total="👥 ผู้เข้าร่วม 3 คน";
  const timestamp="🕒 ข้อมูล ณ 1 ม.ค. 2573 05:05 น. (ไทย)";
  const link="🔗 ลงชื่อและดูข้อมูลล่าสุด\nhttps://kswlawyersclub.com/member/activities/fixture";
  const bands=["25–29 ปี (0)\nยังไม่มี","30–34 ปี (0)\nยังไม่มี","35–39 ปี (0)\nยังไม่มี",
    "40–44 ปี (2)\n1. A\n2. B","45–49 ปี (0)\nยังไม่มี","50+ ปี (0)\nยังไม่มี","รอตรวจสอบรุ่นอายุ (1)\n3. C"];
  assert.equal(lineSummary(event),["🏆 Cup",time,total,bands.join("\n\n──────\n"),timestamp,link].join("\n\n"));
  assert.equal(lineInvitation(event),["🏆 Cup",time,link].join("\n\n"));
  assert.equal(lineSummary({...event,kind:"ordinary"}),["⚽ Cup",time,total,"1. C\n\n2. A\n3. B",timestamp,link].join("\n\n"));
});
