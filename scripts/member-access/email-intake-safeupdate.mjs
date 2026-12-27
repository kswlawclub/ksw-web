// #156: synthetic loopback reproduction, not an Android device or a release runner.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const lineUA = "Mozilla/5.0 (Linux; Android 14; Mobile; wv) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.86 Mobile Safari/537.36 Line/14.20.0";

async function submitMatrix({base,form,legacy,api,address}, expected, check) {
  const {chromium} = createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
  const browser = await chromium.launch({channel:"chrome",headless:true,args:[
    "--disable-sync","--disable-background-networking","--no-proxy-server",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  try {
    for (const mobile of [true,false]) {
      const context = await browser.newContext({serviceWorkers:"block", ...(mobile && {
        hasTouch:true, isMobile:true, viewport:{width:390,height:844}, userAgent:lineUA,
      })});
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      for (const path of [form,legacy]) {
        const entry = await page.goto(base+path,{waitUntil:"networkidle"});
        assert.equal(entry.status(),200);
        assert.equal(entry.request().redirectedFrom(),null);
        assert.equal(page.url(),base+path);
        assert.equal(await page.locator('meta[name="referrer"]').getAttribute("content"),"no-referrer");
        await page.getByRole("combobox").fill("หนึ่ง");
        const option = page.getByRole("option",{name:"ทนายตัวอย่าง หนึ่ง"});
        const send = page.getByRole("button",{name:"ส่งคำขอ",exact:true});
        if (mobile) await option.tap(); else await option.click();
        await page.locator("#mailbox").fill(address);
        const posted = page.waitForResponse(r=>r.url()===base+api && r.request().method()==="POST");
        if (mobile) await send.tap(); else await send.click();
        const response = await posted;
        const request = response.request();
        assert.equal(request.redirectedFrom(),null);
        const headers = await request.allHeaders();
        assert.equal(headers.origin,base);
        assert.equal(headers.referer,undefined);
        assert.equal(headers["sec-fetch-site"],"same-origin");
        assert.equal(headers["x-ksw-intake"],"1");
        assert.match(headers["content-type"],/^application\/x-www-form-urlencoded;\s*charset=utf-8$/i);
        if (mobile) assert.equal(headers["user-agent"],lineUA);
        assert.equal(response.status(),expected);
        assert.equal(await response.text(),"");
        await page.getByText(expected===202 ? "ส่งคำขอแล้ว" : "ยังยืนยันการส่งไม่ได้ กรุณาลองอีกครั้ง",
          {exact:true}).waitFor();
        check();
        console.log("PASS",mobile?"Chromium LINE-UA emulation":"Chrome desktop",path,expected);
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

export async function reproduceIntakeIncident(options) {
  const {base,sql,direct,rev,member,address} = options;
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  const rpc = "public.club_intake_submit(uuid,uuid,text)";
  const attempts = ()=>Number(sql("select attempts from ksw_access.email_intake"));
  const count = ()=>Number(sql("select count(*) from ksw_access.email_requests"));
  const security = ()=>sql("select oid,proowner,prosecdef,proconfig,proacl from pg_proc where oid='"+rpc+"'::regprocedure");
  const before = security();
  const failed = await direct("service_role","rpc/club_intake_submit",{p_revision:rev,p_member:member,p_email:address});
  assert.equal(failed.status,400);
  const failure = await failed.json();
  assert.equal(failure.code,"21000");
  assert.match(failure.message,/UPDATE requires a WHERE clause/i);
  await submitMatrix(options,503,()=>{
    assert.equal(attempts(),0);
    assert.equal(count(),0);
  });

  // Demonstrate only the proposed statement in the disposable fixture. Do not
  // edit the shipped migration or silently run this in the regular suite.
  const original = sql("select pg_get_functiondef('"+rpc+"'::regprocedure)");
  const update = "update ksw_access.email_intake set window_start=gate.window_start, attempts=gate.attempts+1";
  assert.equal(original.split(update+";").length,2);
  sql(original.replace(update+";", update+" where singleton = gate.singleton;")+";");
  assert.equal(security(),before);
  return async () => {
    let expected = attempts();
    await submitMatrix(options,202,()=>{
      assert.equal(attempts(),++expected);
      assert.equal(count(),1);
    });
  };
}
