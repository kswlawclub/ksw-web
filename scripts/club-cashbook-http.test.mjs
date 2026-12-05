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
    amount_satang:7500,category:"PRIVATE_CATEGORY",description:"Synthetic cashbook fixture",private_note:"PRIVATE_NOTE",reason:"PRIVATE_REASON",
    recorded_at:"2026-12-03T10:00:00Z",actor:"shared_admin",evidence_revision:1};
  const db=createServer((req,res)=>{
    calls++;res.setHeader("Content-Type","application/json");
    if(req.headers.apikey!=="fixture-only"){res.writeHead(403);res.end("{}");return;}
    if(fail){res.writeHead(400);res.end('{"message":"synthetic error"}');return;}
    if(req.url==="/rest/v1/rpc/club_cashbook_history")res.end(JSON.stringify(empty?[]:[
      {...row,entry_id:seed,request_id:seed,kind:"opening",business_date:"2026-11-01",amount_satang:0,evidence_revision:null},
      {...row,revision:1,description:"SUPERSEDED_DESCRIPTION",amount_satang:17},
      {...row,revision:2,request_id:corrected,operation:"correct"},
      {...row,entry_id:expense,request_id:expense,kind:"expense",amount_satang:2125,description:"Synthetic equipment",business_date:"2027-01-04"}]));
    else if(req.url?.startsWith("/rest/v1/club_cashbook?"))res.end(JSON.stringify([{evidence_webp:"\\x52494646"}]));
    else {res.writeHead(404);res.end("{}");}
  });
  const seed=randomUUID(),corrected=randomUUID(),expense=randomUUID();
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
    const exp=String(Date.now()+240_000);
    const headers={cookie:"ksw-admin-session="+exp+"."+createHmac("sha256",secret).update(exp).digest("hex")};
    const preview=base+"/club-finance";
    const expired="1000000000000";
    const denied=["","sb-fixture-auth-token=ordinary","ksw-admin-session=invalid",
      "ksw-admin-session="+expired+"."+createHmac("sha256",secret).update(expired).digest("hex")];
    async function checkDenied(){
      const before=calls;
      for(const cookie of denied)for(const extra of [{},{RSC:"1","Next-Router-Prefetch":"1"}]){
        const r=await fetch(preview,{redirect:"manual",headers:{cookie,...extra}});
        assert.equal(r.status,307);assert.equal(new URL(r.headers.get("location"),base).pathname,"/admin/login");
        assert.match(r.headers.get("cache-control"),/no-store/);
      }
      assert.equal(calls,before);
    }
    await checkDenied();
    for(const extra of [{},{RSC:"1"}]){
      const r=await fetch(preview+"?period=all",{headers:{...headers,...extra}});
      assert.equal(r.status,200);assert.match(r.headers.get("cache-control"),/private/);assert.match(r.headers.get("cache-control"),/no-store/);
      assert.match(r.headers.get("x-robots-tag"),/noindex/);
      if(extra.RSC)assert.match(r.headers.get("content-type"),/text\/x-component/);
      const body=await r.text();
      if(!extra.RSC){assert.ok(body.includes("สรุปรายรับ–รายจ่าย"));assert.ok(!body.includes("แสดงงวด"));}
      for(const sentinel of [id,seed,corrected,expense,"PRIVATE_","SUPERSEDED_DESCRIPTION","shared_admin","evidence_revision","/admin/finance/evidence","ประวัติการบันทึก"])assert.ok(!body.includes(sentinel),sentinel);
      for(const safe of ["53.75","75.00","21.25","Synthetic cashbook fixture","Synthetic equipment"])assert.ok(body.includes(safe),safe);
    }
    await checkDenied(); // No shared cache after an authorized response.
    async function figures(period){
      const html=await (await fetch(preview+"?period="+period,{headers})).text();
      return [...html.matchAll(/<dd\b[^>]*>([^<]*)<\/dd>/g)].map(m=>m[1]);
    }
    assert.deepEqual(await figures("2026-11"),Array(4).fill("฿0.00"));
    assert.deepEqual(await figures("all"),["฿0.00","+฿75.00","−฿21.25","฿53.75"]);
    assert.deepEqual(await figures("2025"),Array(4).fill("—"));
    for(const [period,expected,absent] of [["2026","75.00","Synthetic equipment"],["2027-01","53.75","Synthetic cashbook fixture"],["2025","ช่วงเวลานี้อยู่ก่อนวันเปิดสมุด","Synthetic cashbook fixture"],["2026-11","ไม่มีรายการในช่วงเวลานี้","Synthetic cashbook fixture"]]){
      const body=await (await fetch(preview+"?period="+period,{headers})).text();assert.ok(body.includes(expected));assert.ok(!body.includes(absent));
    }
    if(process.env.KSW_PLAYWRIGHT_MODULE){
      const {verifyPreview}=await import("./lib/club-finance-browser.mjs");
      await verifyPreview({base,cookie:headers.cookie.split("=")[1],setEmpty:value=>{empty=value},setFail:value=>{fail=value}});
    }
    for(let i=0;i<2;i++){
      const r=await fetch(base+"/admin/finance",{headers});
      assert.equal(r.status,200);assert.match(await r.text(),/Synthetic cashbook fixture/);
      assert.match(r.headers.get("cache-control"),/no-store/);
    }
    const proof=await fetch(base+"/admin/finance/evidence/"+id+"/1",{headers});
    assert.equal(proof.status,200);assert.equal(proof.headers.get("content-type"),"image/webp");
    assert.match(proof.headers.get("cache-control"),/private, no-store/);
    empty=true;
    assert.match(await (await fetch(preview,{headers})).text(),/ยังไม่ได้ตั้งยอดเริ่มต้น/);
    assert.match(await (await fetch(base+"/admin/finance",{headers})).text(),/ยังไม่มีรายการในช่วงเวลาและตัวกรองนี้/);
    fail=true;const r=await fetch(base+"/admin/finance",{headers});
    assert.match(await r.text(),/โหลดสมุดรับ–จ่ายเงินชมรมไม่ได้/);
    const previewError=await (await fetch(preview,{headers})).text();
    assert.match(previewError,/โหลดข้อมูลการเงินไม่ได้/);assert.doesNotMatch(previewError,/เงินกองกลางคงเหลือปัจจุบัน|ยอดคงเหลือ ณ สิ้นงวด|0\.00/);
  }finally{
    for(const s of [server,db])if(s?.listening){s.closeAllConnections();await new Promise(resolve=>s.close(resolve));}
    await app?.close();globalThis.fetch=nativeFetch;
  }
});
