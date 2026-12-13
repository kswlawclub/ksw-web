// Private Unix socket only; no connection settings inherited from the environment.
import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";

test("private nullable fields preserve rows and existing ACLs; unexpected public grant aborts the migration",()=>{
  const dir=mkdtempSync(join(tmpdir(),"ksw-fields-")), data=join(dir,"pg");
  const call=(name,args)=>execFileSync(join(process.env.PG_BINDIR||"",name),args,{env:{PATH:process.env.PATH,LC_ALL:"C"},encoding:"utf8",stdio:"pipe"}).trim();
  const args=["-XAtq","-h",dir,"-p","55492","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"];
  const sql=s=>call("psql",[...args,"-c",s]);
  const file=f=>call("psql",[...args,"-f",resolve(f)]);
  let running=false;
  try{
    call("initdb",["-D",data,"-U","postgres","--auth=trust","--locale=C","--encoding=UTF8"]);
    call("pg_ctl",["-D",data,"-l",join(dir,"pg.log"),"-o",`-k ${dir} -p 55492 -c listen_addresses='' -c unix_socket_permissions=0700`,"-w","start"]);running=true;
    sql("create role anon; create role authenticated; create role service_role bypassrls; create table club_members(id int, nickname text); alter table club_members enable row level security; create policy active on club_members for select using(true); grant all on club_members to service_role; grant select(id,nickname) on club_members to anon,authenticated; insert into club_members values(1,'Fixture')");
    const snapshot=sql("select pg_relation_filenode('club_members'),xmin,ctid from club_members");
    const migration="supabase/migrations/20261213133830_member_private_contact_and_jersey.sql";
    sql("grant select on club_members to public");
    assert.throws(()=>file(migration),/Unexpected public privilege/);
    sql("revoke select on club_members from public");
    file(migration);
    assert.equal(sql("select pg_relation_filenode('club_members'),xmin,ctid from club_members"),snapshot);
    assert.equal(sql("select contact_email is null and jersey_name is null from club_members"),"t");
    assert.match(file("scripts/sql/verify_member_private_details.sql"),/^t\|/);
    for(const role of ["anon","authenticated"]){
      assert.equal(sql("set role "+role+";select nickname from club_members"),"Fixture");
      for(const field of ["contact_email","jersey_name"])assert.throws(()=>sql("set role "+role+";select "+field+" from club_members limit 0"),/permission denied/);
    }
    sql("set role service_role;update club_members set contact_email='synthetic@example.test',jersey_name='A.SAMPLE';insert into club_members(id,contact_email,jersey_name) values(2,'synthetic@example.test','A.SAMPLE')");
    assert.equal(sql("set role service_role;select count(*) from club_members where jersey_name='A.SAMPLE'"),"2");
  }finally{if(running)call("pg_ctl",["-D",data,"-m","fast","-w","stop"]);rmSync(dir,{recursive:true,force:true});}
});
