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
    function insert(id,rev,key,kind,op){
      const reason=rev===1?"":"test reason";
      return `set role service_role; insert into public.club_cashbook(entry_id,revision,request_id,operation,kind,business_date,amount_satang,category,description,reason)
        values('${id}',${rev},'${key}','${op}','${kind}','2026-12-03',100,'test','synthetic','${reason}')`;
    }
    const concurrent=async statements=>Promise.allSettled(statements.map(s=>run(bin("psql"),[...args,"-c",s],{env})));
    const first=insert(entry,1,request,"income","post");
    const both=await concurrent([first,first]);assert.equal(both.filter(x=>x.status==="fulfilled").length,1);
    assert.throws(()=>sql(insert(entry,3,crypto.randomUUID(),"income","correct")));
    const updates=await concurrent(["correct","correct"].map(op=>insert(entry,2,crypto.randomUUID(),"expense",op)));
    assert.equal(updates.filter(x=>x.status==="fulfilled").length,1);
    sql(insert(entry,3,crypto.randomUUID(),"expense","cancel"));
    assert.throws(()=>sql(insert(entry,4,crypto.randomUUID(),"expense","correct")));
    sql(insert(crypto.randomUUID(),1,crypto.randomUUID(),"opening","post"));
    assert.throws(()=>sql(insert(crypto.randomUUID(),1,crypto.randomUUID(),"opening","post")));
    assert.throws(()=>sql("set role service_role; update public.club_cashbook set amount_satang=10"),/permission denied/);
    assert.throws(()=>sql("set role service_role; delete from public.club_cashbook"),/permission denied/);
    const rows=JSON.parse(sql("set role service_role; select public.club_cashbook_history()"));
    assert.equal(rows.length,4);assert.ok(rows.every(r=>r.actor==="shared_admin" && !("evidence_webp" in r)));
  }finally{
    if(started)call("pg_ctl",["-D",cluster,"-m","fast","-w","stop"]);
    rmSync(dir,{recursive:true,force:true});
  }
});
