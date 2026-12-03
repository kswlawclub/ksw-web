// Creates its own Unix-socket-only PostgreSQL cluster. Never uses a project URL.
import assert from "node:assert/strict";
import test from "node:test";
import {execFile,execFileSync} from "node:child_process";
import {promisify} from "node:util";
import {mkdtempSync,rmSync} from "node:fs";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
const run=promisify(execFile);
test("isolated PG: privileges, append-only revisions, concurrent writes and fresh-session persistence",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"ksw-fin-"));
  const bin=name=>process.env.PG_BINDIR?join(process.env.PG_BINDIR,name):name;
  const cluster=join(dir,"data"),port="55491";
  const env={PATH:process.env.PATH,LC_ALL:"C"};
  const opts={env,encoding:"utf8",stdio:["ignore","pipe","pipe"]};
  const call=(name,args)=>execFileSync(bin(name),args,opts);
  const args=["-X","-h",dir,"-p",port,"-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-Atq"];
  const sql=s=>call("psql",[...args,"-c",s]).trim();
  let started=false;
  try{
    call("initdb",["-D",cluster,"-U","postgres","--auth=trust","--locale=C","--encoding=UTF8"]);
    call("pg_ctl",["-D",cluster,"-l",join(dir,"server.log"),"-o",`-k ${dir} -p ${port} -c listen_addresses='' -c unix_socket_permissions=0700`,"-w","start"]);
    started=true;
    sql("create role anon; create role authenticated; create role service_role bypassrls");
    call("psql",[...args,"-f",resolve("supabase/migrations/202612030001_club_cashbook.sql")]);
    for(const role of ["anon","authenticated"]){
      for(const stmt of ["select * from public.club_cashbook","select public.club_cashbook_history()","select evidence_webp from public.club_cashbook","insert into public.club_cashbook default values","delete from public.club_cashbook"]){
        assert.throws(()=>sql("set role "+role+"; "+stmt),/permission denied/);
      }
    }
    const entry=crypto.randomUUID(), request=crypto.randomUUID();
    function insert(id,rev,key,kind,op,date="2026-12-03",amount=100){
      const reason=rev===1?"":"test reason";
      return `set role service_role; insert into public.club_cashbook(entry_id,revision,request_id,operation,kind,business_date,amount_satang,category,description,reason)
        values('${id}',${rev},'${key}','${op}','${kind}','${date}',${amount},'test','synthetic','${reason}')`;
    }
    const concurrent=async statements=>Promise.allSettled(statements.map(s=>run(bin("psql"),[...args,"-c",s],{env})));
    const first=insert(entry,1,request,"income","post");
    assert.throws(()=>sql(first),/Opening required/);
    const seed=crypto.randomUUID();
    sql(insert(seed,1,crypto.randomUUID(),"opening","post","2026-12-03",0));
    assert.throws(()=>sql(insert(entry,1,request,"expense","post","2026-12-02")),/Entry precedes opening/);
    const both=await concurrent([first,first]);assert.equal(both.filter(x=>x.status==="fulfilled").length,1);
    assert.throws(()=>sql(insert(entry,3,crypto.randomUUID(),"income","correct")));
    assert.throws(()=>sql(insert(seed,2,crypto.randomUUID(),"opening","correct","2026-12-04")),/Opening follows/);
    assert.throws(()=>sql(insert(entry,2,crypto.randomUUID(),"income","correct","2026-12-02")),/Entry precedes opening/);
    const updates=await concurrent(["correct","correct"].map(op=>insert(entry,2,crypto.randomUUID(),"expense",op)));
    assert.equal(updates.filter(x=>x.status==="fulfilled").length,1);
    sql(insert(entry,3,crypto.randomUUID(),"expense","cancel"));
    assert.throws(()=>sql(insert(entry,4,crypto.randomUUID(),"expense","correct")));
    assert.throws(()=>sql(insert(crypto.randomUUID(),1,crypto.randomUUID(),"opening","post")));
    assert.throws(()=>sql("set role service_role; update public.club_cashbook set amount_satang=10"),/permission denied/);
    assert.throws(()=>sql("set role service_role; delete from public.club_cashbook"),/permission denied/);
    const rows=JSON.parse(sql("set role service_role; select public.club_cashbook_history()"));
    assert.equal(rows.length,4);assert.ok(rows.every(r=>r.actor==="shared_admin" && !("evidence_webp" in r)));
    // A cancelled entry is no longer a date boundary. Two independently valid
    // writes now conflict: either may win, but never both.
    const race=await concurrent([
      insert(seed,2,crypto.randomUUID(),"opening","correct","2026-12-05"),
      insert(crypto.randomUUID(),1,crypto.randomUUID(),"income","post","2026-12-04"),
    ].map(stmt=>"begin; "+stmt+"; select pg_sleep(0.25); commit"));
    assert.equal(race.filter(r=>r.status==="fulfilled").length,1);
    assert.match(race.find(r=>r.status==="rejected").reason.stderr,/Opening follows|Entry precedes/);
    assert.throws(()=>sql("begin isolation level repeatable read; "+first),/require read committed/);
    sql(insert(seed,race[0].status==="fulfilled"?3:2,crypto.randomUUID(),"opening","correct","2026-12-04"));
    const audit=JSON.parse(sql("set role service_role; select public.club_cashbook_history()"));
    assert.equal(audit.filter(r=>r.kind==="opening").at(0).amount_satang,0);
    assert.equal(audit.at(-1).business_date,"2026-12-04");
  }finally{
    if(started)call("pg_ctl",["-D",cluster,"-m","fast","-w","stop"]);
    rmSync(dir,{recursive:true,force:true});
  }
});
