// Synthetic PostgreSQL + GoTrue only, called from the loopback intake fixture.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

export async function installDecisions({sql,direct,until}) {
  const person=randomUUID();
  sql(`insert into club_members(id,nickname,is_active) values ('${person}','ตัวอย่าง เดิม',true);
    insert into ksw_access.email_requests(member_id,email,state,reviewed_at)
      select '${person}','legacy-'||s||'@example.invalid',s,now()
      from unnest(array['reviewed','rejected','completed']) s`);
  const snapshot=()=>sql(`select jsonb_agg(to_jsonb(r)-'review_kind' order by id) from ksw_access.email_requests r;
    select to_jsonb(i) from ksw_access.email_intake i;
    select pg_get_functiondef('club_intake_submit(uuid,uuid,text)'::regprocedure);
    select oid,proacl from pg_proc where proname in ('club_intake_review','club_intake_inbox','intake_conflict') order by oid`);
  const before=snapshot();
  sql(readFileSync("supabase/migrations/20261227000500_member_intake_decisions.sql","utf8"));
  assert.equal(snapshot(),before);
  assert.equal(sql(readFileSync("scripts/sql/verify_member_intake_decisions.sql","utf8")),"t");
  assert.equal(sql(readFileSync("scripts/sql/verify_member_email_intake_counter.sql","utf8")),"fixed|t|t|t");
  assert.equal(sql("select count(review_kind) from ksw_access.email_requests"),"0");
  sql("notify pgrst,'reload schema'");
  const probe=role=>direct(role,"rpc/club_intake_acknowledge",{
    p_id:randomUUID(),p_revision:randomUUID(),p_grant:randomUUID(),p_grant_revision:randomUUID()
  });
  await until(async()=> (await probe("service_role")).ok,"acknowledgement RPC");
  for(const role of ["anon","authenticated"])assert.ok([401,403,404].includes((await probe(role)).status));
  console.log("PASS migration, ACL, historical rows, collection state and unchanged #161 submission");
}

export async function verifyDecisions({sql,manageAccess,gate,received,pair,direct}) {
  const revision=gate();
  const create=async(name,level)=>{
    const target=randomUUID(),email=name+"@example.invalid";
    sql(`insert into club_members(id,nickname,is_active) values('${target}','Synthetic',true)`);
    if(level)assert.ok((await manageAccess({target,email,verified:"on",level})).ok);
    await received(pair(revision,target,email));
    return JSON.parse(sql(`select json_build_object('requestId',id,'requestRevision',revision,'target',member_id,'email',email)
      from ksw_access.email_requests where email='${email}'`));
  };
  const grant=r=>JSON.parse(sql(`select json_build_object('grantId',id,'grantRevision',revision)
    from club_access_grants where member_id='${r.target}'`));
  const decision=({requestId,requestRevision},binding)=>({requestId,requestRevision,...binding});
  const acknowledge=fields=>manageAccess(fields,"acknowledgeIntake");
  const enroll=(r,level)=>manageAccess({...r,level,verified:"on"},"enrollFromIntake");
  const conflict=r=>sql(`select conflict from club_intake_inbox() where id='${r.requestId}'`);
  const state=r=>sql(`select state,review_kind from ksw_access.email_requests where id='${r.requestId}'`);
  const registry=()=>sql(`select jsonb_agg(to_jsonb(g) order by id) from club_access_grants g;
    select jsonb_agg(id order by id) from auth.users`);
  assert.equal(sql("select state,review_kind from ksw_access.email_requests where email='existing@example.invalid'"),"reviewed|acknowledged");
  const r=await create("known-finance","finance");
  assert.equal(conflict(r),"matched");
  const stale=decision(r,grant(r));
  for(const level of ["member","finance"]){
    const {grantId:id,grantRevision:revision}=grant(r);
    assert.ok((await manageAccess({id,revision,email:r.email,level})).ok);
  }
  const current=decision(r,grant(r)),before=registry();
  await manageAccess(current,"acknowledgeIntake","");
  for(const attempt of [stale,{...current,grantId:randomUUID()},{...current,requestRevision:randomUUID()},{...current,level:"member"}])
    assert.equal((await acknowledge(attempt)).ok,false);
  assert.equal((await enroll(r,"member")).ok,false);
  const results=await Promise.all([acknowledge(current),acknowledge(current)]);
  assert.equal(results.filter(v=>v.ok).length,1);
  assert.equal((await acknowledge(current)).ok,false);
  assert.equal(state(r),"reviewed|acknowledged");
  assert.equal(sql("select count(*) from club_intake_inbox() where state='pending'"),"0");
  assert.equal(registry(),before);
  console.log("PASS exact Finance login, grant/request revision checks, concurrent acknowledgement, no rights or account change");

  const blocked=async(item,reason)=>{
    assert.equal(conflict(item),reason);
    const original=registry();
    assert.equal((await acknowledge(decision(item,grant(item)))).ok,false);
    assert.equal((await enroll(item,"finance")).ok,false);
    assert.equal(state(item),"pending|");
    assert.equal(registry(),original);
  };
  await blocked(await create("disabled","none"),"disabled");
  const orphan=await create("unbound");
  sql(`insert into club_access_grants(member_id,email) values ('${orphan.target}','${orphan.email}')`);
  await blocked(orphan,"unbound");
  const uncertain=await create("uncertain","member");
  sql(`update ksw_access.identity_addresses set ambiguous=true where email='${uncertain.email}'`);
  await blocked(uncertain,"history");
  const contended=await create("contended","finance");
  await received(pair(revision,contended.target,"alternative@example.invalid"));
  await blocked(contended,"competing");
  sql(`update club_members set is_active=false where id='${contended.target}'`);
  await blocked(contended,"inactive");

  const wrong=await create("wrong-level");
  const review=async(p_action,p_revision)=>{
    const res=await direct("service_role","rpc/club_intake_review",{p_id:wrong.requestId,p_revision,p_action,
      p_member:wrong.target,p_email:wrong.email});
    assert.ok(res.ok);
    return res.json();
  };
  const [taken]=await review("take_finance",wrong.requestRevision);
  assert.ok((await manageAccess({target:wrong.target,email:wrong.email,level:"member",verified:"on"})).ok);
  for(const action of ["complete","complete_finance"])assert.deepEqual(await review(action,taken.revision),[]);
  assert.equal(state(wrong),"reviewed|finance");
  const race=await create("double-submit");
  await manageAccess({...race,level:"finance",verified:"on"},"enrollFromIntake","");
  assert.equal(state(race),"pending|");
  const forged=new FormData();
  for(const [k,v] of Object.entries({...race,level:"member",verified:"on"}))forged.set(k,v);
  forged.append("level","finance");
  assert.equal((await manageAccess(forged,"enrollFromIntake")).ok,false);
  assert.equal((await enroll({...race,source:randomUUID()},"finance")).ok,false);
  const outcomes=await Promise.all(["member","finance"].map(level=>enroll(race,level)));
  assert.equal(outcomes.filter(v=>v.ok).length,1);
  const finance=outcomes[1].ok;
  assert.equal(state(race),finance?"completed|finance":"completed|member");
  assert.equal(sql(`select finance_read from ksw_access.eligible where member_id='${race.target}'`),finance?"t":"f");
  console.log("PASS disabled, unbound, ambiguous, competing, inactive, wrong level, duplicate fields and concurrent enrollment");
}
