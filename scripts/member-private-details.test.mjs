import assert from "node:assert/strict";
import test from "node:test";
import {parseMemberPayload,uppercaseJerseyName} from "../src/lib/club-members.ts";
const base={nickname:"unchanged",membership_type:"ordinary",club_role:"member",lineup_enabled:true,is_active:true};
test("explicit private updates, direct-save normalization, legacy omission and identity isolation",()=>{
  const stored={};
  const save=fields=>{const r=parseMemberPayload({...base,...fields});assert(r.ok);Object.assign(stored,r.payload);};
  save({contact_email:"  Fixture@example.test ",jersey_name:"  สมชาย r.preecha  B-c  "});
  assert.equal(stored.contact_email,"Fixture@example.test");assert.equal(stored.jersey_name,"สมชาย R.PREECHA  B-C");
  save({});save({jersey_name:undefined,contact_email:undefined});
  assert.equal(stored.jersey_name,"สมชาย R.PREECHA  B-C");assert.equal(stored.contact_email,"Fixture@example.test");
  save({jersey_name:"Akadet",contact_email:"changed@example.test",email:"ignored@example.test",login_enabled:true});
  assert.equal(stored.jersey_name,"AKADET");assert.equal(stored.nickname,"unchanged");assert.equal(stored.email,undefined);
  assert.equal(stored.login_enabled,undefined);assert.equal(stored.shirt_number,null);
  save({jersey_name:"  ",contact_email:" "});assert.equal(stored.jersey_name,null);assert.equal(stored.contact_email,null);
  save({jersey_name:null,contact_email:null});assert.equal(stored.jersey_name,null);
});
test("validate printable text and length after casing, email syntax, never change other scripts",()=>{
  assert.equal(uppercaseJerseyName("à.ß-ทดสอบ α"),"À.SS-ทดสอบ α");
  for(const fields of [{jersey_name:"ß".repeat(21)},{jersey_name:"a\nb"},{jersey_name:"bad\u007f"},{jersey_name:2},
    {contact_email:"not mail"},{contact_email:"a@x.test,b@y.test"},{contact_email:"\nfoo@abc.test"},{contact_email:true}])
    assert.equal(parseMemberPayload({...base,...fields}).ok,false);
  assert(parseMemberPayload({...base,jersey_name:"ß".repeat(20)}).ok);
});
