// Requires a loopback build (see runbook). A fresh Compose project owns all test data.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHmac,randomBytes,randomUUID} from "node:crypto";
import {createServer} from "node:http";
import {once} from "node:events";
import {readFileSync} from "node:fs";
import {setTimeout as delay} from "node:timers/promises";
import test from "node:test";
import next from "next";

test("real GoTrue OTP, private registry and built Next forms / Finance access",async()=>{
  const fixture="http://127.0.0.1:49517", project="ksw13-"+randomUUID().slice(0,8);
  const jwt=randomBytes(48).toString("hex"), adminSecret=randomUUID();
  const token=(role)=>{
    const b=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
    const sig=b({alg:"HS256",typ:"JWT"})+"."+b({role,exp:Math.floor(Date.now()/1000)+3600});
    return sig+"."+createHmac("sha256",jwt).update(sig).digest("base64url");
  };
  const docker=(args,input)=>execFileSync("docker",["compose","-p",project,"-f","scripts/member-access/compose.yaml",...args],
    {input,encoding:"utf8",env:{...process.env,FIXTURE_JWT_SECRET:jwt},stdio:["pipe","pipe","pipe"]});
  const sql=input=>docker(["exec","-T","db","psql","-XAtq","-U","postgres","-v","ON_ERROR_STOP=1"],input).trim();
  async function until(fn,label){
    for(let i=0;i<80;i++){try{const v=await fn();if(v)return v;}catch{}await delay(350);}
    throw Error("Fixture not ready: "+label);
  }
  let app,server,base;
  const nativeFetch=globalThis.fetch;
  globalThis.fetch=(input,init)=>{
    const origin=new URL(input instanceof Request?input.url:input).origin;
    assert.ok(origin===fixture || origin===base,"non-fixture HTTP blocked");
    return nativeFetch(input,init);
  };
  const member=randomUUID(), email="member@example.invalid", viewer="guest@example.invalid";
  const exp=String(Date.now()+300_000);
  const admin="ksw-admin-session="+exp+"."+createHmac("sha256",adminSecret).update(exp).digest("hex");
  try{
    docker(["up","-d","--pull","never"]);
    await until(async()=>(await fetch(fixture+"/auth/v1/health")).ok,"Auth");
    sql(readFileSync("supabase/migrations/20261205083708_club_member_access.sql","utf8"));
    sql(`insert into public.club_members values('${member}','Synthetic member',true,now());
    create table history_calls(t int);
    create function public.club_cashbook_history() returns jsonb language plpgsql security definer as $$
    begin insert into public.history_calls values(1);
      return '[{"entry_id":"fixture-seed","revision":1,"kind":"opening","operation":"post","business_date":"2025-01-01","amount_satang":0},
      {"entry_id":"fixture-post","revision":1,"kind":"income","operation":"post","business_date":"2025-01-02","amount_satang":150,"description":"Synthetic receipt","private_note":"NEVER_PROJECT","actor":"shared_admin","category":"PRIVATE_CATEGORY"}]'::jsonb;
    end $$;
    revoke all on function public.club_cashbook_history() from public;
    grant execute on function public.club_cashbook_history() to service_role; notify pgrst,'reload schema';`);
    for(const role of ["anon","authenticated"]){
      assert.equal(sql(`select has_schema_privilege('${role}','ksw_access','usage') or
        has_table_privilege('${role}','club_access_grants','select,insert,update,delete') or
        exists(select from pg_proc where (proname like 'club_access_%' or proname='club_cashbook_history')
        and has_function_privilege('${role}',oid,'execute'))`),"f");
    }
    Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:fixture,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture-only",
      NEXT_PUBLIC_SUPABASE_ANON_KEY:"fixture-only",SUPABASE_SERVICE_ROLE_KEY:token("service_role"),
      KSW_ADMIN_PASSWORD:randomUUID(),KSW_ADMIN_SESSION_SECRET:adminSecret,KSW_MEMBER_ACCESS_ENABLED:"true",NEXT_TELEMETRY_DISABLED:"1"});
    app=next({dev:false,hostname:"127.0.0.1"});await app.prepare();
    server=createServer(app.getRequestHandler());server.listen(0,"127.0.0.1");await once(server,"listening");
    base="http://127.0.0.1:"+server.address().port;
    if (process.env.KSW_MEMBER_BROWSER_ONLY==="1") {
      const { verifyBrowser } = await import("./browser.mjs");
      await verifyBrowser({base,fixture,admin,sql,until});
      return;
    }
    const get=(path,cookie="",extra={})=>fetch(base+path,{headers:{cookie,...extra},redirect:"manual"});
    const text=async(path,cookie)=> (await get(path,cookie)).text();
    const nav=async(cookie)=> (await get("/api/admin/session",cookie)).json();
    async function submit(path,fields,cookie="",index=0){
      const html=await text(path,cookie);
      const names=[...html.matchAll(/<input[^>]+name="(\$ACTION_ID_[a-zA-Z0-9]+)"/g)].map(m=>m[1]);
      assert.ok(names[index],"form present on "+path);
      const body=new FormData();body.set(names[index],"");for(const [k,v] of Object.entries(fields))body.set(k,v);
      const r=await fetch(base+path,{method:"POST",headers:{cookie,origin:base},body,redirect:"manual"});
      assert.equal(r.status,303,"form redirect for "+path);return r;
    }
    const location=r=>new URL(r.headers.get("location"),base);
    const manage="/admin/members/access";
    const reservation=address=>JSON.parse(sql(`select json_build_object('id',id,'revision',revision)
      from club_access_grants where email='${address}'`));
    for(const [target,address,finance] of [[member,email,"on"],["viewer",viewer,""]]){
      const r=await submit(manage,{target,email:address,finance},admin);assert.equal(location(r).search,"?status=saved");
    }
    assert.equal(location(await submit(manage,{target:"viewer",email,finance:"on"},admin)).search,"?status=failed");
    assert.equal(location(await submit(manage,{target:member,email:"unused@example.invalid"},admin)).search,"?status=failed");
    assert.equal(sql("select count(*) from auth.users"),"2","duplicate member does not create an Auth account");
    assert.equal(sql("select count(*) from club_access_grants"),"2");
    const unknown=await submit("/member",{email:"absent@example.invalid",operation:"send"});
    const getCode=async(address)=>{
      const old=new Set((await (await fetch(fixture+"/mail/api/v1/messages")).json()).messages.map(m=>m.ID));
      const r=await submit("/member",{email:address,operation:"send"});assert.equal(location(r).href,location(unknown).href);
      const id=await until(async()=>{
        const {messages}=await (await fetch(fixture+"/mail/api/v1/messages")).json();
        return messages.find(m=>!old.has(m.ID)&&m.To.some(t=>t.Address===address))?.ID;
      },"captured OTP");
      const message=await (await fetch(fixture+"/mail/api/v1/message/"+id)).json();
      const code=message.HTML.match(/test code:\s*(\d+)/)?.[1];assert.ok(code,"OTP template delivered");
      return code;
    };
    const authLogin=async(address)=>{
      const code=await getCode(address);
      const verify=val=>submit("/member?step=code",{email:address,operation:"verify",code:val});
      assert.equal(location(await verify("0000000000")).search,"?step=retry");
      const ok=await verify(code);
      const cookie=ok.headers.getSetCookie().find(c=>c.startsWith("ksw-member-session="));
      assert.ok(cookie?.includes("HttpOnly"));assert.equal(location(await verify(code)).search,"?step=retry");
      return cookie.split(";")[0];
    };
    const a=await authLogin(email), b=await authLogin(viewer);
    assert.deepEqual(await nav(a),{authenticated:false,member:true,finance:true,memberAccessEnabled:true});
    assert.deepEqual(await nav(b),{authenticated:false,member:true,finance:false,memberAccessEnabled:true});
    const deny=async(cookie)=>{
      const before=sql("select count(*) from history_calls");
      for(const headers of [{},{RSC:"1","Next-Router-Prefetch":"1"}]){
        const r=await get("/club-finance",cookie,headers);assert.equal(r.status,307);
        assert.equal(location(r).pathname,"/member");assert.match(r.headers.get("cache-control"),/no-store/);
        assert.match(r.headers.get("x-robots-tag"),/noindex/);
      }
      assert.equal(sql("select count(*) from history_calls"),before);
    };
    await deny("");await deny(b);await deny("ksw-member-session="+"a".repeat(64));
    for(const path of [manage,"/admin/finance","/admin/finance/evidence/"+member+"/1"]){
      assert.equal(location(await get(path,a)).pathname,"/admin/login");
    }
    const page=await text("/club-finance",a);assert.match(page,/เงินกองกลางคงเหลือปัจจุบัน/);
    assert.doesNotMatch(page,/เฉพาะผู้ดูแล|member@example|guest@example|shared_admin/);
    assert.match(await text("/club-finance",admin+"; "+a),/เฉพาะผู้ดูแล/);
    for(const extra of [{},{RSC:"1"},{RSC:"1","Next-Router-Prefetch":"1"}]){
      const response=await get("/club-finance?period=all",a,extra);
      assert.match(response.headers.get("cache-control"),/no-store/);
      const content=await response.text();
      if (!extra["Next-Router-Prefetch"]) assert.match(content,/Synthetic receipt/);
      else assert.doesNotMatch(content,/Synthetic receipt/);
      assert.doesNotMatch(content,/NEVER_PROJECT|fixture-post|PRIVATE_CATEGORY|shared_admin|example\.invalid/);
    }
    const uid=sql("select user_id from club_access_grants where member_id is not null");
    const guestId=sql("select user_id from club_access_grants where member_id is null");
    const previous=reservation(viewer);
    assert.equal(location(await submit(manage,{...previous,mode:"finance"},admin,1)).search,"?status=saved");
    assert.equal(location(await submit(manage,{...previous,mode:"login"},admin,1)).search,"?status=failed");
    await deny(b); // permission change invalidated prior login
    await delay(1150);
    const viewerSession=await authLogin(viewer);
    assert.match(await text("/club-finance",viewerSession),/เงินกองกลางคงเหลือปัจจุบัน/);
    const out=await submit("/member",{},admin+"; "+viewerSession);
    assert.equal(location(out).pathname,"/member");await deny(viewerSession);
    assert.equal(out.headers.getSetCookie().some(c=>c.startsWith("ksw-admin-session=")),false);
    await delay(1150);
    const expiring=await getCode(viewer);
    sql(`update auth.users set recovery_sent_at=now()-interval '2 days',confirmation_sent_at=now()-interval '2 days' where id='${guestId}';
      update auth.one_time_tokens set created_at=now()-interval '2 days',updated_at=now()-interval '2 days' where user_id='${guestId}'`);
    const expiredOtp=await submit("/member?step=code",{email:viewer,operation:"verify",code:expiring});
    assert.equal(location(expiredOtp).search,"?step=retry");
    assert.equal(sql(`select public.club_access_attempt('${viewer}','send')`),"f","send budget exhausted");
    sql(`set role auth_owner; update auth.users set email='changed@example.invalid' where id='${guestId}'`);
    assert.equal(sql(`select login_enabled or finance_read from club_access_grants where user_id='${guestId}'`),"f");
    assert.match(await text(manage,admin),/ยืนยันบัญชีเดิมไม่ได้/);
    assert.equal(location(await submit(manage,{...reservation(viewer),mode:"finance"},admin,1)).search,"?status=failed");
    sql(`update ksw_access.sessions set expires_at=now()-interval '1 minute' where user_id='${uid}'`);await deny(a);
    await delay(1150);
    const fresh=await authLogin(email);
    sql(`update public.club_members set is_active=false,updated_at=now() where id='${member}'`);await deny(fresh);
    assert.match(await text(manage,admin),/สมาชิกไม่ใช้งาน/);
    assert.equal(location(await submit(manage,{...reservation(email),mode:"finance"},admin,1)).search,"?status=failed");
    sql(`update public.club_members set is_active=true,updated_at=now() where id='${member}'`);await deny(fresh);
    await delay(1150);
    // This third login uses only the final two verification attempts left in the ten-minute window.
    const lastCode=await getCode(email);
    const lastLogin=await submit("/member?step=code",{email,operation:"verify",code:lastCode});
    const live=lastLogin.headers.getSetCookie().find(c=>c.startsWith("ksw-member-session=")).split(";")[0];
    assert.equal((await nav(live)).finance,true);
    assert.equal(location(await submit(manage,{...reservation(email),mode:"revoke"},admin,1)).search,"?status=saved");
    await deny(live);
    assert.equal(sql("select count(*) from auth.users"),"2");
    assert.equal(await nav(admin).then(n=>n.authenticated),true);
    assert.equal(sql("select count(*) from ksw_access.grant_history where actor='auth_email_change'"),"1");
    assert.equal(location(await submit(manage,{...reservation(email),mode:"finance"},admin,2)).search,"?status=saved");
    // Begin a separate deletion scenario with a fresh budget in this disposable DB.
    sql(`delete from ksw_access.attempts where user_id='${uid}'`);
    await delay(1150);
    const atDeletion=await authLogin(email);
    assert.equal((await nav(atDeletion)).finance,true);
    const original=reservation(email);
    sql(`set role auth_owner; delete from auth.users where id='${uid}'`);
    const tomb=reservation(email);
    assert.equal(original.id,tomb.id);assert.notEqual(original.revision,tomb.revision);
    const rights=()=>sql(`select login_enabled or finance_read from club_access_grants where id='${tomb.id}'`);
    assert.equal(rights(),"f");
    assert.equal(sql(`select member_id from club_access_grants where id='${tomb.id}' and user_id is null`),member);
    assert.equal(sql(`select count(*) from ksw_access.sessions where user_id='${uid}'`),"0");
    await deny(atDeletion);
    const recreated=await fetch(fixture+"/auth/v1/admin/users",{method:"POST",
      headers:{authorization:"Bearer "+token("service_role"),"content-type":"application/json"},body:JSON.stringify({email,email_confirm:true})});
    assert.ok(recreated.ok);const replacement=(await recreated.json()).id;assert.notEqual(replacement,uid);
    assert.equal(location(await submit(manage,{target:"viewer",email,finance:"on"},admin)).search,"?status=failed");
    assert.equal(sql(`select count(*) from ksw_access.eligible where user_id='${replacement}'`),"0");
    // Sorted guest is first; only the member form offers recovery.
    const recovery={...tomb,email,verified:"on"};
    assert.equal(location(await submit(manage,{...recovery,verified:""},admin,2)).search,"?status=failed");
    assert.equal(location(await submit(manage,{...recovery,email:viewer},admin,2)).search,"?status=failed");
    assert.equal(location(await submit(manage,recovery,admin,2)).search,"?status=saved");
    assert.equal(sql(`select member_id from club_access_grants where user_id='${replacement}'`),member);
    assert.equal(rights(),"f","manual recovery does not grant access");
    assert.equal(location(await submit(manage,{...reservation(email),mode:"login"},admin,2)).search,"?status=saved");
    assert.equal(sql(`select finance_read from ksw_access.eligible where user_id='${replacement}'`),"f");
    await delay(1150);
    const recoveredSession=await authLogin(email);
    assert.equal((await nav(recoveredSession)).member,true);
    await deny(recoveredSession);await deny(atDeletion);
    const race=randomUUID();
    sql(`insert into club_members values('${race}','Concurrency fixture',true,now())`);
    const concurrent=await Promise.all(["one","two"].map(prefix=>submit(manage,{target:race,email:prefix+"@example.invalid"},admin)));
    assert.deepEqual(concurrent.map(r=>location(r).search).sort(),["?status=failed","?status=saved"]);
    assert.equal(sql("select count(*) from auth.users where email in ('one@example.invalid','two@example.invalid')"),"1");
  }finally{
    try{if(server?.listening){server.closeAllConnections();await new Promise(ok=>server.close(ok));}await app?.close();}
    finally{globalThis.fetch=nativeFetch;docker(["down","--volumes","--remove-orphans"]);}
  }
});
