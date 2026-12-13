// Only called by the disposable, loopback GoTrue/Postgres/Next fixture. No OTP requests.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createRequire} from "node:module";

export async function checkRecovery({manageAccess,member,base,admin,sql,fixture,installRecovery}) {
  const old="wrong@example.invalid", email="corrected@example.invalid";
  const create=(target,address,level="none")=>manageAccess({target,email:address,level,verified:"on"});
  const row=address=>JSON.parse(sql(`select json_build_object('id',id,'revision',revision,'email',email)
    from club_access_grants where email='${address}' and retired_at is null`));
  assert((await create(member,old)).ok);
  assert((await manageAccess({...row(old),email,level:"finance",verified:"on"})).ok);
  const corrected=row(email), uid=sql(`select user_id from club_access_grants where id='${corrected.id}'`);
  assert((await manageAccess(corrected,"cancelAccess")).ok);
  const tombstones=()=>sql(`select jsonb_agg(to_jsonb(g) order by id) from club_access_grants g where retired_member_id='${member}'`);
  const before=tombstones();
  assert.throws(()=>sql(`set role service_role;insert into club_access_grants(member_id,email) values('${member}','${email}')`),
    /Identity unavailable|duplicate key/,"released schema denies the canceled address before provisioning");
  assert(!(await create(member,email)).ok);
  await installRecovery();
  assert.equal(before,tombstones(),"upgrading does not rewrite any existing reservation");
  const offer=await create(member,email,"finance");
  assert(!offer.ok && offer.recovery,"a retry offers explicit recovery, never silently restores the selected Finance level");
  const fields={target:member,email,level:"none",verified:"on",source:offer.recovery.id,sourceRevision:offer.recovery.revision};
  const recover=patch=>manageAccess({...fields,...patch},"recoverCanceledAccess");
  const other=randomUUID();sql(`insert into club_members values('${other}','Other synthetic member',true,now())`);
  for(const patch of [{target:other},{target:"viewer"},{email:old},{level:"finance"},{verified:""},{sourceRevision:corrected.revision}])
    assert.equal((await recover(patch)).ok,false);
  assert.equal((await create(other,email)).recovery,undefined);
  assert.equal((await create(member,old)).recovery,undefined,"a superseded grant is not a cancellation");
  sql(`update club_members set is_active=false where id='${member}'`);
  assert(!(await recover({})).ok);sql(`update club_members set is_active=true where id='${member}'`);
  const snapshot=()=>sql("select count(*) from ksw_access.canceled_recoveries");
  assert.equal(snapshot(),"0");
  // Check evidence changes between offer and confirmation, without creating a real credential.
  sql(`update auth.users set recovery_token='synthetic-pending' where id='${uid}'`);
  assert(!(await recover({})).ok);assert.equal(snapshot(),"0");
  sql(`update auth.users set recovery_token='' where id='${uid}'`);
  const usedProbe=sql(`begin;update auth.users set last_sign_in_at=now() where id='${uid}';
    select public.club_access_canceled_recovery('${member}','${email}') is null;rollback`);
  assert.equal(usedProbe,"t");
  assert.equal(sql(`begin;update ksw_access.identity_addresses set ambiguous=true where user_id='${uid}';
    select public.club_access_canceled_recovery('${member}','${email}') is null;rollback`),"t");
  for(const role of ["anon","authenticated"]) assert.equal(sql(`select has_function_privilege('${role}',
    'public.club_access_canceled_recovery(uuid,text,uuid,uuid)','execute') or has_table_privilege('${role}','ksw_access.canceled_recoveries','select,insert,update,delete')`),"f");

  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE||"playwright");
  const browser=await chromium.launch({headless:true,channel:"chrome",args:["--disable-sync","--disable-background-networking","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  try {
    const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    await ctx.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    await ctx.addCookies([{url:base,name:"ksw-admin-session",value:admin.slice(admin.indexOf("=")+1)}]);
    const page=await ctx.newPage();await page.goto(base+"/admin/members/access");
    await page.getByRole("button",{name:"ลงทะเบียนใหม่"}).click();
    const dlg=page.locator("dialog[open]");
    await dlg.locator('[name=target]').selectOption(member);await dlg.locator('[name=email]').fill(email);
    await dlg.locator('[name=level]').selectOption("finance");await dlg.locator('[name=verified]').check();
    await dlg.getByRole("button",{name:"บันทึก",exact:true}).click();
    const confirm=dlg.getByRole("button",{name:"กู้คืนโดยยังไม่เปิดสิทธิ์"});
    await confirm.waitFor();assert(!(await dlg.locator('[name=verified]').isChecked()));
    assert.equal(await dlg.locator("select[name=level]").inputValue(),"none");
    assert(await dlg.locator("select[name=level]").isDisabled());
    await confirm.click();assert.equal(snapshot(),"0");
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await dlg.locator('[name=verified]').check();await confirm.click();
    await page.getByText("กู้คืนอีเมลแล้ว ยังไม่เปิดสิทธิ์เข้าสู่ระบบหรือดูการเงิน",{exact:true}).waitFor({timeout:7000}).catch(async e=>{
      console.error("Fixture recovery stage",sql("select count(*),count(parked_at),count(bound_at) from ksw_access.canceled_recoveries"),await dlg.locator('[role=alert]').allTextContents());throw e;
    });
    await ctx.close();
  } finally {await browser.close();}
  assert.equal(before,tombstones(),"immutable history preserved");
  const fresh=row(email);
  const newUid=sql(`select user_id from club_access_grants where id='${fresh.id}' and not login_enabled and not finance_read`);
  assert.match(newUid,/^[a-f0-9-]{36}$/);assert.notEqual(newUid,uid);
  assert.equal(sql(`select ksw_access.retired_identity('${uid}') and not ksw_access.retired_identity('${newUid}')`),"t");
  assert.equal((await recover({})).ok,false,"completed request cannot be replayed");
  assert.equal(sql(`select count(*) from auth.users where id='${uid}' and banned_until>now() and deleted_at is null`),"1");
  assert.equal(sql(`select count(*) from ksw_access.eligible where email='${email}'`),"0");
  assert((await manageAccess({...fresh,level:"member"})).ok);
  assert.equal(sql(`select finance_read from ksw_access.eligible where user_id='${newUid}'`),"f");
  const sid=randomUUID();assert.equal(sql(`begin;insert into auth.sessions(id,user_id,created_at,updated_at) values('${sid}','${uid}',now(),now());
    insert into ksw_access.sessions(digest,user_id,session_id,revision,expires_at) values(repeat('b',64),'${uid}','${sid}','${corrected.revision}',now()+interval '1 day');
    select club_access_start_persistent('${uid}','${email}','${sid}',repeat('b',64)) is null and
    not exists(select from club_access_current(repeat('b',64)));rollback`),"t");
  assert.equal(sql(`begin;insert into auth.sessions(id,user_id,created_at,updated_at) values('${sid}','${newUid}',now(),now());
    with issued as materialized (select club_access_start_persistent('${newUid}','${email}','${sid}',repeat('c',64)) as deadline)
    select deadline between now()+interval '179 days' and now()+interval '180 days' from issued;
    select not finance_read from club_access_current(repeat('c',64));rollback`),"t\nt","fresh provider session after explicit grant keeps the lifetime and member-only boundary");
  assert.equal(sql("select count(*) from history_calls"),"0");
  const mailbox=await (await fetch(fixture+"/mail/api/v1/messages")).json();
  assert.equal(mailbox.total,0,"no email/OTP sent");

  // The earlier parked UID must not make the new binding unmanageable.
  const usedResult=sql(`begin;update auth.users set last_sign_in_at=now() where id='${newUid}';
    select club_access_replace_used_member(id,revision,email,'next@example.invalid') from club_access_grants
    where id='${fresh.id}';rollback`);
  assert.equal(usedResult,"corrected");
  assert((await manageAccess(row(email),"cancelAccess")).ok);
  assert(!(await create(member,email)).recovery,"multiple canceled generations stay fail-closed");
  assert.equal(sql(`select ksw_access.retired_identity('${newUid}')`),"t");

  const address="concurrent@example.invalid";
  assert((await create(other,address)).ok);assert((await manageAccess(row(address),"cancelAccess")).ok);
  const second=(await create(other,address)).recovery;assert(second);
  const approved={target:other,email:address,source:second.id,sourceRevision:second.revision,verified:"on",level:"none"};
  const rpc=`club_access_canceled_recovery('${other}','${address}','${second.id}','${second.revision}')`;
  assert.equal(sql(`select (${rpc} ? 'park')`),"t","attested interrupted request is resumable");
  const parkedUid=sql(`select old_uid from ksw_access.canceled_recoveries where source='${second.id}'`);
  assert.throws(()=>sql(`begin;update auth.users set email=(select parking_email from ksw_access.canceled_recoveries
    where source='${second.id}') where id='${parkedUid}';commit`),/Recovery parking not witnessed/,
    "provider cannot move a user without the original verified identity update in its transaction");
  assert.throws(()=>sql(`begin;update auth.users set last_sign_in_at=now() where id='${parkedUid}';
    update auth.identities set identity_data=jsonb_set(identity_data,'{email}',to_jsonb((select parking_email
      from ksw_access.canceled_recoveries where source='${second.id}'))) where user_id='${parkedUid}';commit`),
    /Recovery unavailable/,"use after attestation blocks the provider transaction");
  assert.throws(()=>sql(`begin;update auth.identities set identity_data=jsonb_set(identity_data,'{email}',to_jsonb((select parking_email
    from ksw_access.canceled_recoveries where source='${second.id}'))) where user_id='${parkedUid}';commit`),
    /Recovery parking incomplete/,"a half-rotation cannot commit");
  assert.equal(sql(`select parked_at is null from ksw_access.canceled_recoveries where source='${second.id}'`),"t");
  const race=await Promise.all([manageAccess(approved,"recoverCanceledAccess"),manageAccess(approved,"recoverCanceledAccess")]);
  assert(race.filter(r=>r.ok).length<=1,"at most one bind can succeed");
  if(!race.some(r=>r.ok)) assert((await manageAccess(approved,"recoverCanceledAccess")).ok,"safe retry after contention");
  assert.equal(sql(`select count(*) from club_access_grants where member_id='${other}' and email='${address}'
    and user_id<>'${parkedUid}' and not login_enabled and not finance_read`),"1");
  assert.equal(sql(`select count(*) from ksw_access.canceled_recoveries where source='${second.id}' and bound_at is not null`),"1");
  assert.equal((await (await fetch(fixture+"/mail/api/v1/messages")).json()).total,0);
  console.log("PASS correct/cancel/same-address recovery; immutable tombstones, distinct UID, no OTP, no inherited rights, mobile confirmation, conflicting/used/uncertain history, replay, interruption, concurrency and both subsequent correction paths.");
}
