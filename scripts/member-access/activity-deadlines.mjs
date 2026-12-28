import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Local Activity fixture only: test the web boundary and PostgREST independently.
export async function verifyDeadlines({sql,command,answer,stamp,rpc,draft,managed}) {
  const cup={...draft,id:randomUUID(),kind:"formal",year:"2573",start:"2030-01-08T07:00",
    cutoff:"2030-01-08T18:00",end:"2030-01-10T18:00",map:managed.p_map_url};
  const instant=s=>s ? s+":00+07:00" : null;
  const dbCreate=async data=>rpc("club_activity_manage_v11",{...managed,p_id:data.id,p_kind:data.kind,
    p_reference_be:data.year || null,p_starts_at:instant(data.start),p_cutoff:instant(data.cutoff),p_ends_at:instant(data.end)});
  const run=async(data,status=200)=>{
    const response=await command(data);
    assert.equal(response.status,status,data.op+" "+data.start+" / "+data.end);
    if(response.ok)return (await response.json()).events.find(e=>e.id===data.id);
  };
  for(const diff of [{kind:"ordinary",year:""},{end:""},{end:"2030-01-08T19:00"},
    {end:"2030-01-07T19:00"},{cutoff:"2030-01-10T18:01"},
    {start:"2030-01-08T06:59",cutoff:"2030-01-08T07:00",end:"2030-01-08T07:01"}]){
    const data={...cup,...diff};
    await run(data,400);
    assert.equal((await (await dbCreate(data)).json()).code,"23514");
  }
  const late={...cup,id:randomUUID(),start:"2030-01-08T23:59",cutoff:"2030-01-09T00:00",end:"2030-01-09T00:00"};
  assert.equal((await run(late)).version,1);
  const created=await run(cup);
  assert.equal(created.map_url,cup.map);
  assert.equal(Date.parse(created.cutoff),Date.parse(instant(cup.cutoff)));
  const edit={...cup,op:"edit",version:1};
  await run({...edit,end:""},400);
  await run({...edit,cutoff:"2004-01-01T00:00"},409);
  assert.equal((await run({...edit,cutoff:cup.end})).version,2);
  const published=await run({id:cup.id,op:"publish",version:2});
  const amend={id:cup.id,op:"amend",version:3,title:cup.title,map:cup.map,venue:cup.venue,
    start:cup.start,end:"2030-01-10T19:00",note:"schedule"};
  for(const end of ["","2030-01-08T21:00","2030-01-10T17:59"]){
    await run({...amend,end},409);
    const bad=await rpc("club_activity_manage_v11",{p_operation:"amend",p_id:cup.id,p_version:3,
      p_title:cup.title,p_venue:cup.venue,p_note:"",p_starts_at:instant(cup.start),p_ends_at:instant(end)});
    assert.equal((await bad.json()).code,"23514");
  }
  const amended=await run(amend);
  for(const key of ["kind","cutoff","reference_be"])assert.equal(amended[key],published[key]);
  assert.equal(amended.version,4);
  await run({...cup,id:randomUUID(),cutoff:"2004-01-01T00:00"},409);
  const expire=id=>sql(`update ksw_access.activities set cutoff=clock_timestamp() where id='${id}'`);
  expire(late.id);
  await run({id:late.id,op:"publish",version:1},409);
  console.log("PASS Bangkok boundaries, late create/edit, exact end, frozen amend, expired draft and DB constraint");

  const local=offset=>new Date(Date.now()+(7+offset)*3600000).toISOString().slice(0,16);
  for(const op of ["close","cancel","expire"]){
    const id=randomUUID();
    await run({...cup,id,start:local(-24),cutoff:local(1),end:local(24)});
    await run({op:"publish",id,version:1});
    const receipt=()=>sql(`select choice,version,(select count(*) from ksw_access.activity_log where actor='member'
      and activity_id='${id}') from ksw_access.activity_responses where activity_id='${id}'`);
    assert.equal(sql(`select starts_at<clock_timestamp() and cutoff>clock_timestamp() and cutoff<ends_at
      from ksw_access.activities where id='${id}'`),"t");
    const join=()=>answer(id,0,"join");
    const duplicates=await Promise.all([join(),join()]);
    assert.ok(duplicates.every(r=>r.ok));
    assert.equal(receipt(),"join|1|1");
    assert.equal((await answer(id,1,"decline")).status,200);
    assert.equal((await answer(id,1,"join")).status,409);
    assert.equal(receipt(),"decline|2|2");
    if(op==="expire")expire(id);
    else await run({op,id,version:2});
    const revision=op==="expire" ? 2 : 3;
    assert.equal((await answer(id,2,"join",undefined,{revision,stamp:stamp(id,2,undefined,revision)})).status,409);
    assert.equal(receipt(),"decline|2|2");
  }
  console.log("PASS post-start RSVP, concurrent duplicates, change, stale reply, close, cancellation and DB cutoff");
}
