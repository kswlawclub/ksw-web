import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";

export async function verifyLineupBrowser({base,admin,sql,member,save,studio}) {
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE||"playwright");
  const browser=await chromium.launch({channel:"chrome",headless:true,args:[
    "--disable-sync","--disable-background-networking","--no-proxy-server",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const out=process.env.KSW_QA_OUTPUT;
  try {
    if(out) await mkdir(out,{recursive:true});
    for(const locale of ["th","en"]){
      const ctx=await browser.newContext({hasTouch:true,reducedMotion:"reduce",serviceWorkers:"block"});
      await ctx.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
      await ctx.addCookies([{url:base,name:admin.split("=")[0],value:admin.split("=")[1]},
        {url:base,name:"ksw-admin-language",value:locale}]);
      ctx.setDefaultTimeout(8500);
      const p=await ctx.newPage(), errors=[];
      p.on("pageerror",e=>errors.push(e.message));
      const path=base+"/admin/members";
      const row=p.locator(".mr-row").filter({hasText:"Synthetic member"});
      const toggle=row.getByRole("switch");
      const on=locale==="th"?"จัดตัวได้":"In lineup pool";
      const off=locale==="th"?"ไม่จัดตัว":"Not in lineup pool";
      const ready=async (enabled,button=toggle)=>{
        await button.getByText(enabled?on:off,{exact:true}).waitFor();
        assert.equal(await button.getAttribute("aria-checked"),String(enabled));
      };
      await p.goto(path);
      await ready(true);
      for(const width of [320,390,1366]){
        await p.setViewportSize({width,height:width===1366?900:844});
        await p.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);});
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        assert.ok(await p.locator(".mr-row .mr-switch").evaluateAll(list=>list.length===3&&list.every(el=>{
          const r=el.getBoundingClientRect();
          return r.height>=44 && r.left>=0 && r.right<=innerWidth && el.scrollWidth<=el.clientWidth+1;
        })));
        if(out)await p.screenshot({path:join(out,locale+"-"+width+".png")});
      }
      await p.getByRole("tab").last().click();
      await p.getByText(/Inactive sample/).first().waitFor();
      assert.equal(await p.getByRole("switch").count(),0);
      await p.getByRole("tab").first().click();
      await toggle.focus();
      await p.keyboard.press("Space");
      await ready(false);
      assert.ok(await toggle.evaluate(el=>el===document.activeElement));
      assert.doesNotMatch(await studio(),/Synthetic member/);
      await p.reload();
      await ready(false);
      await row.locator(".mr-name").click();
      const dialog=p.locator("dialog[open]");
      await dialog.getByText(off,{exact:true}).waitFor();
      await dialog.locator("footer .mc-primary").click();
      await dialog.locator("summary").nth(1).click();
      const editSwitch=dialog.getByRole("switch");
      await ready(false,editSwitch);
      await editSwitch.tap();
      await ready(true,editSwitch);
      await dialog.locator("footer .mc-primary").click();
      await p.locator(".mr-profile[open]").getByText(on,{exact:true}).waitFor();
      await p.keyboard.press("Escape");
      await ready(true);
      await p.reload();
      await ready(true);
      assert.match(await studio(),/Synthetic member/);

      // A second Admin writes while this tab keeps its old revision.
      const revision=sql("select revision from club_lineup_preferences where member_id='"+member+"'");
      assert.ok((await save(member,false,revision)).ok);
      await toggle.click();
      await p.locator(".mr-page > .mr-error").waitFor();
      await ready(false);
      const clicks=[];
      p.on("request",req=>{if(req.url()===path && req.method()==="POST") clicks.push(req.method());});
      await toggle.evaluate(el=>{el.click();el.click();});
      await ready(true);
      assert.equal(clicks.length,1);
      const filter=p.locator(".mr-filters");
      await filter.locator("summary").click();
      await filter.locator("select").nth(2).selectOption("yes");
      await filter.locator("summary").click();
      await ready(true);
      assert.equal(await p.locator(".mr-row").count(),2);
      await toggle.press("Enter");
      await row.waitFor({state:"detached"});
      await p.waitForFunction(()=>document.activeElement?.classList.contains("mr-switch"));
      assert.equal(await filter.locator("select").nth(2).inputValue(),"yes");
      await p.locator(".mr-reset").click();
      await ready(false);
      await toggle.tap();
      await ready(true);
      assert.deepEqual(errors,[]);
      await ctx.close();
      console.log("PASS",locale,"320/390/1366, inactive tab, keyboard/focus, profile, editor, stale response, double clicks, filters and reload");
    }
  } finally {await browser.close();}
}
