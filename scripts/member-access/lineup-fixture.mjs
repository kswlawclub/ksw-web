import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { prepareTacticalFixture } from "./navigation-fixture.mjs";
import { verifyLineupBrowser } from "./lineup-browser.mjs";

// Only the disposable Compose fixture calls this. SQL controls and assertions
// are independent of the built Server Actions and their real PostgREST client.
export async function verifyLineup({sql,get,nav,base,member,email,admin,a,b,fixture,until,token,authLogin,manifest,encodeReply}) {
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(fixture,"http://127.0.0.1:49517");
  const inactive=randomUUID(), other=randomUUID();
  const file="supabase/migrations/20261228165908_member_lineup_preferences.sql";
  const route="/admin/members";
  const table="club_lineup_preferences";
  const rpc="club_set_lineup_preference";
  const rest=(path,role="service_role",body)=>fetch(fixture+"/rest/v1/"+path,{
    headers:{authorization:"Bearer "+token(role),"content-type":"application/json"},
    ...(body && {method:"POST",body:JSON.stringify(body)}),
  });
  async function invoke(name,args,cookie=admin) {
    const id=Object.entries(manifest.node).find(([,v])=>v.exportedName===name && v.filename.includes("admin/members/"))?.[0];
    assert.ok(id,name);
    const r=await fetch(base+route,{method:"POST",redirect:"manual",
      headers:{cookie,origin:base,"Next-Action":id,accept:"text/x-component"},body:await encodeReply(args)});
    if(cookie!==admin){assert.equal(r.status,307);return;}
    assert.equal(r.status,200);
    const pieces=(await r.text()).split("\n").flatMap(line=>{
      try{return [JSON.parse(line.slice(line.indexOf(":")+1))];}catch{return [];}
    });
    const result=pieces.find(v=>typeof v?.ok==="boolean");
    assert.ok(result,"built action returned a structured result");
    return result;
  }
  const save=(...args)=>invoke("saveLineupPreference",args);
  const list=()=>invoke("listRegisterMembers",[]);
  const studio=async(cookie=a)=>{
    const r=await get("/lineup-builder",cookie);
    assert.equal(r.status,200);
    const html=await r.text();
    assert.doesNotMatch(html,/lineup_revision|club_lineup_preferences/);
    return html;
  };
  prepareTacticalFixture(sql);
  sql(readFileSync("supabase/migrations/20261227000200_member_hub_subject.sql","utf8"));
  sql(`alter table club_members alter column is_active set not null, alter column lineup_enabled set not null,
        alter column lineup_enabled set default true, add column contact_email text, add column jersey_name text;
      create function public.set_updated_at() returns trigger language plpgsql as $$
        begin new.updated_at:=now(); return new; end; $$;
      create trigger set_club_members_updated_at before update on club_members for each row execute function public.set_updated_at();
      alter table club_members enable row level security;
      create policy active on club_members for select to anon using(is_active);
      grant select(club_role,created_at) on club_members to anon;
      grant update,insert on club_members to service_role;
      grant select on club_member_football_ratings to service_role;
      alter table club_member_football_ratings add primary key(member_id),
        add foreign key(member_id) references club_members(id);
      insert into club_member_football_ratings(member_id,rating_type,overall) values ('${member}','player',71);
      insert into club_members(id,nickname,is_active,lineup_enabled) values
        ('${inactive}','Inactive sample',false,true),('${other}','Legacy starter',true,true);
      create table public.lineup_scratch(n int);
      create function public.lineup_guard_probe() returns void language plpgsql security definer set search_path='' as $$
        begin update public.lineup_scratch set n=0; end $$;
      revoke all on function public.lineup_guard_probe() from public;
      grant execute on function public.lineup_guard_probe() to service_role;
      notify pgrst,'reload schema'`);
  await until(async()=> (await rest("rpc/club_hub_subject","service_role",{p_digest:"invalid"})).ok,"Hub schema");
  const negative=await rest("rpc/lineup_guard_probe","service_role",{});
  assert.equal(negative.status,400);
  assert.equal((await negative.json()).code,"21000");
  await delay(1100);
  const second=await authLogin(email,"/club-finance");
  assert.notEqual(a,second);
  process.env.KSW_MEMBER_HUB_ENABLED="true";
  const sessions=async()=>{
    for(const cookie of [a,second]){
      const state=await nav(cookie);
      assert.ok(state.member && state.tactical && state.finance && state.hub);
      assert.equal((await get("/club-finance",cookie)).status,200);
    }
    const viewer=await nav(b);
    assert.ok(viewer.member && !viewer.finance && !viewer.tactical && !viewer.hub);
  };
  // GoTrue also advances refresh bookkeeping on the unrelated viewer.
  // Compare every KSW session field and all provider fields except those two.
  const snapshot=()=>sql(`select jsonb_agg(to_jsonb(m) order by id) from club_members m;
    select jsonb_agg(to_jsonb(g) order by id) from club_access_grants g;
    select jsonb_agg(to_jsonb(s) order by digest) from ksw_access.sessions s;
    select jsonb_agg(to_jsonb(s)-'updated_at'-'refreshed_at' order by id) from auth.sessions s;
    select jsonb_agg(to_jsonb(r) order by member_id) from club_member_football_ratings r;
    select jsonb_agg(pg_get_triggerdef(oid) order by oid) from pg_trigger where tgrelid='club_members'::regclass and not tgisinternal`);
  const before=snapshot();
  await sessions();
  assert.equal((await list()).ok,false,"absent schema must fail closed");
  sql(readFileSync(file,"utf8"));
  await until(async()=> (await rest(table)).ok,"lineup schema");
  assert.equal(sql(`select relrowsecurity from pg_class where oid='public.${table}'::regclass;
    select count(*) from ${table};
    select prosecdef and proconfig=array['search_path=""'] from pg_proc where oid='public.${rpc}(uuid,boolean,uuid)'::regprocedure`),"t\n0\nt");
  assert.ok(snapshot()===before,"member, grant, binding, session, rating or trigger changed");
  const args={p_member_id:member,p_enabled:true,p_expected_revision:null};
  for(const role of ["anon","authenticated","service_role"]){
    if(role!=="service_role"){
      assert.ok([401,403].includes((await rest(table,role)).status));
      assert.ok([401,403].includes((await rest("rpc/"+rpc,role,args)).status));
    }
    assert.ok([401,403].includes((await rest(table,role,{member_id:member,enabled:true})).status));
  }
  for(const cookie of ["",a,b]) await invoke("saveLineupPreference",[member,true,null],cookie);
  for(const invalid of [[member,1,null],[member,"true",null],[member,null,null],["bad",true,null],
    [member,true,""],[member,true],[randomUUID(),true,null],[inactive,true,null],[other,false,randomUUID()]])
    assert.equal((await save(...invalid)).ok,false);
  assert.equal(sql("select count(*) from "+table),"0");
  const legacy=(await list()).members;
  assert.equal(legacy.find(m=>m.id===member).lineup_enabled,false);
  assert.equal(legacy.find(m=>m.id===other).lineup_enabled,true);
  const old=await studio();
  assert.match(old,/Legacy starter/);
  assert.doesNotMatch(old,/Synthetic member|Inactive sample/);
  console.log("PASS safeupdate 400/21000, exact migration, ACL, RLS, legacy and invalid requests");

  const race=async revision=>{
    const writes=await Promise.all([true,false,true,false].map(on=>save(member,on,revision)));
    assert.equal(writes.filter(w=>w.ok).length,1);
    const result=writes.find(w=>w.ok);
    const current=(await list()).members.find(m=>m.id===member);
    assert.equal(current.lineup_revision,result.revision);
    assert.equal(current.lineup_enabled,result.enabled);
    assert.equal((await save(member,!result.enabled,revision)).ok,false);
    return result.revision;
  };
  let revision=await race(await race(null));
  for(const enabled of [true,false,true]){
    const result=await save(member,enabled,revision);
    assert.ok(result.ok && result.revision!==revision);
    revision=result.revision;
    assert.equal((await studio(second)).includes("Synthetic member"),enabled);
    assert.equal(sql(`select enabled from ${table} where member_id='${member}'`),enabled?"t":"f");
    assert.ok(snapshot()===before,"member, grant, binding, session, rating or trigger changed");
    await sessions();
  }
  const hidden=await save(other,false,null);
  assert.ok(hidden.ok);
  assert.doesNotMatch(await studio(),/Legacy starter/);
  assert.ok((await (await get("/team")).text()).includes("Legacy starter"),"Team keeps the active player");
  console.log("PASS two races, both override directions, two original GoTrue sessions, Finance and Hub");

  // Rehearse a stop-write recovery while overrides disagree with both legacy values.
  const preserved=()=>sql(`select jsonb_agg(to_jsonb(p) order by member_id) from ${table} p`);
  const saved=preserved();
  sql(`revoke execute on function ${rpc}(uuid,boolean,uuid) from service_role`);
  assert.equal((await save(member,false,revision)).ok,false);
  sql(`revoke select on ${table} from service_role`);
  assert.equal((await list()).ok,false);
  const offline=await studio();
  assert.match(offline,/โหลดรายชื่อจัดตัวไม่ได้/);
  assert.doesNotMatch(offline,/Synthetic member|Legacy starter/);
  sql(`grant select on ${table} to service_role`);
  const restored=await studio();
  assert.match(restored,/Synthetic member/);
  assert.doesNotMatch(restored,/Legacy starter/);
  assert.equal(preserved(),saved);
  sql(`grant execute on function ${rpc}(uuid,boolean,uuid) to service_role`);
  console.log("PASS unavailable reads fail closed and compatible recovery retains exclusions");
  await verifyLineupBrowser({base,admin,sql,member,other,save,studio});
  assert.ok(snapshot()===before,"member, grant, binding, session, rating or trigger changed");
  await sessions();
  console.log("PASS lineup-only register and editor writes leave member rows, ratings, grants and sessions unchanged");

  const status=active=>invoke("setMemberActive",[member,active]);
  const choice=preserved();
  assert.ok((await status(false)).ok);
  assert.equal((await save(member,true,(await list()).members.find(m=>m.id===member).lineup_revision)).ok,false);
  assert.doesNotMatch(await studio(admin),/Synthetic member/);
  assert.ok((await status(true)).ok);
  assert.equal(preserved(),choice);
  for(const cookie of [a,second]) assert.equal((await nav(cookie)).member,false);
  const fresh=async()=>{
    // Same persistent issuer, fresh synthetic provider session, no new OTP request.
    const value=randomUUID().replaceAll("-","").repeat(2);
    const {createHash}=await import("node:crypto");
    const digest=createHash("sha256").update(value).digest("hex");
    const id=randomUUID();
    assert.equal(sql(`insert into auth.sessions(id,user_id,created_at) select '${id}',user_id,now() from club_access_grants where member_id='${member}';
      select club_access_start_persistent(user_id,email,'${id}','${digest}') is not null from club_access_grants where member_id='${member}'`),"t");
    return "ksw-member-session="+value;
  };
  const newSession=await fresh();
  assert.ok((await nav(newSession)).finance);
  sql(`update club_access_grants set finance_read=false where member_id='${member}'`);
  assert.equal((await nav(newSession)).member,false);
  const limited=await fresh();
  assert.ok((await nav(limited)).tactical);
  assert.equal((await get("/club-finance",limited)).status,307);
  sql(`update club_access_grants set login_enabled=false where member_id='${member}';
      update club_access_grants set login_enabled=true where member_id='${member}'`);
  assert.equal((await nav(limited)).member,false);
  const linked=await fresh();
  assert.ok((await nav(linked)).member);
  sql(`update auth.users set email='changed@example.invalid' where email='${email}'`);
  assert.equal((await nav(linked)).member,false);
  assert.ok((await nav(b)).member);
  console.log("PASS deactivation, reactivation, withdrawal of Finance, revocation, regrant and changed identity");
}
