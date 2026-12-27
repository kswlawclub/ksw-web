import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";


// Invoked only from the disposable loopback fixture. No hosted data or credentials.
export async function verifyActivities({sql,get,base,member,admin,a,b,fixture,until,token,manageAccess}) {
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(fixture,"http://127.0.0.1:49517");
  const rpc=(name,args,role="service_role")=>fetch(fixture+"/rest/v1/rpc/"+name,{method:"POST",
    headers:{authorization:"Bearer "+token(role),"content-type":"application/json"},body:JSON.stringify(args)});
  const apply=file=>sql(readFileSync(file,"utf8"));
  const random=randomUUID();
  const route=id=>"/member/activities/"+id;
  const path="/admin/activities";
  const post=(url,cookie,data,extra={})=>fetch(base+url,{method:"POST",redirect:"manual",
    headers:{cookie,origin:base,"x-ksw-activity":"1",...extra},body:new URLSearchParams(data)});
  const command=(data,cookie=admin)=>post(path+"/command",cookie,data);
  const digest=cookie=>createHash("sha256").update(cookie.split("=")[1]).digest("hex");
  const stamp=(id,v,cookie=a)=>createHmac("sha256",digest(cookie)).update("activity:"+id+":"+v).digest("hex");
  const answer=(id,version,choice,cookie=a,patch={},headers={})=>post("/api"+route(id),cookie,
    {choice,version,stamp:stamp(id,version,cookie||a),...patch},headers);
  for(const name of ["20261227000200_member_hub_subject","20261227000300_member_email_intake",
    "20261227000400_fix_member_email_intake_counter","20261227000500_member_intake_decisions"])
    apply("supabase/migrations/"+name+".sql");
  sql(`create table public.guard_test(n int);
    create function public.guard_probe() returns void language plpgsql security definer set search_path='' as $$
    begin update public.guard_test set n=0; end $$; notify pgrst,'reload schema'`);
  await until(async()=> (await rpc("club_intake_status",{})).ok,"intake status");
  const negative=await rpc("guard_probe",{});
  assert.equal(negative.status,400);
  assert.equal((await negative.json()).code,"21000","must match authenticator safeupdate");
  const baseline=()=>sql(`select md5(string_agg(pg_get_functiondef(oid)||proacl::text,'' order by oid))
    from pg_proc where proname ~ '^club_(access_|hub_|intake_)';
    select md5(jsonb_agg(to_jsonb(g) order by id)::text) from club_access_grants g`);
  const before=baseline();
  apply("supabase/migrations/20261227000600_member_activity_center.sql");
  assert.equal(before,baseline());
  const check=()=>assert.equal(apply("scripts/sql/verify_member_activity_center.sql"),"t|[]");
  check();
  assert.equal(apply("scripts/sql/verify_member_hub_subject.sql"),"t");
  assert.equal(apply("scripts/sql/verify_member_intake_decisions.sql"),"t");
  assert.equal(apply("scripts/sql/verify_member_email_intake_counter.sql"),"fixed|t|t|t");
  sql("notify pgrst,'reload schema'");
  await until(async()=> (await rpc("club_activity_admin_list",{})).ok,"activity grants");
  for(const role of ["anon","authenticated"]) {
    for(const [name,data] of Object.entries({admin_list:{},member:{p_digest:digest(a),p_id:null},
      answer:{p_digest:digest(a),p_id:random,p_choice:"join",p_version:0},
      manage:{p_id:random,p_version:1,p_operation:"publish"}})){
      assert.ok([401,403,404].includes((await rpc("club_activity_"+name,data,role)).status));
    }
  }
  process.env.KSW_MEMBER_HUB_ENABLED="true";
  assert.equal((await get(route(random),a)).status,404);
  assert.equal((await get(path,admin)).status,404);
  assert.equal((await answer(random,0,"join")).status,404);
  process.env.KSW_ACTIVITY_CENTER_ENABLED="true";
  console.log("PASS real authenticator negative control 21000, exact migration + verifiers, grants, disabled routes");
  const start="2032-08-21T19:00",cutoff="2032-08-20T20:00";
  const draft={op:"create",version:0,id:random,title:"ซ้อมเย็นวันเสาร์",venue:"สนามฝึกซ้อม",note:"",kind:"ordinary",year:"",start,cutoff};
  for(const cookie of ["",a,b]){
    assert.equal((await get(path,cookie)).status,307);
    assert.equal((await command(draft,cookie)).status,403);
  }
  for(const diff of [{year:2571},{kind:"formal"},{cutoff:"2032-08-22T10:00"},{start:"2032-02-31T14:00"},
    {title:"a".repeat(101)},{member},{op:"delete"}])assert.equal((await command({...draft,...diff})).status,400);
  assert.equal((await post(path+"/command",admin,draft,{origin:"https://example.invalid"})).status,403);
  assert.equal((await command(draft)).status,200);
  assert.equal((await command(draft)).status,409);
  assert.equal((await get(route(random),a)).status,404);
  assert.equal((await answer(random,0,"join")).status,409);
  assert.equal((await command({op:"summary",id:random})).status,409);
  const publish={op:"publish",id:random,version:1};
  assert.equal((await command(publish)).status,200);
  assert.equal((await command({...draft,op:"edit",version:2})).status,409);
  for(const cookie of ["",admin,b]){
    const guest=await get(route(random),cookie);
    assert.equal(guest.status,307);
    assert.match(guest.headers.get("cache-control"),/no-store/);
    assert.match(guest.headers.get("x-robots-tag"),/noindex/);
    assert.equal(new URL(guest.headers.get("location"),base).search,cookie===b?"?step=hub-unavailable":"?step=activity&id="+random);
    assert.ok([403,409].includes((await answer(random,0,"join",cookie)).status));
  }
  for(const target of ["//example.invalid",random+"&next=evil",random+"&id="+random,random.toUpperCase()]){
    const res=await get("/member?step=activity&id="+target);
    assert.equal(new URL(res.headers.get("location"),base).search,"?step=hub-unavailable");
  }
  assert.equal((await get(route(random)+"/nested",a)).status,404);
  assert.equal((await get("/api"+route(random),a)).status,405);
  assert.equal((await get(route(random),a,{purpose:"prefetch"})).status,204);
  assert.equal((await get(route(random),"",{"user-agent":"Line-Poker/1.0"})).status,307);
  const seen=await get(route(random),a);
  assert.match(seen.headers.get("cache-control"),/no-store/);
  assert.doesNotMatch(await seen.text(),new RegExp(member+"|birth_year_be|finance_read|@example.invalid"));
  assert.equal((await answer(random,0,"join",a,{member})).status,400);
  assert.equal((await answer(random,0,"join",a,{stamp:stamp(random,0,b)})).status,409);
  for(const origin of ["","https://example.invalid"]) assert.equal((await answer(random,0,"join",a,{},{origin})).status,403);
  assert.equal((await answer(random,0,"maybe")).status,400);
  const count=()=>sql(`select count(*) from ksw_access.activity_responses where activity_id='${random}'`);
  const report=()=>JSON.parse(sql(`select e from jsonb_array_elements(club_activity_admin_list()) e where e->>'id'='${random}'`));
  const waiting=report().unanswered;
  assert.ok(waiting>0);
  assert.equal(count(),"0");
  const concurrent=await Promise.all(Array.from({length:5},()=>answer(random,0,"join")));
  for(const res of concurrent){
    assert.equal(res.status,200);
    const {event}=await res.json();
    assert.deepEqual(event.mine,{choice:"join",version:1});
    assert.equal(event.groups.length,1);
    assert.equal(event.groups[0].band,null);
    assert.equal(event.joined,1);
    assert.equal(event.unanswered,undefined);
    assert.equal(event.declined,undefined);
  }
  assert.equal(count(),"1");
  assert.equal((await answer(random,0,"decline")).status,409);
  const decline=await answer(random,1,"decline");
  assert.equal((await decline.json()).event.joined,0);
  assert.equal(report().unanswered,waiting-1);
  assert.equal(report().declined,1);
  assert.equal((await answer(random,2,"join")).status,200);
  assert.equal(report().declined,0);
  assert.equal(report().unanswered,waiting-1);
  assert.equal(sql(`select count(*) from ksw_access.activity_log where actor='member' and activity_id='${random}'`),"3");
  const race=randomUUID();
  assert.equal((await command({...draft,id:race})).status,200);
  assert.equal((await command({...publish,id:race})).status,200);
  const opposing=await Promise.all(["join","decline"].map(next=>answer(race,0,next)));
  assert.deepEqual(opposing.map(r=>r.status).sort(),[200,409]);
  const close=id=>command({op:"close",id,version:2});
  const closed=await Promise.all([close(random),answer(random,3,"decline")]);
  assert.equal(closed[0].status,200);
  assert.ok([200,409].includes(closed[1].status));
  assert.equal(sql(`select version from ksw_access.activity_responses where activity_id='${random}'`),closed[1].ok?"4":"3");
  assert.equal((await command({...publish,version:3})).status,409);
  assert.equal((await answer(random,4,"join")).status,409);
  assert.match(await (await get(route(random),a)).text(),/ปิดรับแล้ว/);
  sql(`update ksw_access.activities set cutoff=clock_timestamp()-interval '1 second' where id='${race}'`);
  assert.equal((await answer(race,1,"join")).status,409);
  assert.match(await (await get(route(race),a)).text(),/ปิดรับแล้ว/);
  console.log("PASS OTP-session, admin, guest/viewer, draft, GET, hostile targets, origin, actor, retry, choice/close race, DB cutoff");
  const {verifyActivityBrowser}=await import("./activity-browser.mjs");
  await verifyActivityBrowser({sql,base,admin,fixture,until,manageAccess,member,a});
  check();
  const revoked=randomUUID();
  assert.equal((await command({...draft,id:revoked})).status,200);
  assert.equal((await command({...publish,id:revoked})).status,200);
  for(const [key,off,on] of [
    ["member","update club_members set is_active=false","update club_members set is_active=true"],
    ["session","update ksw_access.sessions set expires_at=now()","update ksw_access.sessions set expires_at=now()+interval '1 hour'"]
  ]){
    const condition=key==="member"?" where id='"+member+"'":" where digest='"+digest(a)+"'";
    sql(off+condition);
    assert.equal((await answer(revoked,0,"join")).status,409);
    sql(on+condition);
  }
  const grant=JSON.parse(sql(`select json_build_object('id',id,'email',email,'revision',revision)
    from club_access_grants where member_id='${member}'`));
  const [revocation,submission]=await Promise.all([manageAccess({...grant,level:"none"}),answer(revoked,0,"join")]);
  assert.ok(revocation.ok);
  assert.equal(sql(`select count(*) from ksw_access.activity_responses where activity_id='${revoked}'`),submission.ok?"1":"0");
  assert.equal((await answer(revoked,1,"decline")).status,409);
  assert.equal((await get(route(revoked),a)).status,307);
  assert.equal(sql("select count(*) from history_calls"),"0");
  console.log("PASS inactive, expired session, revocation race, stale return and no Finance reads");
}
