import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const sql=name=>readFileSync(new URL("../../supabase/migrations/"+name,import.meta.url),"utf8");
const migration=sql("20261213034640_member_canceled_enrollment_recovery.sql");
const definition=(source,name)=>source.match(new RegExp("create (?:or replace )?function "+name.replaceAll(".","\\.")+"\\([\\s\\S]*?\\$\\$;","i"))[0].replace("or replace ","");

test("subsequent edits retain every original evidence check except the exact sealed-predecessor predicate",()=>{
  const v12=sql("20261205160000_member_access_enrollment_revision.sql");
  const v14=sql("20261207124424_member_used_email_replacement.sql");
  const first="public.club_access_retire_unused",second="ksw_access.single_email_owner";
  assert.equal(definition(migration,first).replace("\n      and not ksw_access.parked_predecessor(a.user_id,uid,original)",""),definition(v12,first));
  assert.equal(definition(migration,second).replace("(user_id=uid or email=address)\n    and not ksw_access.parked_predecessor(user_id,uid,address)","user_id=uid or email=address"),definition(v14,second));
});
test("migration does not rewrite provider records or historical grants on installation",()=>{
  assert.doesNotMatch(migration,/\b(?:update|insert into|delete from)\s+auth\./i);
  assert.doesNotMatch(migration,/\bdelete from public\.club_access_grants\b/i);
  assert.match(migration,/where retired_auth_id=uid\)/);
});
