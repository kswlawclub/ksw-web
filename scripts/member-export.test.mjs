// Synthetic credentials and register rows only. No database, storage or access registry.
import assert from "node:assert/strict";
import test from "node:test";
import { fixtureId, loadRatingModule as load } from "./lib/football-rating-test-support.mjs";
import * as members from "../src/lib/club-members.ts";
import * as ages from "../src/app/lineup-builder/tactical-age.ts";
import * as register from "../src/app/admin/members/member-register.ts";
import { translator } from "../src/i18n/locale.ts";
import context from "../src/i18n/admin-context.json" with {type:"json"};

const th = translator(context, "th"), en = translator(context, "en");
const { columns, standard, presets, privateFields, registerCsv } = load("src/app/admin/members/register-export.ts", {
  "@/lib/club-members": members, "./member-register": register, "@/app/lineup-builder/tactical-age": ages,
});
const end = new Date("2026-12-31T16:59:59.999Z"), next = new Date(+end + 1);
const member = {
  id: fixtureId(), nickname:"ตัวอย่าง", birth_year_be:2540, birth_month:1, birth_day:2,
  is_active:true, lineup_enabled:true, lineup_revision:fixtureId(501),
  updated_at:null, created_at:"2025-12-31T17:00:00.000123+00:00",
};
const project = (patch, fields, year, now=end) =>
  registerCsv([{...member,...patch}],fields,now,th,year).split("\r\n")[1];

test("23 unique keys, exact purpose presets and explicit private field requests", () => {
  assert.equal(new Set(columns.map(([key])=>key)).size,23);
  assert.deepEqual(presets.map(({label,fields})=>[th(label),fields]),[
    ["ทะเบียนมาตรฐาน",standard],["สั่งชุดกีฬา",["nickname","shirtNo","jerseyName"]],
    ["สมัครแข่งขัน",["fullName","lawyerLicenseNo","birthDate","referenceAge","shirtNo"]],
    ["จัดทีม",["nickname","shirtNo","referenceAge","lineup"]],
  ]);
  assert.deepEqual(presets.map(p=>privateFields(p.fields)),[[],["jersey_name"],[],[]]);
  assert.deepEqual(privateFields(["contactEmail"]),["contact_email"]);
  assert.deepEqual(privateFields(columns.map(([key])=>key)),["jersey_name","contact_email"]);
  assert.throws(()=>project({},["loginEmail"]));
  assert.throws(()=>project({},["nickname","nickname"]));
});

test("calendar year matches Tactical Studio and preserves attained and current calendar ages", () => {
  const fields = ["exactAge","displayAge","referenceAge"];
  assert.equal(project({},fields,2569),'"29","29","29"');
  assert.equal(project({},fields,2570),'"29","29","30"');
  assert.equal(project({},fields,undefined,next),'"29","30","30"');
  assert.match(registerCsv([member],fields,end,th),/พ.ศ. 2569/);
  assert.match(registerCsv([member],fields,next,en),/Age in B.E. 2570/);
  for(const year of [2564,2568,2570,2574]) assert.equal(project({},["referenceAge"],year),'"'+(year-2540)+'"');
  for(const year of [2563,2575,2569.1,"2570",NaN]) assert.throws(()=>project({},fields,year));
  for(const birth_year_be of [null,2399,"2540",2540.5,2570,NaN]) {
    assert.equal(project({birth_year_be},["referenceAge"],2570),'"-"');
  }
  assert.equal(project({birth_year_be:2569},["referenceAge"],2568),'"-"');
  assert.equal(project({birth_year_be:2569},["referenceAge"],2569),'"0"');
});

test("date added uses Bangkok calendar, rejects invalid dates and never uses admission date",()=>{
  const date = created_at=>project({created_at,admitted_at:"2020-01-01"},["createdAt"]);
  assert.equal(date(member.created_at),'"01/01/2569"');
  assert.equal(date("2025-12-31T16:59:59Z"),'"31/12/2568"');
  assert.equal(date("2024-02-29"),'"29/02/2567"');
  for (const value of [null,undefined,"","bad","2025-02-29","2024-02-30T00:00:00Z","2025-12-31T24:00:00Z"]) {
    assert.equal(date(value),'"-"');
  }
});

test("inactive status takes precedence over either saved lineup choice",()=>{
  assert.equal(project({},["lineup"]),'"จัดตัวได้"');
  assert.equal(project({lineup_enabled:false},["lineup"]),'"ไม่จัดตัว"');
  for(const lineup_enabled of [true,false]) assert.equal(project({is_active:false,lineup_enabled},["lineup"]),'"ไม่ใช้งาน (จัดตัวไม่ได้)"');
});

test("match private cells by ID, preserve saved text and ignore identity fields and row order",()=>{
  const rows=[member,{...member,id:fixtureId(2),login_email:"login@example.test",jersey_name:"IGNORE",contact_email:"IGNORE"}];
  const saved=[{id:rows[1].id,jersey_name:null,contact_email:null},
    {id:member.id,jersey_name:' MiX, "ไทย"  ',contact_email:"A@example.test"}];
  const render=details=>registerCsv(rows,["contactEmail","jerseyName"],end,en,2569,details);
  assert.equal(render(saved),'\uFEFF"Jersey name","Contact email"\r\n" MiX, ""ไทย""  ","A@example.test"\r\n"-","-"');
  for(const invalid of [[],[saved[0]],[saved[0],saved[0]],[saved[0],{id:member.id}],
    [saved[0],{...saved[1],id:fixtureId(9)}],[...saved,saved[0]]]) assert.throws(()=>render(invalid));
  for(const value of ['=A1,"ไทย"',' +1','-2','@example.test','\t@','\u200b＝3','\r\nx']){
    const escaped = '"' + "'" + value.replaceAll('"','""') + '"';
    assert(render([saved[0],{id:member.id,jersey_name:value,contact_email:value}]).includes("\r\n"+escaped+","+escaped+"\r\n"));
  }
});

function harness(mode="", timestamp=null) {
  const calls=[];
  let checks=0;
  const db={from(table){
    assert.equal(table,"club_members");
    return {select(projection,options){
      assert.deepEqual(options,{count:"exact"});
      return {async in(field,ids){
        calls.push({table,field,ids,projection});
        const data=ids.toReversed().map(id=>({id, updated_at:timestamp,
          jersey_name:"TEST", contact_email:null, login_email:"never@example.test", access_id:"IGNORE"}));
        if(mode==="missing")data.pop();
        if(mode==="duplicate") data[1]=data[0];
        if(mode==="wrong-id") data[0].id=fixtureId(900);
        if(mode==="stale")data[0].updated_at="2026-12-01T12:00:00Z";
        if(mode==="missing-field")delete data[0].contact_email;
        if(mode==="invalid-field")data[0].contact_email=42;
        if(mode==="throw")throw Error("fixture");
        return {data,count:mode==="count"?null:data.length,error:mode==="failed"?{}:null};
      }};
    }};
  }};
  const {readExportDetails}=load("src/app/admin/members/export-actions.ts",{
    "@/lib/club-members":members,
    "@/lib/admin-server-auth":{async requireAdminSession(){
      checks++;
      if(["guest","expired"].includes(mode)||(mode==="midway"&&checks===3))throw Error("denied");
    }},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>db},
    "@/lib/lineup-preferences":{async resolveLineup(rows){
      if(mode==="incomplete")return null;
      if(mode==="revision")return rows.map(m=>({...m,lineup_revision:fixtureId(888)}));
      if(mode==="enabled")return rows.map(m=>({...m,lineup_enabled:false}));
      return rows;
    }},
  });
  return {readExportDetails,calls};
}
const expected=Array.from({length:203},(_,i)=>({
  id:fixtureId(i+1), updated_at:null, lineup_enabled:true,lineup_revision:fixtureId(501+i),
}));
const fields=["jersey_name","contact_email"];

test("narrow Admin batches validate and return only chosen fields, including saved null",async()=>{
  for(const selected of [fields,["jersey_name"],["contact_email"]]){
    const h=harness();
    const result=await h.readExportDetails(expected,selected);
    assert(result.ok);
    assert.deepEqual(h.calls.map(c=>c.ids.length),[100,100,3]);
    assert.deepEqual(h.calls.flatMap(c=>c.ids),expected.map(r=>r.id));
    assert(h.calls.every(c=>c.table==="club_members" && c.field==="id" && c.projection===["id","updated_at",...selected].join(",")));
    assert.equal(result.details.length,203);
    for(const detail of result.details){
      assert.deepEqual(Object.keys(detail),["id",...selected]);
      if(selected.includes("contact_email"))assert.equal(detail.contact_email,null);
      if(selected.includes("jersey_name"))assert.equal(detail.jersey_name,"TEST");
    }
  }
});

test("match saved update timestamps exactly, including sub-millisecond changes",async()=>{
  const timestamp="2026-12-30T10:22:31.123456+00:00";
  const h=harness("",timestamp);
  assert((await h.readExportDetails([{...expected[0],updated_at:timestamp}],fields)).ok);
  const changed={...expected[0],updated_at:timestamp.replace("123456","123455")};
  assert.deepEqual(await h.readExportDetails([changed],fields),{ok:false});
});

test("deny guest, expired or malformed input before any private query",async()=>{
  const row=expected[0];
  const cases=[
    ["guest",expected,fields],["expired",expected,fields],["",[],fields],["",null,fields],
    ["",[row,row],fields],["",[{...row,id:"bad"}],fields],["",[{...row,updated_at:undefined}],fields],
    ["",[{...row,lineup_revision:"bad"}],fields],["",[{...row,lineup_enabled:1}],fields],
    ...[[],null,["login_email"],["*"],["contact_email","contact_email"],["jersey_name,contact_email"],new Array(1)].map(f=>["",expected,f]),
  ];
  for(const [mode,rows,selected] of cases){
    const h=harness(mode);
    assert.deepEqual(await h.readExportDetails(rows,selected),{ok:false});
    assert.equal(h.calls.length,0);
  }
});

test("never release partial data after expiry, changed revisions, invalid rows or query errors",async()=>{
  for(const mode of ["missing","duplicate","wrong-id","stale","missing-field","invalid-field","count",
    "failed","throw","revision","enabled","incomplete","midway"]) {
    const h=harness(mode);
    const rows=mode==="midway"?expected:expected.slice(0,2);
    assert.deepEqual(await h.readExportDetails(rows,fields),{ok:false},mode);
    assert.equal(h.calls.length,1);
  }
  const h=harness("midway");
  assert.deepEqual(await h.readExportDetails(expected.slice(0,2),fields),{ok:false});
  assert.equal(h.calls.length,1);
});
