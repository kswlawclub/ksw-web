import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import test from "node:test";
import { loadRatingModule as load } from "../lib/football-rating-test-support.mjs";

const old = "old@example.invalid", email = "new@example.invalid";
const form = fields => {
  const f = new FormData();
  for (const [k,v] of Object.entries(fields)) f.set(k,v);
  return f;
};
const key = ({id,revision,email}) => ({id,revision,email});
const row = (props = {}) => ({ id:uuid(), revision:uuid(), member_id:uuid(), user_id:null, email:old,
  history_complete:true, retired_at:null, login_enabled:false, finance_read:false, ...props });
const bound = (props = {}) => row({user_id:uuid(), login_enabled:true, finance_read:true, ...props});
const provider = (address, app = {}) => {
  const id = uuid();
  return {id,email:address,role:"authenticated",email_confirmed_at:"2026-01-01",
    app_metadata:{provider:"email",providers:["email"],...app},
    identities:[{provider:"email",id,user_id:id,identity_data:{email:address}}]};
};
const ok = data => ({data,error:null});
const failed = {data:null,error:{message:"PRIVATE_PROVIDER_DETAIL"}};

// Model only the service operations used here. Filters are evaluated against
// live state at write time so a concurrent edit can actually defeat a CAS.
function fixture(...rows) {
  const users = new Map(), calls = [], hooks = {};
  function query(list = false) {
    const filters = [];
    let insert, update, columns;
    const q = {
      select(s) { columns=s.split(","); return q; },
      insert(v) { insert=v; return q; },
      update(v) { update=v; return q; },
      eq(k,v) { filters.push(r=>r[k]===v); return q; },
      is(k,v) { return q.eq(k,v); },
      not(k,op,v) { assert.equal(op,"is"); filters.push(r=>r[k]!==v); return q; },
      maybeSingle() { return q.single(); },
      single() {
        const action = insert ? "insert" : update ? "update" : list ? "list" : "select";
        calls.push({action,values:insert ?? update});
        hooks.beforeQuery?.(action, update);
        let r;
        if (insert) {
          if (hooks.rejectInsert || rows.some(r=>r.email===insert.email ||
              (insert.member_id && r.member_id===insert.member_id))) return failed;
          r=row(insert); rows.push(r);
        } else {
          const found=rows.filter(r=>(!list || !r.retired_at) && filters.every(f=>f(r)));
          if (found.length!==1) return failed;
          r=found[0];
          if (update) Object.assign(r,update,{revision:uuid()});
        }
        const data={...r,status:r.status ?? (r.user_id ? "eligible" : "unbound")};
        return ok(columns ? Object.fromEntries(columns.map(k=>[k,data[k]])) : data);
      },
    };
    return q;
  }
  const db = {
    from(name) { assert.equal(name,"club_access_grants"); return query(); },
    rpc(name,args) {
      if (name==="club_access_admin_list") return query(true);
      calls.push({action:name,...args});
      if (name==="club_access_identity") return ok(users.get(args.p_email)?.id ?? null);
      const used=name==="club_access_replace_used_member";
      if (!used) assert.equal(name,"club_access_retire_unused");
      const r=rows.find(r=>r.id===args.p_id && r.email===args.p_old_email && r.revision===args.p_revision && !r.retired_at);
      if (!r) return used ? Promise.resolve(ok("stale")) : ok("stale");
      const code=used ? hooks.used ?? "not_used" : hooks.retire?.(args,r) ?? (args.p_new_email ? "corrected" : "canceled");
      if (code==="corrected" || code==="canceled") {
        const replacement=row({member_id:r.member_id,email:args.p_new_email});
        Object.assign(r,{retired_member_id:r.member_id,member_id:null,revision:uuid(),retired_at:"now",
          login_enabled:false,finance_read:false,replacement_id:code==="corrected"?replacement.id:null});
        if (code==="corrected") { rows.push(replacement); hooks.replaced?.(replacement,r); }
      }
      return used ? Promise.resolve(ok(code)) : ok(code);
    },
    auth:{admin:{
      createUser(args) {
        calls.push({action:"create",...args});
        if (hooks.failCreate) throw Error("PRIVATE_PROVIDER_DETAIL");
        const user=provider(args.email,args.app_metadata);
        users.set(user.email,user); return ok({user});
      },
      getUserById(id) {
        calls.push({action:"getUser",id});
        return ok({user:[...users.values()].find(user=>user.id===id) ?? null});
      },
    }},
  };
  const actions=load("src/app/admin/members/access/actions.ts",{
    "@/lib/admin-server-auth":{requireAdminSession:async()=>{}},
    "@/lib/member-access":{memberAccessEnabled:()=>true},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>db},
    "next/cache":{revalidatePath:()=>{}},
  });
  return {rows,users,calls,hooks,save:fields=>actions.saveAccess(form(fields)),cancel:fields=>actions.cancelAccess(form(fields))};
}
const draft={email,level:"member",verified:"on"};

test("used member: one attested save, disabled reservation on interruption, no rights copied",async()=>{
  for(const level of ["none","member","finance"]){
    const r=bound(), f=fixture(r), person=r.member_id, original=key(r);
    f.hooks.used="corrected"; f.hooks.failCreate=true;
    const partial=await f.save({...original,...draft,level});
    assert.deepEqual(partial.resume,key(f.rows[1])); assert.equal(r.retired_member_id,person);
    assert.ok(f.rows.every(g=>!g.finance_read && !g.login_enabled));
    assert.ok(!f.calls.some(c=>c.action==="club_access_retire_unused"));
    f.hooks.failCreate=false;
    assert.equal((await f.save({...partial.resume,...draft,level})).ok,true);
    assert.deepEqual([f.rows[1].member_id,f.rows[1].login_enabled,f.rows[1].finance_read],[person,level!=="none",level==="finance"]);
    assert.equal((await f.save({...original,...draft})).ok,false);
  }
});

test("uncertain or conflicting used member never falls back to unused or provisions",async()=>{
  for(const code of ["uncertain","conflict","busy","stale"]){
    const r=bound(), f=fixture(r); f.hooks.used=code;
    assert.equal((await f.save({...key(r),...draft})).ok,false);
    assert.deepEqual(f.calls.map(c=>c.action),["list","club_access_replace_used_member"]);
  }
});

test("reject invalid target/level, missing attestation, stale revision and unavailable active slot",async()=>{
  const r=bound(), f=fixture(r);
  for (const fields of [{...draft,target:"nickname"},{...draft,target:"viewer",level:"login"},
    {...draft,target:"viewer",verified:""},{...draft,id:r.id},{...draft,revision:r.revision},
    {...draft,id:r.id,revision:uuid()},{...key(r),...draft,target:uuid()},{...key(r),...draft,verified:""}])
    assert.equal((await f.save(fields)).ok,false);
  assert.ok(f.calls.every(c=>c.action==="list"));
  f.hooks.rejectInsert=true;
  assert.equal((await f.save({...draft,target:uuid()})).ok,false);
  assert.equal(f.calls.at(-1).action,"insert");
});

test("only winning insert can provision; retry a thrown Auth failure on its exact reservation",async()=>{
  const f=fixture(), target=uuid(); f.hooks.failCreate=true;
  const partial=await f.save({...draft,target,email:" NEW@EXAMPLE.INVALID "});
  assert.equal(partial.ok,false); assert.doesNotMatch(partial.message,/PRIVATE/);
  assert.deepEqual(partial.resume,key(f.rows[0]));
  assert.equal(f.rows[0].user_id,null); assert.equal(f.rows[0].login_enabled,false);
  f.hooks.failCreate=false;
  assert.equal((await f.save({...draft,target:uuid()})).ok,false);
  assert.equal((await f.save({...partial.resume,...draft})).ok,true);
  assert.equal(f.rows.length,1); assert.equal(f.rows[0].member_id,target);
  assert.equal(f.rows[0].login_enabled,true); assert.equal(f.rows[0].finance_read,false);
});

test("after Auth commits and bind fails, retry with the reservation-specific marker, not a second user",async()=>{
  const r=bound(), f=fixture(r);
  f.hooks.beforeQuery=(_,values)=>{if(values?.user_id) throw Error("interrupted");};
  const partial=await f.save({...key(r),...draft});
  const next=f.rows[1];
  assert.equal(partial.ok,false); assert.deepEqual(partial.resume,key(next));
  assert.equal(next.member_id,r.retired_member_id); assert.equal(r.replacement_id,next.id);
  assert.equal(r.login_enabled,false); assert.equal(next.user_id,null);
  f.hooks.beforeQuery=undefined;
  assert.equal((await f.save({...partial.resume,...draft})).ok,true);
  assert.equal(f.calls.filter(c=>c.action==="create").length,1);
  assert.deepEqual([next.login_enabled,next.finance_read],[true,false]);
});

test("lost retirement response returns the proven child without applying the requested level",async()=>{
  const r=bound(), f=fixture(r);
  f.hooks.replaced=()=>{throw Error("lost response");};
  const partial=await f.save({...key(r),...draft});
  assert.equal(partial.ok,false); assert.deepEqual(partial.resume,key(f.rows[1]));
  assert.ok(!f.rows.some(r=>r.login_enabled || r.finance_read));
  assert.equal(f.users.size,0);
  assert.equal((await f.save({...partial.resume,...draft})).ok,true);
});

test("CAS revoke active legacy first; failures never restore rights or skip the review RPC",async()=>{
  for(const code of ["used","uncertain","conflict","busy","stale"]) {
    const r=bound({history_complete:false}), original=key(r), f=fixture(r);
    f.hooks.retire=()=>code;
    const res=await f.save({...original,...draft,p_legacy_reviewed:"true",old_email:email});
    assert.equal(res.ok,false); assert.deepEqual(res.resume,key(r)); assert.notEqual(r.revision,original.revision);
    assert.deepEqual([r.login_enabled,r.finance_read],[false,false]);
    const retires=f.calls.filter(c=>c.action==="club_access_retire_unused");
    assert.equal(retires.length,1); assert.equal(retires[0].p_old_email,old);
    assert.equal(retires[0].p_revision,r.revision); assert.equal(retires[0].p_legacy_reviewed,false);
    assert.equal(f.users.size,0);
  }
  const r=bound({history_complete:false}), f=fixture(r);
  f.hooks.beforeQuery=(action)=>{if(action==="update") r.revision=uuid();};
  assert.equal((await f.save({...key(r),...draft})).ok,false);
  assert.ok(!f.calls.some(c=>c.action==="club_access_retire_unused"));
});

test("only attested, genuine legacy_review permits a reviewed replacement for that same member and revision",async()=>{
  const r=bound({history_complete:false}), f=fixture(r);
  f.hooks.retire=args=>args.p_legacy_reviewed ? "corrected" : "legacy_review";
  assert.equal((await f.save({...key(r),...draft,verified:""})).ok,false);
  assert.equal((await f.save({...key(r),...draft,level:"none"})).ok,true);
  const calls=f.calls.filter(c=>c.action==="club_access_retire_unused");
  assert.equal(calls.length,2); assert.equal(calls[0].p_legacy_reviewed,false);
  assert.deepEqual(calls[1],{...calls[0],p_legacy_reviewed:true});
  assert.ok(!f.rows.some(r=>r.login_enabled || r.finance_read));
});

test("reject substituted member/link, or a replacement bound before lookup or before bind CAS",async()=>{
  for(const race of ["member","link","bound","revision"]) {
    const r=bound(), f=fixture(r);
    f.hooks.replaced=(next,source)=>{
      if(race==="member") next.member_id=uuid();
      if(race==="link") source.replacement_id=uuid();
      if(race==="bound") Object.assign(next,{user_id:uuid(),revision:uuid(),login_enabled:true,finance_read:true});
      if(race==="revision") f.hooks.beforeQuery=(action)=>{
        if(action==="update") Object.assign(next,{user_id:uuid(),revision:uuid(),login_enabled:true,finance_read:true});
      };
    };
    const result=await f.save({...key(r),...draft});
    assert.equal(result.ok,false); assert.equal(result.resume,undefined);
    assert.equal(r.login_enabled,false);
    if(race==="bound" || race==="revision") assert.equal(f.rows[1].finance_read,true);
    if(race!=="revision") assert.ok(!f.calls.some(c=>c.action==="create"));
  }
});

test("same-address recovery rejects ambiguity; clean unmarked identity can only bind disabled",async()=>{
  const r=row(), f=fixture(r), user=provider(old);
  f.users.set(old,user);
  const fields={...key(r),verified:"on",level:"none"};
  assert.equal((await f.save({...fields,verified:""})).ok,false);
  assert.equal((await f.save({...fields,level:"finance"})).ok,false);
  user.app_metadata.ksw_enrollment_id=uuid();
  assert.equal((await f.save(fields)).ok,false);
  delete user.app_metadata.ksw_enrollment_id;
  user.identities.push({...user.identities[0],provider:"oauth"});
  assert.equal((await f.save(fields)).ok,false);
  user.identities.pop();
  user.role="";
  user.app_metadata.ksw_enrollment_id=r.id;
  assert.equal((await f.save({...fields,level:"finance"})).ok,false);
  user.role="authenticated";
  delete user.app_metadata.ksw_enrollment_id;
  assert.equal(r.user_id,null); assert.equal((await f.save(fields)).ok,true);
  assert.equal(r.user_id,user.id); assert.equal(r.login_enabled,false);
  assert.equal((await f.save({...fields,level:"finance"})).ok,false);
  assert.equal((await f.save({...key(r),level:"finance"})).ok,true);
});

test("eligible no-op preserves revision and sessions; invalid bindings cannot gain rights",async()=>{
  const r=bound(), f=fixture(r), original=r.revision;
  assert.equal((await f.save({...key(r),level:"finance"})).ok,true);
  assert.equal(r.revision,original); assert.deepEqual(f.calls.map(c=>c.action),["list"]);
  for(const status of ["inactive","identity_unavailable"]) {
    r.status=status;
    assert.equal((await f.save({...key(r),level:"finance"})).ok,false);
  }
  assert.equal((await f.save({...key(r),level:"none"})).ok,true);
  assert.equal(r.login_enabled,false);
});

test("cancel delegates historical evidence, old address and revision to the unreviewed RPC",async()=>{
  const r=row(), f=fixture(r);
  for(const code of ["used","uncertain","legacy_review","busy","stale"]) {
    f.hooks.retire=()=>code;
    assert.equal((await f.cancel({...key(r),old_email:email,p_legacy_reviewed:"true"})).ok,false);
  }
  f.hooks.retire=undefined;
  assert.equal((await f.cancel({id:r.id,revision:r.revision})).ok,true);
  const calls=f.calls.filter(c=>c.action==="club_access_retire_unused");
  assert.equal(calls.length,6);
  assert.ok(calls.every(c=>c.p_old_email===old && c.p_new_email===null && !c.p_legacy_reviewed));
});
