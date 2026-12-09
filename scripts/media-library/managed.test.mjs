// Run with a local PostgreSQL bin directory on PATH. Never accepts a DB URL.
import assert from "node:assert/strict";
import {test} from "node:test";
import {execFileSync} from "node:child_process";
import {mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import crypto from "node:crypto";
import postgres from "postgres";
import sharp from "sharp";
import ts from "typescript";
import * as model from "../../src/lib/gallery-media.ts";
import * as images from "../../src/lib/managed-media-images.ts";

const read=p=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
const load=(p,modules)=>{
  const out={};
  const {outputText}=ts.transpileModule(read(p),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}});
  new Function("require","exports",outputText)(key=>{assert(Object.hasOwn(modules,key),key);return modules[key];},out);
  return out;
};
test("Preview and missing explicit configuration fail before any DB, SDK or OIDC discovery",async()=>{
  const {connectManagedMedia}=load("src/lib/managed-media-server.ts",{"server-only":{},"./gallery-media":model,
    postgres:()=>assert.fail("shared database"),"@vercel/blob":{put:()=>assert.fail("ambient credential")}});
  const old=process.env;
  try {
    for(const env of [{VERCEL_ENV:"preview",KSW_MEDIA_ENABLED:"1"},{VERCEL_ENV:"production",KSW_MEDIA_ENABLED:"1",
      KSW_MEDIA_RELEASE_SHA:"1".repeat(40),VERCEL_GIT_COMMIT_SHA:"1".repeat(40),
      BLOB_STORE_ID:"shared",VERCEL_OIDC_TOKEN:"fixture",BLOB_READ_WRITE_TOKEN:"fixture"}]){
      process.env=env;await assert.rejects(connectManagedMedia(),/Media disabled|Media unavailable/);
    }
  }finally{process.env=old;}
});

test("adapter uses only its own token and immutable public puts (simulated provider)",async()=>{
  const token="vercel_blob_rw_TestStore_fixture",env=process.env, calls=[];
  const db=async()=>Object.keys(model.placements).map(slot=>({slot}));
  const {connectManagedMedia}=load("src/lib/managed-media-server.ts",{"server-only":{},"./gallery-media":model,
    postgres:()=>db,"@vercel/blob":{put:async(key,bytes,options)=>{calls.push(options);return {url:key};}}});
  try {
    process.env={VERCEL_ENV:"production",KSW_MEDIA_ENABLED:"1",KSW_MEDIA_STORE:"teststore",
      KSW_MEDIA_RELEASE_SHA:"1".repeat(40),VERCEL_GIT_COMMIT_SHA:"2".repeat(40),
      KSW_MEDIA_DATABASE_URL:"postgres://ksw_media_writer:fixture@fixture.invalid/media",
      KSW_MEDIA_BLOB_TOKEN:"fixture-service",VERCEL_OIDC_TOKEN:"shared"};
    await assert.rejects(connectManagedMedia(),/Unapproved revision/);
    process.env.VERCEL_GIT_COMMIT_SHA=process.env.KSW_MEDIA_RELEASE_SHA;
    await assert.rejects(connectManagedMedia(),/Media unavailable/);
    process.env.KSW_MEDIA_BLOB_TOKEN=token;
    const ctx=await connectManagedMedia();await ctx.io.write("synthetic",Buffer.from("fixture"));
    assert.deepEqual(calls,[{token,access:"public",allowOverwrite:false,addRandomSuffix:false,contentType:"image/webp"}]);
    process.env.VERCEL_ENV="preview";await assert.rejects(connectManagedMedia());
  }finally{process.env=env;}
});

test("legacy Gallery implementation matches the accepted production base",()=>{
  for(const path of ["src/app/admin/gallery/actions.ts","src/app/admin/gallery/page.tsx","src/app/gallery/page.tsx"]){
    const baseline=execFileSync("git",["show","d8841a3e069af98afa7bbe547a4bd0390364ed87:"+path],{encoding:"utf8"});
    assert.equal(read(path),baseline);
  }
});

test("isolated PostgreSQL, actual actions and Sharp; Blob transport simulated",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"ksw-media-db-")),dataDir=join(dir,"data");
  const bin=(name,args)=>execFileSync(name,args,{cwd:dir,encoding:"utf8",env:{PATH:process.env.PATH,LC_ALL:"C"},timeout:45000});
  const clients=[];let started=false;
  try{
    bin("initdb",["-D",dataDir,"-A","trust","-U","fixture_admin","--no-locale","-E","UTF8"]);
    bin("pg_ctl",["-D",dataDir,"-l",join(dir,"postgres.log"),"-o","-c listen_addresses='' -k '"+dir+"' -p 55439","-w","start"]);started=true;
    const client=username=>{
      const db=postgres({path:join(dir,".s.PGSQL.55439"),database:"postgres",username,max:2,onnotice:()=>{}});
      clients.push(db);return db;
    };
    const root=client("fixture_admin");
    await root.unsafe("create role anon; create role authenticated; create role authenticator; create role service_role login bypassrls; create table public.gallery_items(id integer); grant all on public.gallery_items to service_role");
    await root.unsafe(read("supabase/migrations/202612090001_managed_media.sql"));
    const db=client("ksw_media_writer"),legacy=client("service_role");
    await t.test("only scoped writer may read or execute; even writer cannot directly mutate tables",async()=>{
      for(const role of ["anon","authenticated","authenticator","service_role","ksw_media_writer"]){
        const [{access,member}]=await root`select has_schema_privilege(${role},'managed_media','usage') access,
          pg_has_role(${role},'ksw_media_writer','member') member`;
        assert.equal(access,role==="ksw_media_writer");assert.equal(member,role==="ksw_media_writer");
        const funcs=await root`select has_function_privilege(${role},p.oid,'execute') ok from pg_proc p
          where p.pronamespace='managed_media'::regnamespace`;
        assert.equal(funcs.length,3);assert(funcs.every(f=>f.ok===(role==="ksw_media_writer")));
        const tables=await root`select has_table_privilege(${role},oid,'insert,update,delete,truncate') writes,
          has_table_privilege(${role},oid,'select') reads from pg_class where relnamespace='managed_media'::regnamespace and relkind='r'`;
        assert.equal(tables.length,3);assert(tables.every(r=>!r.writes&&r.reads===(role==="ksw_media_writer")));
      }
      await assert.rejects(legacy`select managed_media.archive_asset(null,1)`,{code:"42501"});
    });
    let signedIn=true,connections=0,failThumb=false,wrongOrigin=false;
    const blobs=new Map(),store="synthetic",io={
      write:async(path,bytes)=>{assert(!blobs.has(path));if(failThumb&&path.endsWith("/thumb.webp"))throw Error("partial");
        blobs.set(path,bytes);return "https://"+(wrongOrigin?"other":store)+".public.blob.vercel-storage.com/"+path;},
      read:async(url)=>{const bytes=blobs.get(new URL(url).pathname.slice(1));assert(bytes);return bytes;}
    };
    const actions=load("src/app/admin/media/actions.ts",{"node:crypto":crypto,"@/lib/gallery-media":model,"@/lib/managed-media-images":images,
      "@/lib/admin-server-auth":{requireAdminSession:async()=>{if(!signedIn)throw Error("denied");}},
      "@/lib/managed-media-server":{connectManagedMedia:async()=>{connections++;return {db,store,io};}}});
    const form=(file,id,rev)=>{const f=new FormData();f.set("approved","on");f.set("title","ภาพฝึกซ้อม");f.set("category","training");
      if(file)f.set("file",file);if(id){f.set("id",id);f.set("revision",String(rev));}return f;};
    const png=await sharp({create:{width:1700,height:600,channels:3,background:"#ddbc61"}}).png().toBuffer();
    const file=new File([png],"training.png",{type:"image/png"});
    const list=async()=>{const r=await actions.listManagedMedia();assert(r.ok);return r.data;};
    let id;
    await t.test("Admin guard precedes all clients; invalid type, no consent or arbitrary URL cannot register",async()=>{
      signedIn=false;for(const action of Object.values(actions))await assert.rejects(action(),/denied/);
      assert.equal(connections,0);signedIn=true;
      const noConsent=form(file);noConsent.delete("approved");
      const urlOnly=form(null);urlOnly.set("image_url","https://foreign.invalid/image.webp");
      for(const f of [noConsent,urlOnly,form(new File([png],"bad.webp",{type:"image/webp"}))])
        assert.equal((await actions.saveManagedMedia(f)).ok,false);
      assert.equal(blobs.size,0);
    });
    await t.test("approved pair has expected bytes, dimensions and identity; shared placement and archive fence",async()=>{
      const r=await actions.saveManagedMedia(form(file));assert(r.ok);id=r.data;
      const before=await list();assert.equal(before.items.length,1);assert.equal(before.slots.length,4);
      for(const [path,bytes] of blobs){
        const m=await sharp(bytes).metadata();assert.equal(m.format,"webp");assert.equal(m.width,path.endsWith("full.webp")?1600:500);
      }
      for(const slot of ["home.hero","life.feature"])assert((await actions.selectDraftMedia(slot,1,id,1)).ok);
      assert.equal((await actions.archiveManagedMedia(id,1)).ok,false);
      assert.equal((await actions.selectDraftMedia("home.hero",1,null,null)).ok,false);
      assert((await actions.selectDraftMedia("home.hero",2,id,1)).ok);
      assert.equal((await list()).slots.find(s=>s.slot==="home.hero").revision,2);
    });
    await t.test("partial/wrong-store/corrupt/stale replacement retains prior pair and references",async()=>{
      const snapshot=await list();
      failThumb=true;assert.equal((await actions.saveManagedMedia(form(file,id,1))).ok,false);failThumb=false;
      wrongOrigin=true;assert.equal((await actions.saveManagedMedia(form(file,id,1))).ok,false);wrongOrigin=false;
      const read=io.read;io.read=async()=>Buffer.from("wrong");
      assert.equal((await actions.saveManagedMedia(form(file,id,1))).ok,false);
      assert.equal((await actions.selectDraftMedia("life.community",1,id,1)).ok,false);io.read=read;
      assert.deepEqual(await list(),snapshot);
      const both=await Promise.all([actions.saveManagedMedia(form(file,id,1)),actions.saveManagedMedia(form(file,id,1))]);
      assert.equal(both.filter(r=>r.ok).length,1);
      assert.equal((await db`select id from managed_media.versions`).length,2);
      const after=await list();assert.equal(after.items[0].id,id);assert.equal(after.items[0].media_revision,2);
      assert.notEqual(after.items[0].image_url,snapshot.items[0].image_url);assert.deepEqual(after.slots,snapshot.slots);
      assert(await read(snapshot.items[0].image_url));
    });
    await t.test("delayed legacy work addresses only original store/table; removal affects only selected slot",async()=>{
      const before=await list(),objects=[...blobs.entries()];
      const oldStore=new Map([["gallery-images/full/legacy.webp","legacy"]]);
      await legacy`insert into public.gallery_items values (1)`;oldStore.clear();
      await legacy`delete from public.gallery_items where id=1`;
      assert.deepEqual(await list(),before);assert.deepEqual([...blobs.entries()],objects);
      assert((await actions.selectDraftMedia("home.hero",2,null,null)).ok);
      assert.equal((await actions.archiveManagedMedia(id,2)).ok,false);
      assert((await actions.selectDraftMedia("life.feature",2,null,null)).ok);assert((await actions.archiveManagedMedia(id,2)).ok);
      assert.equal((await actions.selectDraftMedia("life.feature",3,id,3)).ok,false);
      assert.equal((await list()).items[0].media_state,"archived");assert.deepEqual([...blobs.entries()],objects);
    });
  }finally{
    await Promise.all(clients.map(c=>c.end({timeout:2})));
    if(started)bin("pg_ctl",["-D",dataDir,"-m","fast","-w","stop"]);
    rmSync(dir,{recursive:true,force:true});
  }
});
