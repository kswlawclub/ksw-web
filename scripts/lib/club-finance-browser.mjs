import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";

// Optional browser phase of the loopback HTTP fixture. Never accepts a target URL from the environment.
export async function verifyPreview({base,cookie,setEmpty,setFail}) {
  assert.equal(new URL(base).hostname,"127.0.0.1");
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE);
  const browser=await chromium.launch({executablePath:process.env.KSW_CHROMIUM,headless:true,
    args:["--disable-background-networking","--disable-sync","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  try {
    for(const [name,width,height] of [["desktop",1440,900],["mobile",375,812],["narrow",320,720]]){
      const ctx=await browser.newContext({viewport:{width,height},hasTouch:name==="mobile",serviceWorkers:"block"});
      await ctx.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
      await ctx.routeWebSocket("**/*",ws=>ws.close());
      const p=await ctx.newPage(),nav=p.getByRole("link",{name:"Club Finance",exact:true});
      const menu=p.getByRole("button",{name:"Toggle navigation"});
      async function showMenu(){if(await menu.isVisible()&&await menu.getAttribute("aria-expanded")==="false")await menu.click()}
      const fit=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
      async function snap(state){if(process.env.KSW_SCREENSHOT_DIR){
        await mkdir(process.env.KSW_SCREENSHOT_DIR,{recursive:true});
        await p.screenshot({path:join(process.env.KSW_SCREENSHOT_DIR,name+"-"+state+".png"),animations:"disabled"});
      }}
      for(const ordinary of [false,true]){
        if(ordinary)await ctx.addCookies([{name:"sb-fixture-auth-token",value:"ordinary",url:base}]);
        const checked=p.waitForResponse(r=>r.url()===base+"/api/admin/session");
        await p.goto(base+"/club-finance");assert.equal((await (await checked).json()).authenticated,false);
        assert.equal(new URL(p.url()).pathname,"/admin/login");await showMenu();assert.equal(await nav.count(),0);
      }
      await ctx.addCookies([{name:"ksw-admin-session",value:cookie,url:base,httpOnly:true}]);
      setEmpty(true);await p.goto(base+"/admin/finance");await p.getByRole("button",{name:"ตั้งยอดเริ่มต้น"}).waitFor();
      for(const kind of ["รายรับ","รายจ่าย"])assert(await p.getByRole("button",{name:kind,exact:true}).isDisabled());
      await snap("setup");setEmpty(false);await p.reload();
      assert(await p.getByRole("button",{name:"รายรับ",exact:true}).isEnabled());
      await p.getByLabel("ช่วงเวลา").selectOption("");
      const totals=await p.locator("main dl dd").allTextContents();
      await showMenu();await nav.waitFor();
      await nav.focus();await p.keyboard.press("Enter");await p.waitForURL("**/club-finance");assert(await fit());
      const period=p.getByLabel("ช่วงเวลา"),current=p.locator('[aria-labelledby="current-fund"]');
      const balance=await current.innerText();
      const settled=async value=>{
        await p.waitForURL("**/club-finance?period="+value);
        await p.waitForFunction(v=>document.querySelector('select[name="period"]')?.value===v &&
          document.querySelector('main [role="status"]')?.textContent===document.querySelector('select option:checked')?.textContent,value);
        assert.equal(await current.innerText(),balance);assert(await fit());
      };
      await period.focus();await p.keyboard.press("Home");await settled("all");
      assert.deepEqual(await p.locator("main dl dd").allTextContents(),[totals[0],"+"+totals[1],"−"+totals[2],totals[3]]);
      assert.equal(await p.locator("main button").count(),0);await snap("statement");
      await period.selectOption("2026-11");await settled("2026-11");
      assert.deepEqual(await p.locator("main dl dd").allTextContents(),Array(4).fill("฿0.00"));
      await period.selectOption("2026");await settled("2026");
      await p.reload();await settled("2026");
      await p.goBack();await settled("2026-11");await p.goForward();await settled("2026");
      // Hold the older navigation until the newest selection has rendered.
      let unblock;const gate=new Promise(resolve=>{unblock=resolve});
      const delayed=async route=>{await gate;await route.continue().catch(()=>{})};
      const pattern=/period=2027-01(&|$)/;
      await p.route(pattern,delayed);
      try {
        await period.selectOption("2027-01");await p.getByText("กำลังโหลดงวด…").waitFor();
        assert(!await p.locator("main dl").isVisible());assert(!await p.locator("#statement-rows").isVisible());
        await period.selectOption("all");
      } finally {unblock();await p.unroute(pattern,delayed)}
      await settled("all");
      setFail(true);await p.reload();await p.getByRole("alert").filter({hasText:"โหลดข้อมูลการเงินไม่ได้"}).waitFor();setFail(false);
      await ctx.clearCookies();await p.reload();await p.waitForURL("**/admin/login");await showMenu();assert.equal(await nav.count(),0);
      await ctx.close();console.log(name+" preview/menu/keyboard/viewport/session removal, Admin parity and opening UX passed");
    }
  } finally {setFail(false);setEmpty(false);await browser.close()}
}
