import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createRequire } from "node:module";

// Enters after real loopback GoTrue sign-in, redirect NOT followed, and safeupdate 21000.
export async function verifyFirstAccess({sql, get, base, member, admin, a, b, authLogin, manageAccess,
  apply, baseline, until, rpc, digest, pilot, oldDraft}) {
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,"http://127.0.0.1:49517");
  console.log("First access fixture",process.pid,new URL(base).port);
  const migrate=()=>apply("supabase/migrations/20261228101500_member_first_access.sql");
  const verify=()=>assert.equal(apply("scripts/sql/verify_member_first_access.sql"),"t|[]");
  const before=baseline();
  const hub="/member/hub", account="/member", activity="/member/activities/"+pilot;
  const endpoint="/api/member/first-access", key="x-ksw-first-access";
  const count=()=>Number(sql("select count(*) from ksw_access.first_access"));
  const digestA=digest(a);
  const grant=id=>JSON.parse(sql(`select json_build_object('id',id,'revision',revision,'email',email)
    from club_access_grants where member_id='${id}' and retired_at is null`));
  const binding=grant(member);
  const receipt=id=>sql(`select confirmed_at from ksw_access.first_access where grant_id='${id}'`);
  const confirmed=id=>sql(`select confirmed from club_first_access_report() where grant_id='${id}'`);
  const rpcName="club_first_access_";
  const args={p_digest:digestA};
  const ackArgs={...args,p_activity:null};
  const proofPattern=/(account|hub|[a-f0-9-]{36})\.\d{13}\.[a-f0-9]{64}/;
  const hasProof=async(path,cookie,h)=>proofPattern.test(await (await get(path,cookie,h)).text());
  // Missing report or RPC must not break a working page.
  assert.equal((await get(hub,a)).status,200);
  assert.equal(await hasProof(account,a),false);
  assert.equal(sql("select count(*) from auth.users where last_sign_in_at is not null"),"2");
  const previousHistory=()=>sql("select count(*) from ksw_access.successful_users");
  const history=previousHistory();
  migrate();
  assert.equal(before,baseline());
  assert.equal(previousHistory(),history);
  verify();
  assert.throws(migrate,/First access preflight failed/);
  assert.equal(count(),0);
  await until(async()=> (await rpc(rpcName+"report",{})).ok,"first access API");
  const report=await (await rpc(rpcName+"report",{})).json();
  assert.deepEqual(report,[{grant_id:binding.id,revision:binding.revision,confirmed:false}]);
  for(const role of ["anon","authenticated"]){
    for(const [name,p] of [["pending",args],["ack",ackArgs],["report",{}]]){
      assert.ok([401,403,404].includes((await rpc(rpcName+name,p,role)).status));
    }
  }
  assert.equal(await (await rpc(rpcName+"pending",args)).json(),true);
  for(const cookie of ["",admin,b]){
    for(const path of [hub,account,activity])assert.equal(await hasProof(path,cookie),false);
  }
  for(const path of [hub,account,activity]){
    assert.equal(await hasProof(path,a),true,path);
    for(const h of [{purpose:"prefetch"},{"sec-purpose":"prefetch;prerender"},{"user-agent":"Line-Poker/1.0"},
      {"user-agent":"facebookexternalhit/1.1"},{"user-agent":"Googlebot/2.1"}]){
      assert.equal(await hasProof(path,a,h),false);
    }
  }
  for(const path of ["/member?step=code","/member?step=retry","/member?step=hub-unavailable",
    "/member/activities/"+oldDraft,"/club-finance","/lineup-builder"]){
    assert.equal(await hasProof(path,a),false);
  }
  for(const method of ["GET","HEAD","PUT"]){
    assert.equal((await fetch(base+endpoint,{method,headers:{cookie:a,origin:base}})).status,405);
  }
  assert.equal(count(),0);
  assert.equal(await (await rpc(rpcName+"ack",{...ackArgs,p_activity:oldDraft})).json(),false);
  const session=`where digest='${digestA}'`;
  const grantWhere=`where id='${binding.id}'`;
  const authWhere=`where id=(select session_id from ksw_access.sessions ${session})`;
  for(const change of [
    "update club_members set is_active=false where id='"+member+"'",
    "update club_members set updated_at=now() where id='"+member+"'",
    "update ksw_access.sessions set expires_at=now() "+session,
    "update ksw_access.sessions set revision=gen_random_uuid() "+session,
    "update auth.sessions set not_after=now() "+authWhere,
    "delete from auth.sessions "+authWhere,
    "update auth.users set banned_until=now()+interval '1 day' where id=(select user_id from ksw_access.sessions "+session+")",
    "update auth.users set email='mismatch@example.invalid' where id=(select user_id from ksw_access.sessions "+session+")",
    "update club_access_grants set finance_read=false,login_enabled=false "+grantWhere,
    "update club_access_grants set member_id=null "+grantWhere,
    "update club_access_grants set user_id=null "+grantWhere,
  ]){
    assert.equal(sql(`begin; ${change}; select club_first_access_pending('${digestA}'),
      club_first_access_ack('${digestA}',null); rollback;`),"f|f",change.split(" ")[1]);
  }
  assert.equal(await (await rpc(rpcName+"ack",{...ackArgs,p_digest:digest(b)})).json(),false);
  assert.equal(count(),0);
  console.log("PASS no backfill or write from provisioning/OTP/GET, private ACL, eligibility and session negatives");

  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE||"playwright");
  const browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-sync",
    "--disable-background-networking","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  async function enroll(n) {
    const target=randomUUID(),email="first"+n+"@example.invalid";
    sql(`insert into club_members values('${target}','Synthetic ${n}',true,now())`);
    assert.equal((await manageAccess({target,email,level:"member",verified:"on"})).ok,true);
    const cookie=await authLogin(email,account);
    const id=grant(target).id;
    assert.equal(confirmed(id),"f","successful OTP without arrival is not a receipt");
    return {target,email,cookie,id};
  }
  try {
    const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:"block"});
    const setSession=cookie=>ctx.addCookies([{url:base,name:cookie.split("=")[0],value:cookie.split("=")[1],httpOnly:true}]);
    await ctx.route("**/*",r=>new URL(r.request().url()).origin!==base?r.abort():
      r.request().url().includes("/api/analytics/")?r.fulfill({status:204}):r.continue());
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",()=>errors.push("pageerror"));
    page.setDefaultTimeout(9000);
    let attempts=0,proof="",block=true;
    await page.route("**"+endpoint,async route=>{
      attempts++;
      const request=route.request();
      proof=request.headers()[key];
      if(request.method()!=="POST" || request.postData() || !proofPattern.test(proof) ||
        !await page.evaluate(()=>document.readyState==="complete" && document.visibilityState==="visible")){
        errors.push("unexpected acknowledgement");
      }
      if(block)await route.abort();
      else await route.continue();
    });
    await setSession(a);
    const opened=await page.goto(base+hub);
    assert.equal(opened.status(),200);
    await until(()=>attempts===1,"mounted Hub attempt");
    assert.ok(proof.startsWith("hub."));
    assert.ok(await page.getByText(/Synthetic member/).first().isVisible());
    assert.equal(count(),0);
    const post=(cookie,extra={},body)=>fetch(base+endpoint,{method:"POST",redirect:"manual",
      headers:{cookie,origin:base,[key]:proof,...extra},body});
    const stale="hub."+(Date.now()-600_000);
    const mac=createHmac("sha256",process.env.KSW_ADMIN_SESSION_SECRET)
      .update("ksw/first-access/v1:"+digestA+":"+stale).digest("hex");
    for(const cookie of ["",admin,b,a+"0"])assert.equal((await post(cookie)).status,403);
    for(const extra of [{origin:"https://example.invalid"},{origin:""},{"sec-fetch-site":"cross-site"},
      {"user-agent":"Line-Poker/1.0"},{purpose:"prefetch"},{[key]:""},{[key]:proof.replace("hub.","account.")},
      {[key]:stale+"."+mac},{[key]:proof+"x"}]){
      assert.equal((await post(a,extra)).status,403);
    }
    assert.equal((await post(a,{},"member_id="+member)).status,403);
    process.env.KSW_MEMBER_HUB_ENABLED="false";
    assert.equal((await post(a)).status,403);
    process.env.KSW_MEMBER_HUB_ENABLED="true";
    // A failed store never blocks the page, grants access, or starts polling.
    sql("revoke execute on function club_first_access_ack(text,uuid) from service_role");
    assert.equal((await post(a)).status,503);
    sql("grant execute on function club_first_access_ack(text,uuid) to service_role");
    assert.equal(count(),0);
    assert.equal(attempts,1);
    block=false;
    async function visit(path,id,expected,cookie){
      const ack=page.waitForResponse(base+endpoint);
      const res=await page.goto(base+path);
      assert.equal(res.status(),200);
      const response=await ack;
      assert.equal(response.status(),204);
      assert.match(response.headers()["cache-control"],/no-store/);
      assert.ok(proof.startsWith(expected+"."));
      assert.equal(confirmed(id),"t");
      const time=receipt(id);
      assert.ok(time);
      const before=attempts;
      await page.reload();
      await page.waitForLoadState("networkidle");
      assert.equal(attempts,before);
      assert.equal(await hasProof(path,cookie),false);
      assert.equal(receipt(id),time);
      return time;
    }
    const first=await visit(hub,binding.id,"hub",a);
    assert.equal((await post(a)).status,403);
    assert.equal(count(),1);
    assert.equal((await manageAccess(binding,"cancelAccess")).ok,false);
    const status=async()=> (await get("/admin/members/access",admin)).text();
    assert.ok((await status()).includes("เข้าใช้งานระบบสมาชิกสำเร็จแล้ว"));
    const other=await enroll(2);
    await setSession(other.cookie);
    await visit(account,other.id,"account",other.cookie);
    const direct=await enroll(3);
    await setSession(direct.cookie);
    await visit(activity,direct.id,pilot,direct.cookie);
    assert.equal(count(),3);
    assert.deepEqual(errors,[]);
    console.log("PASS three protected browser arrivals, blocked transport, DB failure, stale, forged, disabled, cross-origin, no repeat");
    const race=await enroll(4);
    const parallel=()=>Promise.all(Array.from({length:8},async()=>{
      const response=await rpc(rpcName+"ack",{...ackArgs,p_digest:digest(race.cookie)});
      assert.ok(response.ok);
      return response.json();
    }));
    assert.equal((await parallel()).filter(Boolean).length,1);
    const raceTime=receipt(race.id);
    assert.equal((await parallel()).filter(Boolean).length,0);
    assert.ok(raceTime && receipt(race.id)===raceTime);
    assert.equal(count(),4);
    sql(`update ksw_access.sessions set expires_at=now() where digest='${digest(other.cookie)}'`);
    assert.equal(confirmed(other.id),"t");
    sql(`select club_access_end('${digest(direct.cookie)}')`);
    assert.equal(confirmed(direct.id),"t");
    assert.equal(sql(`select exists(select from ksw_access.successful_users u
      join club_access_grants g on g.user_id=u.user_id where g.id='${direct.id}')`),"t");
    assert.equal((await manageAccess({...binding,level:"member"})).ok,true);
    assert.equal(confirmed(binding.id),"t");
    assert.equal(await (await rpc(rpcName+"pending",args)).json(),false);
    assert.equal(receipt(binding.id),first);
    assert.equal((await manageAccess({...grant(member),email:"switch@example.invalid",level:"member",verified:"on"})).ok,true);
    const replacement=grant(member);
    assert.notEqual(replacement.id,binding.id);
    assert.equal(confirmed(replacement.id),"f");
    assert.equal(confirmed(binding.id),"");
    assert.equal(receipt(binding.id),first);
    assert.equal(count(),4);
    // Hold an otherwise valid proof while the existing Admin path revokes the new account.
    const rebound=await authLogin(replacement.email,account);
    await setSession(rebound);
    block=true;
    const beforeRevoke=attempts;
    await page.goto(base+account);
    await until(()=>attempts===beforeRevoke+1,"new account awaits its own confirmation");
    assert.equal((await manageAccess({...replacement,level:"none"})).ok,true);
    assert.equal((await post(rebound)).status,403);
    assert.equal(receipt(replacement.id),"");
    assert.equal(count(),4);
    assert.deepEqual(errors,[]);
    verify();
    console.log("PASS atomic concurrency, unchanged first time, session expiry, logout, revision and actual Admin replacement");
  } finally {
    await browser.close();
  }
}
