import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";

export function prepareTacticalFixture(sql) {
  sql(`create table teams(id uuid primary key default gen_random_uuid(),name text,short_name text,logo_url text,is_ksw boolean);
    insert into teams(name,is_ksw) values('Fixture opponent', false);
    insert into club_members(id,nickname,is_active,lineup_enabled) values(gen_random_uuid(),'Fixture midfielder',true,true);
    create table club_member_football_ratings(member_id uuid,rating_type text,pace int,shooting int,passing int,dribbling int,
      defending int,physical int,gk_diving int,gk_handling int,gk_kicking int,gk_reflexes int,gk_speed int,gk_positioning int,overall int);
    grant select(id,nickname,photo_url,shirt_number,birth_year_be,is_active,lineup_enabled,membership_type) on club_members to anon;
    grant select on teams,club_member_football_ratings to anon; notify pgrst,'reload schema';`);
}

export async function verifyNavigation({sql,get,nav,submit,authLogin,base,member,email,viewer,admin,a,b,reads}) {
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  prepareTacticalFixture(sql);
  assert.equal(sql(`select has_function_privilege('service_role','club_access_tactical(text)','execute')
    and not has_function_privilege('anon','club_access_tactical(text)','execute')
    and not has_function_privilege('authenticated','club_access_tactical(text)','execute')
    and pg_get_function_result('club_access_current(text)'::regprocedure)='TABLE(finance_read boolean)'`),"t");
  const path="/lineup-builder", matrix=[{}, {RSC:"1"}, {RSC:"1","Next-Router-Prefetch":"1"}];
  async function denied(cookie) {
    assert.equal((await nav(cookie)).tactical,false);
    const before=reads();
    for(const headers of matrix){
      const r=await get(path,cookie,headers);
      assert.equal(r.status,307);assert.equal(new URL(r.headers.get("location"),base).pathname,"/member");
      assert.match(r.headers.get("cache-control"),/private.*no-store/);assert.match(r.headers.get("x-robots-tag"),/noindex/);
      assert.doesNotMatch(await r.text(),/Fixture midfielder|Fixture opponent/);
    }
    const slash=await get(path+"/",cookie);
    assert([307,308].includes(slash.status));assert(!/Fixture midfielder/.test(await slash.text()));
    assert.equal(reads(),before,"denied requests must not query the lineup payload");
  }
  async function allowed(cookie) {
    assert.equal((await nav(cookie)).tactical,true);
    for(const headers of matrix.slice(0,2)){
      const before=reads(),r=await get(path,cookie,headers);
      assert.equal(r.status,200);assert.match(r.headers.get("cache-control"),/no-store/);
      assert.match(r.headers.get("x-robots-tag"),/noindex/);
      const body=await r.text();assert.match(body,/Fixture midfielder/);assert.match(body,/Fixture opponent/);
      assert(reads()>before,"successful requests used the scoped payload reader");
    }
  }
  await denied("");await denied(b);await allowed(a);await allowed(admin);
  sql(`update club_access_grants set finance_read=false where email='${email}';
    update club_access_grants set finance_read=true where email='${viewer}'`);
  await denied(a);
  // Both accounts just used OTP. Respect the isolated GoTrue fixture's 1s resend window.
  await delay(1200);
  const linked=await authLogin(email),external=await authLogin(viewer);
  assert.equal((await nav(linked)).finance,false);await allowed(linked);
  assert.equal((await nav(external)).finance,true);await denied(external);
  assert.equal((await get("/club-finance",linked)).status,307);
  assert.equal((await get("/club-finance",external)).status,200);
  await browserChecks({base,admin,linked,external});
  const sessionSql=`select s.session_id from ksw_access.sessions s join club_access_grants g using(user_id) where g.member_id='${member}'`;
  sql(`update ksw_access.sessions set revision=gen_random_uuid() where session_id=(${sessionSql})`);await denied(linked);
  sql(`update ksw_access.sessions s set revision=g.revision from club_access_grants g where s.user_id=g.user_id and g.member_id='${member}'`);
  sql(`update auth.sessions set not_after=now()-interval '1 minute' where id=(${sessionSql})`);await denied(linked);
  sql(`update auth.sessions set not_after=null where id=(${sessionSql})`);
  sql(`update club_members set is_active=false where id='${member}'`);await denied(linked);
  sql(`update club_members set is_active=true,updated_at=now() where id='${member}'`);await denied(linked);
  sql(`update club_members set updated_at=now()-interval '1 day' where id='${member}'`);await allowed(linked);
  sql("revoke execute on function club_access_tactical(text) from service_role");
  await denied(linked);assert.equal((await nav(external)).finance,true);await allowed(admin);
  sql("grant execute on function club_access_tactical(text) to service_role");
  sql(`update ksw_access.sessions set expires_at=now()-interval '1 second' where session_id=(${sessionSql})`);await denied(linked);
  sql(`update club_access_grants set login_enabled=false where member_id='${member}'`);await denied(linked);
  sql(`delete from auth.users where id=(select user_id from club_access_grants where member_id='${member}')`);
  assert.equal(sql(`select status from club_access_admin_list() where member_id='${member}'`),"unbound");await denied(linked);
  assert.equal((await submit("/member",{operation:"logout"},external)).status,303);
  assert.equal((await nav(external)).member,false);await denied(external);
  console.log("PASS navigation: real Auth/SQL grants and deadlines, member with/without finance, external finance, admin, no session, stale, inactive, revoked, RPC failure; direct/flight/prefetch denial without payload reads; finance and logout unchanged.");
}

async function browserChecks({base,admin,linked,external}) {
  const {chromium}=createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE||"playwright");
  const browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-sync","--disable-background-networking","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const publicPaths=["/","/team","/gallery","/partners","/competitions"];
  const names={th:["หน้าแรก","สมาชิกชมรม","คลังภาพ","พันธมิตร","บันทึกการแข่งขัน","วางแผนการเล่น","การเงินชมรม","จัดการระบบ"],
    en:["Home","Team","Gallery","Partners","KSW Chronicle","Tactics Board","Club Finance","Admin"],
    "zh-Hans":["首页","球队","相册","合作伙伴","KSW 赛事档案","战术板","俱乐部财务","管理"]};
  try {
    for(const [cookie,paths] of [["",[]],[external,["/club-finance"]],[linked,["/lineup-builder"]],[admin,["/lineup-builder","/club-finance","/admin"]]]) {
      const ctx=await browser.newContext({serviceWorkers:"block",hasTouch:true,reducedMotion:"reduce"});
      await ctx.route("**/*",route=>new URL(route.request().url()).origin===base ? route.continue():route.abort());
      if(cookie){const at=cookie.indexOf("=");await ctx.addCookies([{url:base,name:cookie.slice(0,at),value:cookie.slice(at+1)}]);}
      const p=await ctx.newPage();p.setDefaultTimeout(8000);
      for(const locale of cookie===admin ? ["th","en","zh-Hans"] : ["th"]){
        await ctx.addCookies([{url:base,name:"ksw-public-language",value:locale}]);
        for(const width of cookie===admin ? [320,390,1280,1440] : [1440]){
          await p.setViewportSize({width,height:width<500?844:900});
          await p.goto(base+(cookie===admin||cookie===linked?"/lineup-builder":"/"),{waitUntil:"domcontentloaded"});
          const head=p.getByRole("banner"), foot=p.getByRole("contentinfo");
          await foot.locator('a[href="/member"]').waitFor();
          const mobile=width<1280;
          if(mobile)await head.locator('button[aria-expanded]:not([aria-haspopup])').tap();
          const menu=head.locator("nav:visible"), links=menu.locator('a[href^="/"]');
          assert.deepEqual(await links.evaluateAll(es=>es.map(e=>e.getAttribute("href"))),[...publicPaths,...paths]);
          if(cookie===admin)assert.deepEqual(await links.allTextContents(),names[locale]);
          assert.deepEqual(await foot.locator('nav a[href^="/"]').evaluateAll(es=>es.map(e=>e.getAttribute("href"))),[...publicPaths,"/member"]);
          assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          if(!mobile){
            const n=await menu.boundingBox(),s=await head.locator('[aria-haspopup="menu"]').boundingBox(),logo=await head.locator('a[href="/"]').first().boundingBox();
            assert(logo.x+logo.width<n.x && s.x-(n.x+n.width)>=0 && s.x-(n.x+n.width)<=24);
            const tops=await links.evaluateAll(es=>es.map(e=>e.getBoundingClientRect().top));assert(Math.max(...tops)-Math.min(...tops)<2);
          }
          if(cookie===admin && locale==="th" && [390,1440].includes(width) && process.env.KSW_QA_OUTPUT){
            await mkdir(process.env.KSW_QA_OUTPUT,{recursive:true});await p.evaluate(()=>document.fonts.ready);
            await sharp(await head.screenshot({animations:"disabled"})).webp().toFile(join(process.env.KSW_QA_OUTPUT,"nav-"+width+".webp"));
          }
          if(mobile)await head.locator('button[aria-expanded]:not([aria-haspopup])').tap();
        }
      }
      if(cookie===linked){
        await p.getByRole("button",{name:"คู่มือแผนการเล่น",exact:true}).click();
        await p.getByRole("dialog").waitFor();await p.keyboard.press("Escape");
      }
      await ctx.close();
    }
  } finally {await browser.close();}
  console.log("PASS navigation UI: guest, finance-only, roster and Admin; TH/EN/ZH; 320/390/1280/1440; guide and account entry.");
}
