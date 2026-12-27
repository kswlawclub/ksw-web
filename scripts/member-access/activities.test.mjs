import assert from "node:assert/strict";
import test from "node:test";
import { bandLabel, dateInput, lineSummary, parseBangkok } from "../../src/lib/activities.ts";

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
  assert.match(text,/เข้าร่วม 2 คน\nหนึ่ง · สอง\nข้อมูล ณ .*09:35/);
  assert.ok(text.endsWith("https://kswlawyersclub.com/member/activities/" + event.id));
  assert.doesNotMatch(text,/ตรวจสอบ|รุ่นอายุ|ไม่เข้าร่วม|ส่วนตัว|ยังไม่ตอบ/);
  assert.equal(bandLabel(50),"50+ ปี");
  assert.equal(bandLabel(25),"25–29 ปี");
});
