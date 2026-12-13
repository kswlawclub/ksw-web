import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";

test("isolated team metadata: privacy, atomic writes and app rollback compatibility",()=>{
  const dir=mkdtempSync(join(tmpdir(),"ksw-team-db-")), data=join(dir,"pg");
  const run=(tool,args)=>execFileSync(join(process.env.PG_BINDIR||"",tool),args,{encoding:"utf8",env:{PATH:process.env.PATH,LC_ALL:"C"},stdio:"pipe"}).trim();
  const args=["-XAtq","-h",dir,"-p","55313","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"];
  const sql=s=>run("psql",[...args,"-c",s]),file=f=>run("psql",[...args,"-f",resolve(f)]);
  let started=false;
  try{
    run("initdb",["-D",data,"-U","postgres","--auth=trust","--locale=C","--encoding=UTF8"]);
    run("pg_ctl",["-D",data,"-l",join(dir,"pg.log"),"-o",`-k ${dir} -p 55313 -c listen_addresses='' -c unix_socket_permissions=0700`,"-w","start"]);started=true;
    const id="11111111-1111-4111-8111-111111111111",fresh="22222222-2222-4222-8222-222222222222";
    sql(`create role anon;create role authenticated;create role service_role bypassrls;
      create table teams(id uuid primary key default gen_random_uuid(),name text not null,short_name text,logo_url text,is_ksw boolean,is_active boolean,created_at timestamptz default now());
      alter table teams enable row level security;create policy visible on teams for select using(true);
      create table competition_teams(team_id uuid references teams,id int primary key,is_active boolean,display_order int);
      create table matches(id int primary key,home_team_id uuid references teams);
      grant select on teams to anon, authenticated;grant all on teams to service_role;
      alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
      alter default privileges in schema public grant all on functions to anon,authenticated,service_role;
      insert into teams(id,name,short_name) values('${id}','Legacy','LG');insert into competition_teams values('${id}',1,true,7);
      insert into matches values(1,'${id}');`);
    const snapshot=t=>sql("select row_to_json(t),xmin,ctid from "+t+" t order by id");
    const before=["teams","matches","competition_teams"].map(snapshot);
    file("supabase/migrations/20261213160404_admin_team_classification.sql");assert.deepEqual(["teams","matches","competition_teams"].map(snapshot),before);
    assert.equal(sql("select count(*) from team_admin_classifications"),"0");
    assert.match(file("scripts/sql/verify_team_admin_classification.sql"),/^t\|\{\}/);
    const save=(role,id,create,kind,name="Fixture")=>sql(`set role ${role};select admin_save_classified_team('${id}',${create},'${name}','FX',null,false,true,'${kind}')`);
    for(const role of ["anon","authenticated"]){
      assert.equal(sql("set role "+role+";select name from teams"),"Legacy");
      assert.throws(()=>sql("set role "+role+";select classification from team_admin_classifications limit 0"),/permission denied/);
      assert.throws(()=>save(role,id,false,"real"),/permission denied/);
      assert.throws(()=>sql("set role "+role+";insert into team_admin_classifications values('"+id+"','test')"),/permission denied/);
    }
    assert.equal(save("service_role",fresh,true,"test"),fresh);
    assert.equal(save("service_role",fresh,true,"test"),fresh);
    assert.throws(()=>save("service_role",fresh,true,"real"),/identity conflict/);
    assert.equal(sql("select count(*) from teams"),"2");
    assert.throws(()=>save("service_role",id,false,"made-up"),/Invalid team details/);
    // Force failure on the second write. Neither canonical edit nor insert may survive.
    sql("alter table team_admin_classifications add constraint fixture_failure check (classification<>'real')");
    assert.throws(()=>save("service_role",id,false,"real"),/fixture_failure/);
    assert.throws(()=>save("service_role","33333333-3333-4333-8333-333333333333",true,"real"),/fixture_failure/);
    assert.equal(sql("select name from teams where id='"+id+"'"),"Legacy");assert.equal(sql("select count(*) from teams"),"2");
    sql("alter table team_admin_classifications drop constraint fixture_failure");
    save("service_role",id,false,"real");
    sql("set role service_role;update teams set name='Old app update' where id='"+id+"';insert into teams(name) values('Old app create')");
    assert.equal(sql("select classification from team_admin_classifications where team_id='"+id+"'"),"real");
    assert.equal(sql("select count(*) from teams left join team_admin_classifications on id=team_id where classification is null"),"1");
    assert.deepEqual(["matches","competition_teams"].map(snapshot),before.slice(1));assert.match(file("scripts/sql/verify_team_admin_classification.sql"),/^t\|\{\}/);
  }finally{if(started)run("pg_ctl",["-D",data,"-m","fast","-w","stop"]);rmSync(dir,{recursive:true,force:true});}
});
