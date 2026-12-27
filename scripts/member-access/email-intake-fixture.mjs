// Disposable loopback-only stack created and released by integration.test.mjs.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import htmlParser from "next/dist/compiled/node-html-parser/index.js";
import { verifyIntakeBrowser } from "./email-intake-browser.mjs";
import { verifyIntakeHotfix } from "./email-intake-safeupdate.mjs";
import { installDecisions, verifyDecisions } from "./email-intake-decisions.mjs";

const form="/email", legacy="/member/email-registration", api="/api/member/email-registration";
const access="/admin/members/access";
const read=path=>readFileSync(path,"utf8");
const privateResponse=r=>{
  assert.match(r.headers.get("cache-control")??"",/private.*no-store/);
  assert.match(r.headers.get("x-robots-tag")??"",/noindex/);
};
export async function verifyIntake({sql,member,get,base,fixture,admin,until,token,manageAccess}) {
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(fixture,"http://127.0.0.1:49517");
  const active=randomUUID(),second=randomUUID(),inactive=randomUUID(),taken=randomUUID();
  const census=()=>sql("select count(*) from auth.users;select count(*) from public.club_access_grants");
  const rows=()=>sql("select count(*) from ksw_access.email_requests");
  const gate=()=>sql("select revision from public.club_intake_status()");
  const revisionOf=id=>sql("select revision from ksw_access.email_requests where id='"+id+"'");
  const address="example.one@example.invalid";
  const pair=(revision,person=member,email=address)=>({revision,member:person,email});
  const post=(fields,extra={},query="")=>fetch(base+api+query,{method:"POST",redirect:"manual",
    headers:{origin:base,"x-ksw-intake":"1",...extra},body:new URLSearchParams(fields)});
  const received=async fields=>{
    const r=await post(fields);
    assert.equal(r.status,202); privateResponse(r);
    assert.equal(await r.text(),"");
  };
  sql(read("supabase/migrations/20261227000200_member_hub_subject.sql"));
  sql(read("supabase/migrations/20261227000300_member_email_intake.sql"));
  assert.equal(sql(read("scripts/sql/verify_member_email_intake.sql")),"t");
  sql(`update club_members set nickname='ตัวอย่าง หนึ่ง',phone='PRIVATE_PHONE',first_name='PRIVATE_NAME' where id='${member}';
    insert into club_members(id,nickname,is_active) values ('${active}','ตัวอย่าง สอง',true),
    ('${second}','ตัวอย่าง สาม',true),('${inactive}','PRIVATE_INACTIVE',false),('${taken}','ตัวอย่าง สี่',true);
    grant select(id,nickname,is_active,membership_type) on club_members to anon;
    notify pgrst,'reload schema'`);
  const direct=(role,path,body)=>fetch(fixture+"/rest/v1/"+path,{method:body?"POST":"GET",
    headers:{authorization:"Bearer "+token(role),"content-type":"application/json"},body:body&&JSON.stringify(body)});
  await until(async()=> (await direct("service_role","rpc/club_intake_status",{})).ok,"service RPC");
  for(const role of ["anon","authenticated"]) {
    for(const call of ["club_intake_status","club_intake_inbox","club_intake_submit","club_intake_review","club_intake_switch"]){
      const params={club_intake_submit:{p_revision:gate(),p_member:member,p_email:address},
        club_intake_review:{p_id:randomUUID(),p_revision:randomUUID(),p_action:"reviewed"},
        club_intake_switch:{p_revision:gate(),p_open:true}};
      assert.ok([401,403,404].includes((await direct(role,"rpc/"+call,params[call]??{})).status));
    }
    assert.equal((await direct(role,"email_requests")).ok,false);
  }
  assert.equal((await get("/member")).status,200);
  for(const [route,target] of [["/club-finance","/member"],["/lineup-builder","/member?step=tactical"],
    ["/member/hub","/member?step=hub-unavailable"]]){
    const r=await get(route);
    assert.equal(r.status,307);
    assert.equal(new URL(r.headers.get("location"),base).href,base+target);
    privateResponse(r);
  }
  process.env.KSW_MEMBER_HUB_ENABLED="true";
  async function checkPages(open) {
    for(const path of [form,legacy]) {
      const headResponse=await fetch(base+path,{method:"HEAD",redirect:"manual"});
      assert.equal(headResponse.status,200);
      privateResponse(headResponse);
      for(const agent of ["Line-Poker/1.0","Mozilla/5.0"]) {
        const page=await get(path,"",{"user-agent":agent});
        assert.equal(page.status,200);
        privateResponse(page);
        const html=await page.text();
        const head=htmlParser.parse(html).querySelector("head");
        const meta=key=>head.querySelector(`meta[${key.startsWith("og:")?"property":"name"}="${key}"]`)?.getAttribute("content");
        assert.equal(meta("og:url"),"https://kswlawyersclub.com/email");
        assert.equal(head.querySelector('link[rel="canonical"]').getAttribute("href"),meta("og:url"));
        assert.equal(meta("og:image"),"https://kswlawyersclub.com/share/ksw-home-v1.jpg");
        assert.equal(meta("twitter:image"),meta("og:image"));
        assert.equal(meta("twitter:card"),"summary_large_image");
        assert.equal(meta("referrer"),"no-referrer");
        assert.match(meta("robots"),/noindex.*nofollow/);
        assert.doesNotMatch(head.toString(),/PRIVATE_|ตัวอย่าง|example\.invalid|ปิดรับแจ้งอีเมล/);
        assert.ok(!head.toString().includes(member));
        assert.equal(html.includes('id="mailbox"'),open);
        if(!open) {
          assert.match(html,/ปิดรับแจ้งอีเมล/);
          assert.ok(!html.includes(member));
        }
      }
    }
  }
  await checkPages(false);
  assert.equal((await post(pair(gate()))).status,410);
  process.env.KSW_EMAIL_INTAKE_ENABLED="true";
  await checkPages(false);
  assert.equal((await post(pair(gate()))).status,410);
  assert.equal(sql("select club_intake_switch('"+gate()+"',true)"),"t");
  const rev=gate();
  await checkPages(true);
  assert.equal(sql("select club_intake_switch('"+randomUUID()+"',false)"),"f");
  assert.equal(new URL((await get("/member/hub")).headers.get("location"),base).search,"?step=hub");
  for(const headers of [{origin:"https://example.invalid"},{origin:""},{origin:"null"},{"x-ksw-intake":""},{"sec-fetch-site":"cross-site"}])
    assert.equal((await post(pair(rev),headers)).status,403);
  for(const bad of [{...pair(rev),role:"finance"},pair(rev,"viewer"),pair(rev,member,"bad"),pair(rev,member,"x".repeat(251)+"@x.co")])
    assert.equal((await post(bad)).status,400);
  assert.equal((await post(pair(rev,member,"x".repeat(1025)))).status,413);
  assert.equal((await post(pair(rev),{},"?probe=1")).status,400);
  assert.equal((await get(api)).status,405);
  for(const path of [form,legacy]) {
    for(const method of ["POST","PUT","DELETE","OPTIONS"]) {
      const denied=await fetch(base+path,{method,redirect:"manual"});
      assert.equal(denied.status,405);
      assert.equal(denied.headers.get("allow"),"GET, HEAD");
      privateResponse(denied);
    }
    assert.equal((await get(path+"/other")).status,404);
  }
  for(const path of ["/emails","/api/email","/member/email",api+"/other"]) {
    assert.equal((await get(path)).status,404);
  }
  const before=census();
  const checkSubmission = await verifyIntakeHotfix({base,form,legacy,api,sql,direct,rev,member,address});
  await received(pair(rev,inactive));
  await received(pair(rev,randomUUID()));
  assert.equal(rows(),"0");
  await checkSubmission();
  await Promise.all(Array.from({length:8},()=>received(pair(rev,member,"  EXAMPLE.ONE@EXAMPLE.INVALID "))));
  assert.equal(rows(),"1");
  assert.equal(sql("select email from ksw_access.email_requests"),address);
  assert.equal(census(),before);
  const requestId=sql("select id from ksw_access.email_requests");
  await installDecisions({sql,direct,until});
  const fields={requestId,requestRevision:revisionOf(requestId),target:member,email:address,level:"member",verified:"on"};
  const enroll=extras=>manageAccess({...fields,...extras},"enrollFromIntake");
  for(const change of [{level:"admin"},{level:"none"},{verified:""},{target:second},{email:"other@example.invalid"},{requestRevision:randomUUID()}])
    assert.equal((await enroll(change)).ok,false);
  assert.equal(census(),before);
  for(const headers of [{},{RSC:"1"},{RSC:"1","Next-Router-Prefetch":"1"}]) {
    for(const path of [form,legacy]) {
      const r=await get(path,"",headers);
      privateResponse(r);
      const body=await r.text();
      assert.equal(r.status,200);
      assert.doesNotMatch(body,/PRIVATE_|example\.invalid|login_enabled|finance_read|club_access_grants|requestRevision/);
      assert.ok(!body.includes(requestId) && !body.includes(inactive));
    }
    const denied=await get(access,"",headers);
    assert.equal(denied.status,307);
    assert.ok(!(await denied.text()).includes(address));
  }
  console.log("PASS closed, service-only ACL, request shape/origin, concurrency and public projection");
  await verifyIntakeBrowser({base,admin,form,legacy,access,sql,gate,member,active,until,rev,post,pair,manageAccess,received});
  assert.equal(sql("select state from ksw_access.email_requests where id='"+requestId+"'"),"completed");
  assert.equal(sql("select count(*) from ksw_access.eligible where member_id='"+member+"' and not finance_read"),"1");
  assert.equal((await enroll({})).ok,false);
  await verifyDecisions({sql,manageAccess,gate,received,pair,direct});
  const after=census(),next=gate();
  await received(pair(next,member,"attempt@example.invalid"));
  assert.equal(sql("select conflict from club_intake_inbox() where member_id='"+member+"' and state='pending'"),"different");
  await received(pair(next,taken,address));
  assert.equal(sql("select conflict from club_intake_inbox() where member_id='"+taken+"'"),"history");
  const takenId=sql("select id from club_intake_inbox() where member_id='"+taken+"'");
  assert.equal((await enroll({requestId:takenId,requestRevision:revisionOf(takenId),target:taken})).ok,false);
  const shared="conflict@example.invalid";
  await received(pair(next,second,shared));
  await received(pair(next,active,shared));
  assert.equal(sql("select count(*) from club_intake_inbox() where conflict='competing' and state='pending' and email='"+shared+"'"),"2");
  const conflictId=sql("select id from club_intake_inbox() where member_id='"+second+"'");
  const stale=revisionOf(conflictId);
  assert.equal((await enroll({target:second,email:shared,requestId:conflictId,requestRevision:stale})).ok,false);
  assert.ok(sql("select revision from club_intake_review('"+conflictId+"','"+stale+"','rejected')"));
  assert.equal(sql("select revision from club_intake_review('"+conflictId+"','"+stale+"','reviewed')"),"");
  await received(pair(next,second,shared));
  assert.equal(sql("select state from ksw_access.email_requests where id='"+conflictId+"'"),"rejected");
  assert.equal(census(),after);
  const ids=Array.from({length:6},()=>randomUUID());
  for (const id of ids) sql("insert into club_members(id,nickname,is_active) values('"+id+"','Synthetic',true)");
  const n=Number(rows());
  await Promise.all(ids.map((id,i)=>received(pair(next,ids[0],"quota"+i+"@example.invalid"))));
  await Promise.all(ids.slice(1).map(id=>received(pair(next,id,"limited@example.invalid"))));
  assert.equal(Number(rows()),n+6,"both member and address limits");
  sql("update ksw_access.email_intake set attempts=180,window_start=now() where singleton");
  await received(pair(next,ids[5],"later@example.invalid"));
  assert.equal(Number(rows()),n+6);
  sql("update ksw_access.email_intake set window_start=now()-interval '6 minutes' where singleton");
  await received(pair(next,ids[5],"later@example.invalid"));
  assert.equal(Number(rows()),n+7);
  assert.equal(sql("select attempts from ksw_access.email_intake"),"1","rolling counter reset");
  await Promise.all(Array.from({length:8},()=>received(pair(next,ids[5],"fresh@example.invalid"))));
  assert.equal(Number(rows()),n+8,"concurrent first submissions insert only once");
  assert.equal(sql("select attempts from ksw_access.email_intake"),"9","each submission increments once");
  assert.equal(census(),after);
  const partial=randomUUID(),failedEmail="provider-failure@example.invalid";
  sql("insert into club_members(id,nickname,is_active) values('"+partial+"','Synthetic partial',true)");
  await received(pair(next,partial,failedEmail));
  const failedId=sql("select id from club_intake_inbox() where member_id='"+partial+"'");
  const failed={target:partial,email:failedEmail,requestId:failedId,requestRevision:revisionOf(failedId)};
  const outcomes=await Promise.all([enroll(failed),enroll(failed)]);
  assert.deepEqual(outcomes.map(o=>o.message).sort(),["intake.partial","intake.stale"]);
  assert.ok(outcomes.every(o=>!o.ok));
  assert.equal(sql("select state from ksw_access.email_requests where id='"+failedId+"'"),"reviewed");
  assert.equal(sql("select count(*) from public.club_access_grants where member_id='"+partial+"' and user_id is null and not login_enabled and not finance_read"),"1");
  assert.equal(sql("select count(*) from auth.users where email='"+failedEmail+"'"),"0");
  assert.equal(sql("select revision from club_intake_review('"+failedId+"','"+revisionOf(failedId)+"','complete')"),"");
  const prior=randomUUID(),old="cancelled@example.invalid";
  sql("insert into club_members(id,nickname,is_active) values('"+prior+"','Synthetic recovery',true)");
  assert.equal((await manageAccess({target:prior,email:old,level:"none",verified:"on"})).ok,true);
  const previous=JSON.parse(sql("select json_build_object('id',id,'revision',revision) from club_access_grants where member_id='"+prior+"'"));
  assert.equal((await manageAccess(previous,"cancelAccess")).ok,true);
  await received(pair(next,prior,old));
  const priorId=sql("select id from club_intake_inbox() where member_id='"+prior+"' and conflict='history'");
  assert.ok(priorId);
  assert.equal((await enroll({target:prior,email:old,requestId:priorId,requestRevision:revisionOf(priorId)})).ok,false);
  assert.equal(sql("select count(*) from club_access_grants where member_id='"+prior+"'"),"0");
  assert.equal(sql("select count(*) from ksw_access.canceled_recoveries"),"0");
  const restore={target:prior,email:old,level:"none",verified:"on"};
  const offer=await manageAccess(restore);
  assert.ok(!offer.ok && offer.recovery);
  assert.ok((await manageAccess({...restore,source:offer.recovery.id,
    sourceRevision:offer.recovery.revision},"recoverCanceledAccess")).ok);
  assert.equal(sql(`select count(*) from club_access_grants where member_id='${prior}'
    and user_id is not null and not login_enabled and not finance_read`),"1");
  assert.equal(sql(`select state,conflict from club_intake_inbox() where id='${priorId}'`),"pending|history");
  assert.equal(sql("select count(*) from history_calls"),"0");
  // Exercise aggregate limits last, with a fresh target below both short quotas.
  const target=randomUUID();
  sql(`insert into club_members(id,nickname,is_active) values ('${target}','Synthetic',true);
    insert into ksw_access.email_requests(member_id,email)
      select '${ids[0]}','daily'||i||'@example.invalid' from generate_series(1,160-(select count(*) from ksw_access.email_requests)) i`);
  assert.equal(rows(),"160");
  await received(pair(next,target,"daily-cap@example.invalid"));
  assert.equal(rows(),"160","24-hour limit");
  sql(`update ksw_access.email_requests set created_at=now()-interval '25 hours' where member_id='${ids[0]}';
    insert into ksw_access.email_requests(member_id,email,created_at)
      select '${ids[0]}','older'||i||'@example.invalid',now()-interval '25 hours' from generate_series(1,340) i`);
  assert.equal(rows(),"500");
  await received(pair(next,target,"total-cap@example.invalid"));
  assert.equal(rows(),"500","retained request limit");
  assert.equal((await (await fetch(fixture+"/mail/api/v1/messages")).json()).total,0);
  console.log("PASS no mail, stale decisions, conflicts, partial reservation, canceled history, bounded quotas");
}
