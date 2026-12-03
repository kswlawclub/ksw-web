// Run against a build compiled with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49517.
import assert from "node:assert/strict";
import {randomUUID,createHmac} from "node:crypto";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {once} from "node:events";
import test from "node:test";
import next from "next";

test("built routes: anonymous denial, Admin statement, private evidence, reload and error state",async()=>{
  const fixture="http://127.0.0.1:49517";
  const build=JSON.parse(readFileSync(".next/required-server-files.json","utf8"));
  assert.equal(build.config.distDir,".next");
  // Refuse all external HTTP in this test, even if a different build is supplied.
  const nativeFetch=globalThis.fetch;
  const allowed=new Set([fixture]);
  globalThis.fetch=(input,init)=>{
    const url=new URL(input instanceof Request ? input.url : input);
    assert.ok(allowed.has(url.origin),"Unexpected network destination");
    return nativeFetch(input,init);
  };
  const secret=randomUUID();
  Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:fixture,SUPABASE_SERVICE_ROLE_KEY:"fixture-only",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture-only",KSW_ADMIN_PASSWORD:randomUUID(),KSW_ADMIN_SESSION_SECRET:secret,NEXT_TELEMETRY_DISABLED:"1"});
  const id=randomUUID();let calls=0,fail=false,empty=false;
  const row={entry_id:id,revision:1,request_id:id,operation:"post",kind:"income",business_date:"2026-12-03",
    amount_satang:7500,category:"Synthetic",description:"Synthetic cashbook fixture",private_note:"",reason:"",
    recorded_at:"2026-12-03T10:00:00Z",actor:"shared_admin",evidence_revision:1};
  const db=createServer((req,res)=>{
    calls++;res.setHeader("Content-Type","application/json");
    if(req.headers.apikey!=="fixture-only"){res.writeHead(403);res.end("{}");return;}
    if(fail){res.writeHead(400);res.end('{"message":"synthetic error"}');return;}
    if(req.url==="/rest/v1/rpc/club_cashbook_history")res.end(JSON.stringify(empty?[]:[
      {...row,entry_id:seed,request_id:seed,kind:"opening",amount_satang:0,evidence_revision:null},row]));
    else if(req.url?.startsWith("/rest/v1/club_cashbook?"))res.end(JSON.stringify([{evidence_webp:"\\x52494646"}]));
    else {res.writeHead(404);res.end("{}");}
  });
  const seed=randomUUID();
  let server,app;
  try{
    db.listen(49517,"127.0.0.1");await once(db,"listening");
    app=next({dev:false,hostname:"127.0.0.1"});await app.prepare();
    server=createServer(app.getRequestHandler());server.listen(0,"127.0.0.1");await once(server,"listening");
    const base="http://127.0.0.1:"+server.address().port;allowed.add(base);
    for(const path of ["/admin/finance","/admin/finance/evidence/"+id+"/1"]){
      const response=await fetch(base+path,{redirect:"manual"});
      assert.equal(response.status,307);assert.equal(new URL(response.headers.get("location"),base).pathname,"/admin/login");
    }
    assert.equal(calls,0);
    const exp=String(Date.now()+30_000);
    const headers={cookie:"ksw-admin-session="+exp+"."+createHmac("sha256",secret).update(exp).digest("hex")};
    for(let i=0;i<2;i++){
      const r=await fetch(base+"/admin/finance",{headers});
      assert.equal(r.status,200);assert.match(await r.text(),/Synthetic cashbook fixture/);
      assert.match(r.headers.get("cache-control"),/no-store/);
    }
    const proof=await fetch(base+"/admin/finance/evidence/"+id+"/1",{headers});
    assert.equal(proof.status,200);assert.equal(proof.headers.get("content-type"),"image/webp");
    assert.match(proof.headers.get("cache-control"),/private, no-store/);
    empty=true;
    assert.match(await (await fetch(base+"/admin/finance",{headers})).text(),/ยังไม่มีรายการในช่วงเวลาและตัวกรองนี้/);
    fail=true;const r=await fetch(base+"/admin/finance",{headers});
    assert.match(await r.text(),/โหลดสมุดเงินสดไม่ได้/);
  }finally{
    for(const s of [server,db])if(s?.listening){s.closeAllConnections();await new Promise(resolve=>s.close(resolve));}
    await app?.close();globalThis.fetch=nativeFetch;
  }
});
