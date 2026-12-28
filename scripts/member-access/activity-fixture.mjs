import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";


// Invoked only from the disposable loopback fixture. No hosted data or credentials.
export async function verifyActivities({sql,get,base,member,admin,a,b,fixture,until,token,manageAccess,authLogin}) {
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
  const stamp=(id,v,cookie=a,revision=2)=>createHmac("sha256",digest(cookie)).update("activity:"+id+":"+v+":"+revision).digest("hex");
  const answer=(id,version,choice,cookie=a,patch={},headers={})=>post("/api"+route(id),cookie,
    {choice,version,revision:2,stamp:stamp(id,version,cookie||a),...patch},headers);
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
  const indexOnly=process.env.KSW_ACTIVITY_INDEX_ONLY==="1";
  if (indexOnly) {
    // With the Hub available but no activity reader yet, an outage must not
    // look like an empty list (or a disabled feature).
    process.env.KSW_MEMBER_HUB_ENABLED="true";
    process.env.KSW_ACTIVITY_CENTER_ENABLED="true";
    assert.match(await (await get("/member/hub",a)).text(),/ยังโหลดกิจกรรมไม่ได้/);
    assert.match(await (await get(path,admin)).text(),/โหลดกิจกรรมไม่ได้/);
    console.log("PASS unavailable activity readers are not empty lists");
  }
  const before=baseline();
  apply("supabase/migrations/20261227000600_member_activity_center.sql");
  assert.equal(before,baseline());
  assert.equal(apply("scripts/sql/verify_member_activity_center.sql"),"t|[]");
  sql("notify pgrst,'reload schema'");
  await until(async()=> (await rpc("club_activity_admin_list",{})).ok,"legacy API");
  if (indexOnly) {
    // Dedicated empty loopback catalog, before the legacy/upgrade scenarios seed it.
    for (const name of ["20261228000100_member_activity_refinements",
      "20261228034820_activity_multiday_deadline","20261228101500_member_first_access"])
      apply("supabase/migrations/"+name+".sql");
    sql("notify pgrst,'reload schema'");
    await until(async()=> (await rpc("club_activity_roster",{p_id:random,p_version:1})).ok,"index RPC");
    const {verifyActivityIndex}=await import("./activity-index-browser.mjs");
    return verifyActivityIndex({sql,base,admin,member,a});
  }
  const legacy = async (op, args) => {
    const res=await rpc("club_activity_"+op,args);
    assert.ok(res.ok,op+" "+res.status);
    return res.json();
  };
  const pilot=randomUUID(),formal=randomUUID(),archived=randomUUID(),oldDraft=randomUUID();
  const legacyDraft={p_version:0,p_operation:"create",p_note:"",p_title:"กิจกรรมเดิม",p_venue:"ออนไลน์",
    p_kind:"ordinary",p_cutoff:"2034-01-01T00:00Z",p_starts_at:"2034-01-02T00:00Z"};
  for (const p_id of [pilot,formal,archived,oldDraft]) {
    assert.equal(await legacy("manage",{...legacyDraft,p_id,...(p_id===formal?{p_kind:"formal",p_reference_be:2577}:{})}),1);
    if (p_id===oldDraft) continue;
    assert.equal(await legacy("manage",{p_id,p_operation:"publish",p_version:1}),2);
    assert.deepEqual(await legacy("answer",{p_digest:digest(a),p_id,p_version:0,p_choice:"join"}),{choice:"join",version:1});
  }
  const oldReply={p_id:pilot,p_digest:digest(a),p_choice:"decline",p_version:1};
  assert.equal((await legacy("answer",oldReply)).version,2);
  assert.equal(await legacy("manage",{p_id:archived,p_operation:"close",p_version:2}),3);
  const retained=()=>sql(`select jsonb_agg(to_jsonb(t)-'map_url'-'ends_at'-'edited_at'-'canceled_at' order by id) from ksw_access.activities t;
    select jsonb_agg(to_jsonb(r) order by activity_id) from ksw_access.activity_responses r;
    select jsonb_agg(to_jsonb(l) order by recorded_at) from ksw_access.activity_log l`);
  const history=retained();
  const migration="supabase/migrations/20261228000100_member_activity_refinements.sql";
  apply(migration);
  assert.equal(retained(),history);
  assert.equal(before,baseline());
  assert.equal(apply("scripts/sql/verify_member_activity_refinements.sql"),"t|[]");
  assert.throws(()=>apply(migration),/preflight failed/);
  await until(async()=> (await rpc("club_activity_roster",{p_id:pilot,p_version:2})).ok,"roster RPC");
  assert.deepEqual((await legacy("member",{p_id:pilot,p_digest:digest(a)})).mine,{choice:"decline",version:2});
  assert.equal((await legacy("answer",oldReply)).version,2);
  assert.equal(await legacy("manage",{...legacyDraft,p_id:oldDraft,p_operation:"edit",p_version:1}),2);
  assert.equal((await legacy("admin_list",{})).find(r=>r.id===archived).status,"closed");
  const managed={...legacyDraft,p_id:randomUUID(),p_ends_at:"2034-01-03T00:00Z",p_map_url:"https://maps.app.goo.gl/Test123"};
  for (const diff of [{p_ends_at:"infinity"},{p_ends_at:"2033-01-01T00:00Z"},{p_starts_at:"infinity"},
    {p_map_url:"https://maps.google.com.evil.invalid/?q=pin"},{p_map_url:"https://www.google.com/maps?url=bad"},
    {p_map_url:"https://maps.app.goo.gl@evil.invalid/Pin"},{p_map_url:"http://maps.app.goo.gl/Pin"}]) {
    const rejected=await rpc("club_activity_manage_v11",{...managed,...diff});
    assert.equal((await rejected.json()).code,"23514");
  }
  assert.equal(await legacy("manage_v11",managed),1);
  assert.equal(await legacy("manage",{...legacyDraft,p_id:managed.p_id,p_operation:"edit",p_version:1}),2);
  const compat=(await legacy("admin_list",{})).find(e=>e.id===managed.p_id);
  assert.equal(compat.map_url,managed.p_map_url);
  assert.equal(Date.parse(compat.ends_at),Date.parse(managed.p_ends_at));
  console.log("PASS pre-upgrade ordinary/formal/closed/draft, pilot receipts, guarded migration, extension retention and old RPCs");
  const saved={...managed,p_id:randomUUID(),p_starts_at:"2035-01-08T00:00Z",p_cutoff:"2035-01-08T00:00Z",p_ends_at:"2035-01-08T01:00Z"};
  assert.equal(await legacy("manage_v11",saved),1);
  assert.equal(await legacy("manage",{p_id:saved.p_id,p_operation:"publish",p_version:1}),2);
  assert.equal((await legacy("answer_v11",{...oldReply,p_id:saved.p_id,p_version:0,p_event_version:2})).version,1);
  const full=()=>[retained(),baseline(),sql(`select jsonb_agg(to_jsonb(t) order by id) from ksw_access.activities t;
    select oid,proowner,proacl from pg_proc where proname like 'club_activity_%' order by oid`)];
  const previous=full();
  const deadline="supabase/migrations/20261228034820_activity_multiday_deadline.sql";
  const check=()=>assert.equal(apply("scripts/sql/verify_activity_multiday_deadline.sql"),"t|[]");
  apply(deadline);
  check();
  assert.throws(()=>apply(deadline),/deadline preflight failed/);
  assert.deepEqual(full(),previous);
  // Existing clients can keep writing during a database-first rollout.
  const oldId=randomUUID();
  assert.equal(await legacy("manage_v11",{...saved,p_id:oldId}),1);
  assert.equal(await legacy("manage_v11",{...saved,p_id:oldId,p_operation:"edit",p_version:1}),2);
  assert.equal(await legacy("manage",{p_id:oldId,p_operation:"publish",p_version:2}),3);
  assert.equal((await legacy("answer",{...oldReply,p_id:oldId,p_version:0})).version,1);
  console.log("PASS V1.1.2 retained snapshots, ACLs, replay guard and prior clients");
  assert.equal(apply("scripts/sql/verify_member_hub_subject.sql"),"t");
  assert.equal(apply("scripts/sql/verify_member_intake_decisions.sql"),"t");
  assert.equal(apply("scripts/sql/verify_member_email_intake_counter.sql"),"fixed|t|t|t");
  sql("notify pgrst,'reload schema'");
  await until(async()=> (await rpc("club_activity_admin_list",{})).ok,"activity grants");
  for(const role of ["anon","authenticated"]) {
    for(const [name,data] of Object.entries({admin_list:{},roster:{p_id:pilot,p_version:2},manage_v11:managed,answer_v11:{...oldReply,p_event_version:2},member:{p_digest:digest(a),p_id:null},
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
  if(process.env.KSW_FIRST_ACCESS_ONLY==="1"){
    const {verifyFirstAccess}=await import("./first-access-fixture.mjs");
    return verifyFirstAccess({sql,get,base,member,admin,a,b,authLogin,manageAccess,
      apply,baseline,until,rpc,digest,pilot,oldDraft});
  }
  const start="2032-08-21T19:00",cutoff="2032-08-20T20:00";
  const draft={op:"create",version:0,id:random,end:"",map:"",title:"ซ้อมเย็นวันเสาร์",venue:"สนามฝึกซ้อม",note:"",kind:"ordinary",year:"",start,cutoff};
  for(const cookie of ["",a,b]){
    assert.equal((await get(path,cookie)).status,307);
    assert.equal((await command(draft,cookie)).status,403);
  }
  for(const diff of [{year:2571},{kind:"formal"},{cutoff:"2032-08-22T10:00"},{start:"2032-02-31T14:00"},
    {end:"2032-08-20T10:00"},{end:"infinity"},{map:"https://google.com/redirect"},{venue:"0800000000"},{title:"a".repeat(101)},{member},{op:"delete"}])assert.equal((await command({...draft,...diff})).status,400);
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
  for (const id of [random,randomUUID()]) {
    const guest=await get(route(id),"",{"user-agent":"Line-Poker/1.0"});
    assert.equal(guest.status,307);
    const next=new URL(guest.headers.get("location"),base);
    assert.equal(next.origin,base);
    assert.equal(next.search,"?step=activity&id="+id);
    const login=await get(next.pathname+next.search,"",{"user-agent":"Line-Poker/1.0"});
    assert.equal(login.status,200);
    assert.match(login.headers.get("cache-control"),/no-store/);
    const html=await login.text();
    assert.match(html.split("</head>")[0],/property="og:title" content="กิจกรรมชมรม/);
    assert.match(html,/property="og:image" content="https:\/\/kswlawyersclub.com\/share\/ksw-home-v1.jpg"/);
    assert.match(html,/noindex, nofollow/);
    assert.doesNotMatch(html,/ซ้อมเย็นวันเสาร์|สนามฝึกซ้อม|Synthetic|@example.invalid/);
  }
  assert.doesNotMatch(await (await get("/member")).text(),/property="og:title" content="กิจกรรมชมรม/);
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
  const finalVersion=sql(`select version from ksw_access.activity_responses where activity_id='${random}'`);
  assert.ok(["3","4"].includes(finalVersion));
  if(closed[1].ok)assert.equal(finalVersion,"4");
  assert.equal((await command({...publish,version:3})).status,409);
  assert.equal((await answer(random,4,"join")).status,409);
  assert.match(await (await get(route(random),a)).text(),/ปิดรับแล้ว/);
  sql(`update ksw_access.activities set cutoff=clock_timestamp()-interval '1 second' where id='${race}'`);
  assert.equal((await answer(race,1,"join")).status,409);
  assert.match(await (await get(route(race),a)).text(),/ปิดรับแล้ว/);
  console.log("PASS OTP-session, admin, guest/viewer, draft, GET, hostile targets, origin, actor, retry, choice/close race, DB cutoff");
  const amendment={id:pilot,op:"amend",version:2,title:"กำหนดการใหม่",venue:"ลานกีฬา",map:"https://www.google.com/maps/search/?api=1&query=KSW",
    start:"2034-01-08T10:30",end:"2034-01-10T20:00",note:"หลายวัน"};
  const receipts=()=>sql(`select jsonb_agg(to_jsonb(r)) from ksw_access.activity_responses r where activity_id='${pilot}'`);
  const initialReceipt=receipts();
  const empty=(await (await command({op:"summary",id:pilot})).json()).summary;
  assert.match(empty,/เข้าร่วม 0 คน/);
  assert.doesNotMatch(empty,/Synthetic|@example.invalid|รุ่นอายุ/);
  const retainedRoster=async()=> (await (await command({op:"roster",id:pilot,version:2})).json()).roster;
  const activeRoster=await retainedRoster();
  assert.ok(activeRoster.some(r=>r.choice==="decline" && r.active && r.eligible));
  assert.ok(activeRoster.every(r=>Object.keys(r).sort().join(",")==="active,choice,eligible,name"));
  sql(`update club_members set is_active=false where id='${member}'`);
  const inactiveRoster=await retainedRoster();
  assert.ok(inactiveRoster.some(r=>r.choice==="decline" && !r.active && !r.eligible));
  assert.equal(inactiveRoster.length,activeRoster.length);
  sql(`update club_members set is_active=true where id='${member}'`);
  for(const diff of [{year:2570},{kind:"formal"},{cutoff},{member}]) assert.equal((await command({...amendment,...diff})).status,400);
  assert.equal((await command({...amendment,start:"2033-01-01T12:00"})).status,409);
  assert.equal((await command(amendment)).status,200);
  assert.equal(receipts(),initialReceipt);
  assert.equal((await command(amendment,a)).status,403);
  assert.equal((await command(amendment)).status,409);
  assert.equal((await command({op:"cancel",id:pilot,version:2})).status,409);
  assert.equal((await answer(pilot,2,"join")).status,409);
  assert.equal((await answer(pilot,2,"join",a,{revision:3})).status,409);
  const revised=await legacy("member",{p_id:pilot,p_digest:digest(a)});
  assert.equal(revised.id,pilot);
  assert.ok(revised.edited_at && revised.ends_at);
  assert.equal(revised.map_url,amendment.map);
  assert.equal(revised.kind,"ordinary");
  assert.equal(Date.parse(revised.cutoff),Date.parse(legacyDraft.p_cutoff));
  assert.equal(revised.mine.version,2);
  const secondEdit={...amendment,title:"แก้ไขเวลา",version:3};
  const [edit,reply]=await Promise.all([command(secondEdit),
    answer(pilot,2,"join",a,{revision:3,stamp:stamp(pilot,2,a,3)})]);
  assert.ok(edit.ok && [200,409].includes(reply.status));
  const current=await legacy("member",{p_id:pilot,p_digest:digest(a)});
  assert.equal(current.version,4);
  if(reply.ok)assert.equal(current.mine.choice,"join");
  const take=current.mine.version;
  const [cancel,concurrentAnswer]=await Promise.all([command({op:"cancel",id:pilot,version:4}),
    answer(pilot,take,current.mine.choice==="join"?"decline":"join",a,{revision:4,stamp:stamp(pilot,take,a,4)})]);
  assert.ok(cancel.ok && [200,409].includes(concurrentAnswer.status));
  const last=await legacy("member",{p_id:pilot,p_digest:digest(a)});
  assert.equal(last.status,"closed");
  assert.match(last.title,/^ยกเลิกกิจกรรมแล้ว/);
  assert.ok(last.canceled_at && last.edited_at && last.map_url);
  assert.ok([take,take+1].includes(last.mine.version));
  if(concurrentAnswer.ok)assert.equal(last.mine.version,take+1);
  const frozen=receipts();
  assert.equal(await legacy("answer",{...oldReply,p_version:last.mine.version}),null);
  assert.equal((await answer(pilot,last.mine.version,"join",a,{revision:5,stamp:stamp(pilot,last.mine.version,a,5)})).status,409);
  for(const op of ["cancel","publish","close","amend"]) {
    assert.equal((await command({...(op==="amend"?amendment:{}),op,id:pilot,version:5})).status,409);
  }
  for (const op of ["invite","summary"]) {
    const text=(await (await command({op,id:pilot})).json()).summary;
    assert.match(text,/^ยกเลิกกิจกรรมแล้ว/);
    assert.doesNotMatch(text,/และตอบรับ|หลายวัน|@example/);
  }
  assert.equal(frozen,receipts());
  assert.equal(sql(`select string_agg(operation,',' order by version) from ksw_access.activity_log
    where activity_id='${pilot}' and actor='admin'`),"create,publish,amend,amend,cancel");
  assert.equal((await command({...amendment,id:archived,version:3})).status,200);
  assert.equal((await legacy("member",{p_id:archived,p_digest:digest(a)})).status,"closed");
  assert.equal((await command({op:"roster",id:pilot,version:4})).status,409);
  for(const cookie of [a,b,""]) for(const op of ["roster","cancel","amend"])
    assert.equal((await command({op,id:pilot,version:5},cookie)).status,403);
  console.log("PASS revision-bound edit/answer and cancel/answer races, old closed projection, frozen terms, retained replies and audit");
  const {verifyActivityBrowser}=await import("./activity-browser.mjs");
  await verifyActivityBrowser({sql,base,admin,fixture,until,manageAccess,member,a});
  const {verifyDeadlines}=await import("./activity-deadlines.mjs");
  await verifyDeadlines({sql,command,answer,stamp,rpc,draft,managed});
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
  const lost=await (await command({op:"roster",id:formal,version:2})).json();
  assert.equal(lost.event.joined,1);
  assert.ok(lost.roster.some(r=>r.active && !r.eligible && r.choice==="join"));
  assert.equal(sql("select count(*) from history_calls"),"0");
  console.log("PASS inactive, expired session, revocation race, stale return and no Finance reads");
}
