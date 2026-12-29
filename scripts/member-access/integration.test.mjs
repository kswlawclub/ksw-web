// Requires a loopback build (see runbook). A fresh Compose project owns all test data.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash,createHmac,randomBytes,randomUUID} from "node:crypto";
import {createServer} from "node:http";
import {once} from "node:events";
import {existsSync,readFileSync} from "node:fs";
import {setTimeout as delay} from "node:timers/promises";
import test from "node:test";
import next from "next";
import htmlParser from "next/dist/compiled/node-html-parser/index.js";
import {encodeReply} from "next/dist/compiled/react-server-dom-turbopack/client.node.js";

const lineupOnly=process.env.KSW_LINEUP_ONLY==="1";
test(lineupOnly ? "Independent lineup preferences, built Admin actions + guarded PostgREST" :
  process.env.KSW_FIRST_ACCESS_ONLY==="1" ? "First protected member access, real browser + PostgREST + safeupdate" :
  process.env.KSW_ACTIVITY_ONLY==="1" ? "Activity Center, local PostgREST + safeupdate + Mailpit" :
  process.env.KSW_EMAIL_INTAKE_ONLY==="1" ? "temporary intake, guarded Admin and disposable provider (no OTP)" :
  "real GoTrue OTP, private registry and built Next forms / Finance access",async()=>{
  const otpBrowserOnly=process.env.KSW_MEMBER_OTP_BROWSER_ONLY==="1";
  const replaceOnly=process.env.KSW_MEMBER_REPLACEMENT_ONLY==="1";
  const recoveryOnly=process.env.KSW_MEMBER_RECOVERY_ONLY==="1";
  if(recoveryOnly) assert.ok(![".env",".env.local",".env.production",".env.production.local"].some(path=>existsSync(path)));
  const hubOnly=process.env.KSW_MEMBER_HUB_ONLY==="1";
  const intakeOnly=process.env.KSW_EMAIL_INTAKE_ONLY==="1";
  const activityOnly=process.env.KSW_ACTIVITY_ONLY==="1" || process.env.KSW_FIRST_ACCESS_ONLY==="1";
  delete process.env.KSW_ACTIVITY_CENTER_ENABLED;
  if (intakeOnly || activityOnly || lineupOnly) assert.ok(process.env.KSW_TEST_SAFEUPDATE_SO && existsSync(process.env.KSW_TEST_SAFEUPDATE_SO),
    "Intake requires a trusted PostgreSQL 17 Alpine safeupdate library. See docs/evidence/issue-156/INCIDENT.md");
  delete process.env.KSW_EMAIL_INTAKE_ENABLED;
  const navigationOnly=lineupOnly || activityOnly || intakeOnly || hubOnly || process.env.KSW_NAVIGATION_ONLY==="1";
  delete process.env.KSW_MEMBER_HUB_ENABLED;
  if(navigationOnly) assert.ok(![".env",".env.local",".env.production",".env.production.local"].some(path=>existsSync(path)));
  if(replaceOnly) assert.ok(![".env",".env.local",".env.production",".env.production.local"].some(path=>existsSync(path)),
    "replacement test requires isolated loopback build");
  if(otpBrowserOnly){
    assert.ok(!["KSW_MEMBER_UPGRADE_ONLY","KSW_MEMBER_BROWSER_ONLY","KSW_MEMBER_BROWSER_REENABLED"]
      .some(key=>process.env[key]==="1"),"select only the focused OTP browser mode");
    assert.ok(![".env",".env.local",".env.production",".env.production.local"].some(path=>existsSync(path)),
      "use the disposable loopback build without hosted environment files");
  }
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
  let tacticalReads=0, profileReads=0;
  if(lineupOnly || activityOnly || intakeOnly || hubOnly || replaceOnly) console.log("Disposable KSW fixture:",project);
  globalThis.fetch=(input,init)=>{
    const {origin,pathname}=new URL(input instanceof Request?input.url:input);
    assert.ok(origin===fixture || origin===base,"non-fixture HTTP blocked");
    if(intakeOnly && origin===fixture && pathname==="/auth/v1/admin/users" &&
        typeof init?.body==="string" && JSON.parse(init.body).email==="provider-failure@example.invalid")
      return Promise.resolve(Response.json({message:"Synthetic provider failure"},{status:503}));
    if(hubOnly && origin===fixture && pathname==="/rest/v1/club_members"){
      const url=new URL(input instanceof Request?input.url:input);
      if(url.searchParams.get("select")==="nickname,membership_type") profileReads++;
    }
    // The isolated navigation fixture predates Team Center: its only opponent is unclassified.
    if(navigationOnly && origin===fixture && pathname==="/rest/v1/team_admin_classifications"){
      tacticalReads++;
      assert.equal(init?.method ?? input?.method ?? "GET","GET");
      const headers=new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      assert.equal(headers.get("authorization"),"Bearer "+process.env.SUPABASE_SERVICE_ROLE_KEY);
      return Response.json([],{headers:{"Content-Range":"*/0"}});
    }
    if(navigationOnly && origin===fixture && /^\/rest\/v1\/(club_members|teams|club_member_football_ratings)$/.test(pathname)){
      const headers=new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      if(headers.get("authorization")==="Bearer fixture-only"){
        tacticalReads++;
        headers.set("authorization","Bearer "+token("anon"));
        return nativeFetch(input,{...init,headers});
      }
    }
    return nativeFetch(input,init);
  };
  const member=randomUUID(), email="member@example.invalid", viewer="guest@example.invalid";
  const exp=String(Date.now()+300_000);
  const admin="ksw-admin-session="+exp+"."+createHmac("sha256",adminSecret).update(exp).digest("hex");
  try{
    docker(["up","-d","--pull","never"]);
    await until(async()=>(await fetch(fixture+"/auth/v1/health")).ok,"Auth");
    if (intakeOnly || activityOnly || lineupOnly) {
      // Match the connection that handles RPCs, not just the fixture's SQL console.
      docker(["cp",process.env.KSW_TEST_SAFEUPDATE_SO,"db:/usr/local/lib/postgresql/safeupdate.so"]);
      sql("alter role authenticator set session_preload_libraries='safeupdate'");
      docker(["restart","-t","1","rest"]);
    }
    sql(readFileSync("supabase/migrations/20261205083708_club_member_access.sql","utf8"));
    sql(readFileSync("supabase/migrations/20261205140000_member_session_lifetime.sql","utf8"));
    const migration=readFileSync("supabase/migrations/20261205160000_member_access_enrollment_revision.sql","utf8");
    const wrong="legacy-typo@example.invalid";
    const legacyMember=randomUUID();
    if(process.env.KSW_MEMBER_UPGRADE_ONLY==="1" || process.env.KSW_MEMBER_BROWSER_ONLY==="1"){
      sql(`insert into club_members values('${legacyMember}','Legacy fixture',true,now());
        insert into club_access_grants(member_id,email) values('${legacyMember}','${wrong}')`);
      const response=await fetch(fixture+"/auth/v1/admin/users",{method:"POST",
        headers:{authorization:"Bearer "+token("service_role"),"content-type":"application/json"},
        body:JSON.stringify({email:wrong,email_confirm:true})});
      assert.ok(response.ok,"real GoTrue administrative creation");
      const {id}=await response.json();
      sql(`update club_access_grants set user_id='${id}',login_enabled=true,finance_read=true where member_id='${legacyMember}'`);
      assert.equal(sql(`select club_access_attempt('${wrong}','send')`),"t");
      const sent=await fetch(fixture+"/auth/v1/otp",{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({email:wrong,create_user:false})});
      assert.ok(sent.ok,"pending OTP only to local Mailpit");
      sql(`update club_access_grants set login_enabled=false,finance_read=false where member_id='${legacyMember}'`);
      assert.equal(sql(`select last_sign_in_at is null from auth.users where id='${id}'`),"t");
    }
    sql(migration);
    sql(readFileSync("supabase/migrations/20261207124424_member_used_email_replacement.sql","utf8"));
    sql(readFileSync("supabase/migrations/20261212000100_tactical_studio_access.sql","utf8"));
    const recoveryMigration=readFileSync("supabase/migrations/20261213034640_member_canceled_enrollment_recovery.sql","utf8");
    if(!recoveryOnly) sql(recoveryMigration);
    if(!recoveryOnly && !navigationOnly && !replaceOnly && !otpBrowserOnly && process.env.KSW_MEMBER_BROWSER_ONLY!=="1" && process.env.KSW_MEMBER_UPGRADE_ONLY!=="1")
      sql(readFileSync("scripts/member-access/enrollment-revision.test.sql","utf8"));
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
      await verifyBrowser({base,fixture,admin,sql,until,legacyMember});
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
      if(fields.operation==="verify") {
        const flow=html.match(/name="flow" value="([a-f0-9]{32})"/)?.[1];
        assert.ok(flow,"verification form has a challenge reference");
        body.set("flow",flow);
      }
      const r=await fetch(base+path,{method:"POST",headers:{cookie,origin:base},body,redirect:"manual"});
      assert.equal(r.status,303,"form redirect for "+path);return r;
    }
    const location=r=>new URL(r.headers.get("location"),base);
    const manage="/admin/members/access";
    // Use the built action manifest/React encoder: Admin forms now return inline results, not redirects.
    const manifest=JSON.parse(readFileSync(".next/server/server-reference-manifest.json","utf8"));
    async function manageAccess(fields,name="saveAccess",cookie=admin){
      const id=Object.entries(manifest.node).find(([,v])=>v.exportedName===name && v.filename?.endsWith(name.endsWith("Intake") ? "admin/members/access/intake-actions.ts" : "admin/members/access/actions.ts"))?.[0];
      assert.ok(id,"built Admin action: "+name);
      const form=fields instanceof FormData ? fields : new FormData();
      if(form!==fields)for(const [k,v] of Object.entries(fields))form.set(k,v);
      const res=await fetch(base+manage,{method:"POST",headers:{cookie,origin:base,"Next-Action":id,accept:"text/x-component"},
        body:await encodeReply([form]),redirect:"manual"});
      if(cookie!==admin){
        assert.equal(res.status,307);
        assert.equal(location(res).pathname,"/admin/login");
        return;
      }
      assert.equal(res.status,200,"Admin action response");
      const chunks=(await res.text()).split("\n").flatMap(line=>{
        try{return [JSON.parse(line.slice(line.indexOf(":")+1))];}catch{return [];}
      });
      const outcome=chunks.find(v=>typeof v?.ok==="boolean" && typeof v.message==="string");
      assert.ok(outcome,"Admin action produced structured feedback: "+name);
      return outcome;
    }
    if(intakeOnly){
      const { verifyIntake } = await import("./email-intake-fixture.mjs");
      await verifyIntake({base,admin,fixture,sql,member,get,until,token,manageAccess});
      return;
    }
    if(recoveryOnly){
      const {checkRecovery}=await import("./canceled-recovery.mjs");
      await checkRecovery({manageAccess,member,base,admin,sql,fixture,installRecovery:async()=>{
        sql(recoveryMigration);sql("notify pgrst,'reload schema'");
        await until(async()=>(await fetch(fixture+"/rest/v1/rpc/club_access_canceled_recovery",{method:"POST",
          headers:{authorization:"Bearer "+token("service_role"),"content-type":"application/json"},
          body:JSON.stringify({p_member:member,p_email:"schema-probe@example.invalid"})})).ok,"Recovery schema");
      }});
      return;
    }
    if(otpBrowserOnly){
      for(const [target,address,level] of [[member,email,"finance"],["viewer",viewer,"member"]]){
        assert.equal((await manageAccess({target,email:address,level,verified:"on"})).ok,true,"synthetic enrollment");
      }
      const {verifyOtpBrowser}=await import("./otp-browser.mjs");
      await verifyOtpBrowser({base,fixture,until,email,viewer,sql,admin});
      return;
    }
    const reservation=address=>JSON.parse(sql(`select json_build_object('id',id,'revision',revision,'email',email)
      from club_access_grants where email='${address}'`));
    if(process.env.KSW_MEMBER_UPGRADE_ONLY==="1"){
      const right="replacement@example.invalid";
      const id=sql(`select user_id from club_access_grants where email='${wrong}'`);
      assert.equal(sql(`set role service_role; select club_access_retire_unused(id,revision,email,'${right}')
        from club_access_grants where email='${wrong}'`),"legacy_review","legacy replacement requires independent re-verification");
      // Model a witnessed revoked grant that was enabled again after the V1.2 upgrade.
      sql(`update club_access_grants set login_enabled=true,finance_read=true where email='${wrong}'`);
      const proposed={...reservation(wrong),email:right,level:"member"};
      assert.equal((await manageAccess(proposed)).ok,false,"never assume attestation");
      assert.equal((await manageAccess({...proposed,verified:"on"})).ok,true,"one save performs the reviewed replacement");
      assert.equal(sql(`select count(*) from auth.users where id='${id}'`),"1");
      assert.equal(sql(`select count(*) from ksw_access.eligible where email='${wrong}'`),"0");
      assert.equal(sql(`select count(*) from club_access_admin_list() where member_id='${legacyMember}'
        and email='${right}' and status='eligible' and login_enabled and not finance_read`),"1","finance is not transferred");
      return;
    }
    for(const [target,address,level] of [[member,email,"finance"],["viewer",viewer,"member"]]){
      assert.equal((await manageAccess({target,email:address,level,verified:"on"})).ok,true);
    }
    assert.equal((await manageAccess({target:"viewer",email,level:"finance",verified:"on"})).ok,false);
    assert.equal((await manageAccess({target:member,email:"unused@example.invalid",level:"member",verified:"on"})).ok,false);
    assert.equal(sql("select count(*) from auth.users"),"2","duplicate member does not create an Auth account");
    assert.equal(sql("select count(*) from club_access_grants"),"2");
    const unknown=await submit("/member",{email:"absent@example.invalid",operation:"send"});
    const flows=new Map();
    const verifyCode=(address,code)=>submit("/member?step=code",{operation:"verify",code},flows.get(address));
    const getCode=async(address)=>{
      const old=new Set((await (await fetch(fixture+"/mail/api/v1/messages")).json()).messages.map(m=>m.ID));
      const r=await submit("/member",{email:address,operation:"send"});assert.equal(location(r).href,location(unknown).href);
      const pending=r.headers.getSetCookie().find(c=>c.startsWith("ksw-member-otp-flow="));
      assert.ok(pending,"request established a browser flow");
      flows.set(address,pending.split(";")[0]);
      const id=await until(async()=>{
        const {messages}=await (await fetch(fixture+"/mail/api/v1/messages")).json();
        return messages.find(m=>!old.has(m.ID)&&m.To.some(t=>t.Address===address))?.ID;
      },"captured OTP");
      const message=await (await fetch(fixture+"/mail/api/v1/message/"+id)).json();
      const code=message.HTML.match(/test code:\s*(\d+)/)?.[1];assert.ok(code,"OTP template delivered");
      return code;
    };
    const authLogin=async(address,expectedPath)=>{
      const code=await getCode(address);
      const verify=val=>verifyCode(address,val);
      assert.equal(location(await verify(code==="000000"?"000001":"000000")).search,"?step=retry");
      const ok=await verify(code);
      if(expectedPath) assert.equal(location(ok).pathname,expectedPath);
      const cookie=ok.headers.getSetCookie().find(c=>c.startsWith("ksw-member-session="));
      for(const attribute of [/; HttpOnly/i,/; Secure/i,/; SameSite=lax/i,/; Path=\/(;|$)/i]) assert.match(cookie,attribute);
      const pair=cookie.split(";")[0], value=pair.slice("ksw-member-session=".length);
      assert.ok(/^[0-9a-f]{64}$/.test(value));
      const hash=createHash("sha256").update(value).digest("hex");
      const deadline=sql(`select extract(epoch from t.expires_at)::bigint from ksw_access.sessions t
        join auth.sessions s on s.id=t.session_id where t.digest='${hash}'
        and t.expires_at=date_trunc('second',s.created_at+interval '4320 hours')`);
      assert.ok(deadline);
      assert.equal(Date.parse(/Expires=([^;]+)/i.exec(cookie)[1]),Number(deadline)*1000);
      assert.equal(location(await verify(code)).search,"?step=retry");
      return pair;
    };
    const a=await authLogin(email,"/club-finance"), b=await authLogin(viewer,"/member");
    assert.deepEqual(await nav(a),{authenticated:false,member:true,finance:true,tactical:true,memberAccessEnabled:true});
    assert.deepEqual(await nav(b),{authenticated:false,member:true,finance:false,tactical:false,memberAccessEnabled:true});
    if(lineupOnly){
      const {verifyLineup}=await import("./lineup-fixture.mjs");
      await verifyLineup({sql,get,nav,base,member,email,admin,a,b,fixture,until,token,authLogin,manifest,encodeReply});
      return;
    }
    if(activityOnly){
      const {verifyActivities}=await import("./activity-fixture.mjs");
      await verifyActivities({sql,get,base,member,admin,a,b,fixture,until,token,manageAccess,authLogin});
      return;
    }
    if(navigationOnly){
      // The navigation and Hub fixtures also load Studio with pre-existing members.
      sql("alter table club_members alter column is_active set not null, alter column lineup_enabled set not null");
      sql(readFileSync("supabase/migrations/20261228165908_member_lineup_preferences.sql","utf8"));
    }
    if(hubOnly){
      const {verifyHub}=await import("./hub-fixture.mjs");
      await verifyHub({sql,get,nav,submit,authLogin,base,member,email,viewer,admin,a,b,fixture,until,
        reservation,manageAccess,reads:()=>profileReads});
      return;
    }
    if(navigationOnly){
      const {verifyNavigation}=await import("./navigation-fixture.mjs");
      await verifyNavigation({sql,get,nav,submit,authLogin,base,member,email,viewer,admin,a,b,reads:()=>tacticalReads});
      return;
    }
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
    if(replaceOnly){
      const old=reservation(email), next="verified@example.invalid", final="disabled@example.invalid";
      const unusedPerson=randomUUID();
      sql(`insert into club_members values('${unusedPerson}','Unused synthetic member',true,now())`);
      assert.equal((await manageAccess({target:unusedPerson,email:"unused-entry@example.invalid",level:"none",verified:"on"})).ok,true);
      assert.equal((await manageAccess({...reservation("unused-entry@example.invalid"),email:"unused-fixed@example.invalid",level:"none",verified:"on"})).ok,true);
      assert.equal((await manageAccess(reservation("unused-fixed@example.invalid"),"cancelAccess")).ok,true);
      const proposed={...old,email:next,level:"member",verified:"on"};
      const memberBefore=sql(`select row_to_json(m) from club_members m where id='${member}'`);
      const ledgerBefore=sql("select club_cashbook_history()");
      const oldUid=sql(`select user_id from club_access_grants where id='${old.id}'`);
      const oldSession=sql(`select id from auth.sessions where user_id='${oldUid}' limit 1`);
      assert.equal((await manageAccess(old,"cancelAccess")).ok,false);
      assert.equal((await manageAccess({...proposed,verified:""})).ok,false);
      assert.equal((await manageAccess({...proposed,email:viewer})).ok,false);
      const occupied="occupied@example.invalid";
      assert.ok((await fetch(fixture+"/auth/v1/admin/users",{method:"POST",
        headers:{authorization:"Bearer "+token("service_role"),"content-type":"application/json"},
        body:JSON.stringify({email:occupied,email_confirm:true})})).ok);
      assert.equal((await manageAccess({...proposed,email:occupied})).ok,false);
      sql(`update club_members set is_active=false where id='${member}'`);
      assert.equal((await manageAccess(proposed)).ok,false);
      sql(`update club_members set is_active=true where id='${member}'`);
      await delay(1150);
      const device2=await authLogin(email);
      assert.ok((await nav(a)).finance && (await nav(device2)).finance);
      await delay(1150);
      const outstanding=await getCode(email);
      const competing=await Promise.all([manageAccess(proposed),manageAccess(proposed)]);
      assert.deepEqual(competing.map(r=>r.ok).sort(),[false,true]);
      assert.equal((await manageAccess({...old,level:"finance"})).ok,false);
      for(const cookie of [a,device2]){
        assert.equal((await nav(cookie)).member,false); await deny(cookie);
      }
      assert.equal(location(await verifyCode(email,outstanding)).search,"?step=retry");
      assert.equal(sql(`select club_access_start_persistent('${oldUid}','${email}','${oldSession}',repeat('a',64)) is null`),"t");
      assert.equal(sql(`select club_access_attempt('${email}','send')`),"f");
      const signedIn=await authLogin(next);
      assert.deepEqual(await nav(signedIn),{authenticated:false,member:true,finance:false,tactical:true,memberAccessEnabled:true});
      await deny(signedIn);
      assert.equal(location(await get(manage,signedIn)).pathname,"/admin/login");
      assert.equal((await manageAccess({...reservation(next),email,level:"finance",verified:"on"})).ok,false);
      sql(`create function fixture_pause_bind() returns trigger language plpgsql as $$
        begin raise exception 'synthetic private fault'; end $$;
        create trigger fixture_pause before update of user_id on club_access_grants
        for each row when (new.email='${final}') execute function fixture_pause_bind()`);
      const disabled={...reservation(next),email:final,level:"none",verified:"on"};
      const pending=await manageAccess(disabled);
      assert.equal(pending.ok,false); assert.doesNotMatch(pending.message,/synthetic private/);
      assert.deepEqual(pending.resume,reservation(final));
      assert.equal((await nav(signedIn)).member,false);
      assert.equal(sql(`select count(*) from ksw_access.eligible where member_id='${member}'`),"0");
      sql("drop trigger fixture_pause on club_access_grants");
      assert.equal((await manageAccess({...pending.resume,level:"none",verified:"on"})).ok,true);
      assert.equal(sql(`select club_access_attempt('${final}','send')`),"f");
      assert.equal(sql(`select count(*) from auth.users where email='${final}'`),"1");
      assert.equal(sql(`select count(*) from club_access_grants where retired_member_id='${member}' and retirement_basis='used_member_reverified'`),"2");
      assert.equal((await manageAccess({...reservation(final),level:"finance"})).ok,true);
      const finalSession=await authLogin(final);
      await deny(signedIn); assert.equal((await nav(signedIn)).member,false);

      const safeStatement=async cookie=>{
        const response=await get("/club-finance?period=all",cookie);
        assert.equal(response.status,200);
        const html=await response.text();
        assert.doesNotMatch(html,/NEVER_PROJECT|PRIVATE_CATEGORY|shared_admin|fixture-(?:seed|post)|private_note|เฉพาะผู้ดูแล|example\.invalid/);
        const main=htmlParser.parse(html).querySelector("main");
        const current=main.querySelector('[aria-labelledby="current-fund"] p').text;
        const metrics=main.querySelectorAll("dl dt, dl dd").map(el=>el.text);
        const rows=main.querySelectorAll('[aria-labelledby="statement-rows"] tbody tr').map(el=>el.text);
        assert.equal(current,"฿1.50");
        assert.deepEqual(metrics,["ยอดยกมา","฿0.00","รายรับ","+฿1.50","รายจ่าย","฿0.00","ยอดคงเหลือ","฿1.50"]);
        assert.equal(rows.length,1); assert.match(rows[0],/Synthetic receipt/); assert.match(rows[0],/\+฿1\.50คงเหลือ ฿1\.50/);
        return {current,metrics,rows};
      };
      const beforeFinance=await safeStatement(finalSession), finance="finance-replacement@example.invalid";
      assert.equal((await manageAccess({...reservation(final),email:finance,level:"finance",verified:"on"})).ok,true);
      const financeSession=await authLogin(finance);
      assert.deepEqual(await nav(financeSession),{authenticated:false,member:true,finance:true,tactical:true,memberAccessEnabled:true});
      assert.deepEqual(await safeStatement(financeSession),beforeFinance);
      assert.equal(sql(`select member_id from club_access_grants where email='${finance}'`),member);
      for(const path of [manage,"/admin/finance"]) assert.equal(location(await get(path,financeSession)).pathname,"/admin/login");
      assert.equal((await nav(finalSession)).member,false); await deny(finalSession);
      for(const op of ["send","verify"]) assert.equal(sql(`select club_access_attempt('${final}','${op}')`),"f");
      console.log("PASS explicit Finance replacement: fresh OTP, identical safe statement and summary, no Admin access, retired session and address denied");

      const contended="contended@example.invalid";
      sql(`create trigger fixture_pause before update of user_id on club_access_grants
        for each row when (new.email='${contended}') execute function fixture_pause_bind()`);
      const held=await manageAccess({...reservation(finance),email:contended,level:"member",verified:"on"});
      assert.deepEqual(held.resume,reservation(contended)); assert.equal((await nav(financeSession)).member,false);
      sql("drop trigger fixture_pause on club_access_grants");
      // A provider challenge issued independently while the child was disabled
      // cannot be grandfathered into the new binding by a retry.
      assert.ok((await fetch(fixture+"/auth/v1/otp",{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({email:contended,create_user:false})})).ok);
      assert.equal((await manageAccess({...held.resume,level:"member",verified:"on"})).ok,false);
      assert.equal(sql(`select user_id is null and not login_enabled from club_access_grants where email='${contended}'`),"t");
      assert.equal(sql(`select row_to_json(m) from club_members m where id='${member}'`),memberBefore);
      assert.equal(sql("select club_cashbook_history()"),ledgerBefore);
      console.log("PASS used-member replacement: conflicting provider/reservation, inactive, two devices, stale OTP/issuer, concurrent save, fresh login, no Finance/Admin, interrupted bind, disabled retry, immutable member and ledger");
      return;
    }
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
    assert.equal((await manageAccess({...previous,level:"finance"})).ok,true);
    assert.equal((await manageAccess({...previous,level:"member"})).ok,false);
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
    const expiredOtp=await verifyCode(viewer,expiring);
    assert.equal(location(expiredOtp).search,"?step=retry");
    assert.equal(sql(`select public.club_access_attempt('${viewer}','send')`),"f","send budget exhausted");
    sql(`set role auth_owner; update auth.users set email='changed@example.invalid' where id='${guestId}'`);
    assert.equal(sql(`select login_enabled or finance_read from club_access_grants where user_id='${guestId}'`),"f");
    assert.match(await text(manage,admin),/ยืนยันบัญชีเดิมไม่ได้/);
    assert.equal((await manageAccess({...reservation(viewer),level:"finance"})).ok,false);
    sql(`update ksw_access.sessions set expires_at=now()-interval '1 minute' where user_id='${uid}'`);await deny(a);
    await delay(1150);
    const fresh=await authLogin(email);
    sql(`update public.club_members set is_active=false,updated_at=now() where id='${member}'`);await deny(fresh);
    assert.match(await text(manage,admin),/สมาชิกไม่ใช้งาน/);
    assert.equal((await manageAccess({...reservation(email),level:"finance"})).ok,false);
    sql(`update public.club_members set is_active=true,updated_at=now() where id='${member}'`);await deny(fresh);
    await delay(1150);
    // This third login uses only the final two verification attempts left in the ten-minute window.
    const lastCode=await getCode(email);
    const lastLogin=await verifyCode(email,lastCode);
    const live=lastLogin.headers.getSetCookie().find(c=>c.startsWith("ksw-member-session=")).split(";")[0];
    assert.equal((await nav(live)).finance,true);
    assert.equal((await manageAccess({...reservation(email),level:"none"})).ok,true);
    await deny(live);
    assert.equal(sql("select count(*) from auth.users"),"2");
    assert.equal(await nav(admin).then(n=>n.authenticated),true);
    assert.equal(sql("select count(*) from ksw_access.grant_history where actor='auth_email_change'"),"1");
    assert.equal((await manageAccess({...reservation(email),level:"finance"})).ok,true);
    await deny(live); // Regrant cannot revive an old cookie.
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
    assert.equal((await manageAccess({target:"viewer",email,level:"finance",verified:"on"})).ok,false);
    assert.equal(sql(`select count(*) from ksw_access.eligible where user_id='${replacement}'`),"0");
    // Same-address recovery requires fresh attestation and an explicitly selected level.
    const recovery={...tomb,email,verified:"on",level:"none"};
    assert.equal((await manageAccess({...recovery,verified:""})).ok,false);
    assert.equal((await manageAccess({...recovery,email:viewer})).ok,false);
    const recovered=await manageAccess(recovery);
    assert.equal(recovered.ok,true,recovered.message);
    assert.equal(sql(`select member_id from club_access_grants where user_id='${replacement}'`),member);
    assert.equal(rights(),"f","manual recovery does not grant access");
    assert.equal((await manageAccess({...reservation(email),level:"member"})).ok,true);
    assert.equal(sql(`select finance_read from ksw_access.eligible where user_id='${replacement}'`),"f");
    await delay(1150);
    const recoveredSession=await authLogin(email);
    assert.equal((await nav(recoveredSession)).member,true);
    await deny(recoveredSession);await deny(atDeletion);
    const race=randomUUID();
    sql(`insert into club_members values('${race}','Concurrency fixture',true,now())`);
    const concurrent=await Promise.all(["one","two"].map(prefix=>manageAccess({target:race,email:prefix+"@example.invalid",level:"member",verified:"on"})));
    assert.deepEqual(concurrent.map(r=>r.ok).sort(),[false,true]);
    assert.equal(sql("select count(*) from auth.users where email in ('one@example.invalid','two@example.invalid')"),"1");

    const durable="persistent@example.invalid";
    assert.equal((await manageAccess({target:"viewer",email:durable,level:"finance",verified:"on"})).ok,true);
    const first=await authLogin(durable);
    await delay(1150);
    const second=await authLogin(durable);
    assert.ok(first!==second);
    const hashOf=c=>createHash("sha256").update(c.split("=")[1]).digest("hex");
    const hash=hashOf(first);
    const sid=sql(`select session_id from ksw_access.sessions where digest='${hash}'`);
    const who=sql(`select user_id from ksw_access.sessions where digest='${hash}'`);
    const mint=`public.club_access_start_persistent('${who}','${durable}','${sid}','${hash}')`;
    // Roll back the fixture clock after every case. Check both issuer and read gate.
    for(const [offset,expected] of [["1 second","t"],["0 seconds","f"],["-1 second","f"]]){
      assert.equal(sql(`begin; delete from ksw_access.sessions where digest='${hash}';
        update auth.sessions set created_at=date_trunc('second',now())-interval '4320 hours'+interval '${offset}' where id='${sid}';
        select ${mint} is not null; select exists(select from club_access_current('${hash}')); rollback;`),[expected,expected].join("\n"));
    }
    assert.equal(sql(`begin; delete from ksw_access.sessions where digest='${hash}';
      update auth.sessions set not_after=date_trunc('second',now())+interval '2 minutes' where id='${sid}';
      select ${mint} = date_trunc('second',now())+interval '2 minutes';
      update auth.sessions set not_after=now() where id='${sid}';
      select exists(select from club_access_current('${hash}')); rollback;`),"t\nf");
    const deadlineBefore=sql(`select expires_at from ksw_access.sessions where digest='${hash}'`);
    await submit("/member",{},second);await deny(second);
    assert.equal((await nav(first)).finance,true,"logout is local to one browser");

    await delay(1150);
    const code=await getCode(durable);
    const provider=await fetch(fixture+"/auth/v1/verify",{method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({email:durable,token:code,type:"email"})});
    assert.ok(provider.ok);
    const verified=await provider.json();
    const claims=JSON.parse(Buffer.from(verified.access_token.split(".")[1],"base64url").toString());
    assert.ok(claims.sub===who && claims.exp-claims.iat===12);
    const device="ksw-member-session="+randomBytes(32).toString("hex");
    assert.ok(sql(`select club_access_start_persistent('${who}','${durable}','${claims.session_id}','${hashOf(device)}')`));
    assert.equal((await nav(device)).finance,true);
    assert.ok((await fetch(fixture+"/auth/v1/logout?scope=local",{method:"POST",
      headers:{authorization:"Bearer "+verified.access_token}})).ok);
    await deny(device);
    // First browser signed in BEFORE this third GoTrue JWT was issued.
    await delay(Math.max(0,claims.exp*1000+100-Date.now()));
    const nextRead=await get("/api/admin/session",first);
    assert.equal((await nextRead.json()).finance,true,"persistent browser survives the original JWT");
    assert.ok(!nextRead.headers.getSetCookie().some(c=>c.startsWith("ksw-member-session=")));
    assert.equal(sql(`select expires_at from ksw_access.sessions where digest='${hash}'`),deadlineBefore);
    // New budget in the disposable DB only: keep two genuinely live devices at revocation.
    sql(`delete from ksw_access.attempts where user_id='${who}'`);
    const other=await authLogin(durable);
    assert.equal((await nav(other)).finance,true);
    sql(`update club_access_grants set login_enabled=false,finance_read=false where user_id='${who}'`);
    await deny(first);await deny(other);
    sql(`update club_access_grants set login_enabled=true,finance_read=true where user_id='${who}'`);
    await deny(first);await deny(other);await deny(second);await deny(device);

    // An OTP send is not proof of successful authentication. Retiring its reservation
    // must deny the old code, preserve the person, and never transfer access.
    const typo="misspelled@example.invalid",right="corrected@example.invalid",person=randomUUID();
    sql(`insert into public.club_members values('${person}','Synthetic correction',true,now())`);
    assert.equal((await manageAccess({target:person,email:typo,level:"finance",verified:"on"})).ok,true);
    const pendingCode=await getCode(typo), oldRow=reservation(typo);
    const correction={...oldRow,email:right,level:"finance",verified:"on"};
    assert.equal((await manageAccess({...correction,email:durable})).ok,false);
    assert.equal((await manageAccess({...correction,verified:""})).ok,false);
    const competing=await Promise.all([manageAccess(correction),manageAccess(correction)]);
    assert.deepEqual(competing.map(v=>v.ok).sort(),[false,true]);
    assert.equal(sql(`select count(*) from ksw_access.eligible where email='${typo}'`),"0");
    assert.equal((await manageAccess({target:"viewer",email:typo,level:"finance",verified:"on"})).ok,false);
    const rejected=await verifyCode(typo,pendingCode);
    assert.equal(location(rejected).search,"?step=retry");
    assert.ok(!rejected.headers.getSetCookie().some(c=>c.startsWith("ksw-member-session=")));
    assert.equal(sql(`select login_enabled and finance_read from public.club_access_grants where email='${right}'`),"t","one Save applies only the explicitly selected level");
    const corrected=await authLogin(right);assert.equal((await nav(corrected)).finance,true);
    await submit("/member",{},corrected);await deny(corrected);
    assert.equal((await manageAccess({...reservation(right),confirmed:"on"},"cancelAccess")).ok,false);
    assert.equal((await manageAccess({...reservation(right),email:"used-correction@example.invalid",level:"member",verified:"on"})).ok,true);
    assert.equal(sql("select member_id from public.club_access_grants where email='used-correction@example.invalid'"),person);

    // Interrupt binding after retirement and provider creation, only in this disposable DB.
    const interrupted="correct-me@example.invalid", retryAddress="retry-binding@example.invalid";
    assert.equal((await manageAccess({target:"viewer",email:interrupted,level:"member",verified:"on"})).ok,true);
    assert.equal((await manageAccess({...reservation(interrupted),level:"none"})).ok,true);
    sql(`create function fixture_fail_bind() returns trigger language plpgsql as $$
      begin if new.email='${retryAddress}' and new.user_id is not null then raise exception 'fixture'; end if;
      return new; end $$;
      create trigger fixture_fail_bind before update on public.club_access_grants for each row execute function fixture_fail_bind()`);
    const interruptedSave=await manageAccess({...reservation(interrupted),email:retryAddress,level:"member",verified:"on"});
    assert.equal(interruptedSave.ok,false);
    assert.deepEqual(interruptedSave.resume,reservation(retryAddress));
    assert.equal(sql(`select count(*) from ksw_access.eligible where email in ('${interrupted}','${retryAddress}')`),"0");
    sql("drop trigger fixture_fail_bind on public.club_access_grants");
    assert.equal((await manageAccess({...interruptedSave.resume,level:"member",verified:"on"})).ok,true);
    assert.equal(sql(`select email from ksw_access.eligible where email in ('${interrupted}','${retryAddress}') and not finance_read`),retryAddress);

    // GoTrue can apply admin metadata after its initial INSERT. Prove the receipt
    // comes from account creation, not an unrelated identity sharing an email.
    const partial="interrupted@example.invalid";
    const partialId=sql(`insert into club_access_grants(email) values('${partial}') returning id`);
    const partialAuth=await fetch(fixture+"/auth/v1/admin/users",{method:"POST",
      headers:{authorization:"Bearer "+token("service_role"),"content-type":"application/json"},
      body:JSON.stringify({email:partial,email_confirm:true,app_metadata:{ksw_enrollment_id:partialId}})});
    assert.ok(partialAuth.ok);
    assert.equal(sql(`select created_for from ksw_access.identity_addresses where email='${partial}'`),partialId);
    assert.equal((await manageAccess({...reservation(partial),confirmed:"on"},"cancelAccess")).ok,true);
  }finally{
    try{if(server?.listening){server.closeAllConnections();await new Promise(ok=>server.close(ok));}await app?.close();}
    finally{globalThis.fetch=nativeFetch;docker(["down","--volumes","--remove-orphans"]);
      assert.equal(docker(["ps","--all","--quiet"]).trim(),"","fixture containers released");}
  }
});
