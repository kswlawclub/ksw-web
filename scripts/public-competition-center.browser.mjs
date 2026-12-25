import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import * as organizer from "./standard-cup.browser.mjs";

let cup, published = false, status = "upcoming", reads = 0;
const sponsor = randomUUID();
const grid = process.argv.includes("--sponsor-grid") ? await import("./center-partners.browser.mjs") : null;
let hasPartners = true, hasClub = true, guestJunctionReads = 0;
const sharePreview = process.argv.includes("--share-preview");
const scrollChecks = process.argv.includes("--dialog-scroll");
const title = scrollChecks ? "ฟุตบอลถ้วยมิตรภาพและกิจกรรมชุมชนสัมพันธ์ · International Community Football Festival · รุ่นทั่วไป"
  : sharePreview ? "LAWYER’S CUP ครั้งที่ 28 เพชรสามวัง · รุ่นทั่วไป" : "ฟุตบอลถ้วยมิตรภาพ · รุ่นทั่วไป";
const slug = sharePreview ? "lawyers-cup-28-general" : "friendship-fixture";
export function bind(local) {
  cup = local;
  organizer.useLocalCluster(local);
}

// Only the local engine fixture mutates. HTTP access to the synthetic public site is read-only.
export async function fixture(req, res, u, table, leagues) {
  const where = u.searchParams;
  const send = rows => {
    res.end(JSON.stringify(req.headers.accept?.includes("vnd.pgrst.object") ? rows[0] ?? null : rows));
    return true;
  };
  if (table === "standard_cup_state") {
    assert(published);
    assert.equal(req.headers.apikey, "fixture-server-only");
    reads++;
    return organizer.fixture(req, res, u, table, leagues);
  }
  assert(["GET","HEAD"].includes(req.method));
  if (table === "leagues") {
    const event = { ...leagues[5], id:cup.id, name:title, slug, is_featured:true, is_published:published,
      is_active:status === "active", season_status:status, location:"อุทยานกีฬาริมน้ำ",
      start_date:cup.current.slots[0].start.slice(0,10), end_date:cup.current.slots.at(-1).start.slice(0,10), cover_image_url:"/images/ksw-highlights/highlight-action.jpg" };
    const rows = [event, ...leagues.map(l => ({ ...l, season_status:"completed", is_active:false }))];
    assert.equal(where.get("is_published"),"eq.true");
    return send(rows.filter(r => r.is_published && ["slug","id","season_status","competition_type"].every(k =>
      !where.has(k) || where.get(k) === "eq." + r[k])));
  }
  if (table === "gallery_items") return send([{ id: "team", title:"Club", category:"team-photo", is_active:true,
    is_featured:true, image_url:"/images/ksw-highlights/highlight-team-huddle.jpg" }]);
  if (table === "sponsors" && grid) return send(grid.rows());
  if (table === "sponsors" && !hasPartners) return send([]);
  if (table === "sponsors") return send([
    {id:sponsor, name:"Peak", logo_url:"/sample/01.svg", website_url:"https://example.invalid/partner", tier:"main", is_active:true},
    {id:"test", name:"Coast", logo_url:"/sample/02.svg", tier:"official", is_active:true},
    {id:"absent", name:"Inactive brand", logo_url:"/sample/03.svg", tier:"supporter", is_active:false},
  ]);
  const scope = where.get("competition_id") ?? where.get("league_id");
  if (scope && !scope.includes(cup.id)) return send([]);
  if (table === "competition_teams" && req.headers.apikey === "fixture-only") {
    guestJunctionReads++;
    return send([]);
  }
  if (table === "teams" || table === "competition_teams") {
    const teams = cup.tables.teams.map(t => {
      const i = cup.current.teams.findIndex(v => v.team_id === t.id);
      const ksw = t.name === "KSW L.C.";
      return { ...t, is_ksw:where.get("select")?.includes("is_ksw") ? hasClub && ksw : undefined, is_active:true,
        short_name:ksw ? "KSW" : t.name.startsWith("ธารา") ? "THU" : "FC" + (i+1),
        logo_url:ksw ? "/team-logos/ksw-lc.webp" : "/sample/" + (i+1) + ".svg" };
    });
    if (table === "teams") return send(teams.filter(t => !where.has("id") || where.get("id").includes(t.id)));
    return send(cup.tables.competition_teams.map(t => ({ ...t, teams:teams.find(v=>v.id===t.team_id) })));
  }
  if (table === "matches" && where.has("status"))
    return send(cup.tables.matches.filter(m=>where.get("status").includes(m.status))
      .sort((a,b)=>Date.parse(a.match_date)-Date.parse(b.match_date)));
  return organizer.fixture(req,res,u,table,leagues);
}

export async function verify({ p, ctx, base, visit, capture, choose }) {
  const path = "/competitions/" + slug;
  const publicUrl = "https://kswlawyersclub.com" + path;
  async function localTeamLink(id) {
    const url = await p.locator("dialog[open] input").inputValue();
    assert.equal(url, publicUrl + "#view=team&team=" + id);
    return base + path + new URL(url).hash;
  }
  const widths = [320,375,390,1280,1440];
  const main = p.locator("main");
  const events = [];
  await p.route("**/api/analytics/events", route => {
    events.push(route.request().postDataJSON());
    return route.fulfill({status:204});
  });
  const sampleLogos = context => context.route(base + "/sample/*.svg", route => {
    const id = route.request().url().split("/").at(-1).split(".")[0];
    const color = ["#225685","#0f634e","#8e2932","#182d40","#5e446f"][Number(id) % 5];
    const body = id.startsWith("0")
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="48"><path fill="${color}" d="M2 39L18 5l16 34-16-12z"/><text x="39" y="33" fill="${color}" font-size="24" font-family="sans-serif" font-weight="bold">${id==="01"?"PEAK":"Coast"}</text></svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><path d="M5 6L24 2l19 4v19q0 13-19 21Q5 38 5 25z" fill="${color}"/><path fill="#f6cb71" d="M6 9h36v5H6z"/><text x="24" y="33" text-anchor="middle" fill="white" font-size="19" font-family="sans-serif" font-weight="bold">${id}</text></svg>`;
    return route.fulfill({contentType:"image/svg+xml",body});
  });
  await sampleLogos(ctx);
  const link = name => main.getByRole("link",{ name, exact:true }).first();
  const button = name => main.getByRole("button",{ name, exact:true }).first();
  const tab = async name => {
    await link(name).click();
    await main.locator('nav [aria-current="page"]').filter({hasText:name}).waitFor();
  };
  const sizes = async (name, anchor, page = p) => {
    const content = page.locator("main");
    for (const width of widths) {
      const height = width===390 && name==="completed" ? 1330 : width===1440 && name==="history" ? 1630
        : width<760 ? 844 : name==="bracket" && width===1440 ? 1920 : 960;
      await page.setViewportSize({width,height});
      await page.mouse.move(1,1);
      await page.evaluate(async () => {
        await document.fonts.ready;
        window.scrollTo({top:0,behavior:"instant"});
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      });
      const overflow = await content.evaluate(node => [...node.querySelectorAll("button, a, select, input, h1, h2, article")]
        .filter(e => {
          const rect = e.getBoundingClientRect();
          return rect.width && (rect.left < -1 || rect.right > innerWidth+1) && !e.closest('[role="region"],table,.overflow-x-auto');
        }).map(e=>e.tagName+":"+e.textContent.slice(0,25)));
      assert.deepEqual(overflow,[],name+" "+width+" "+overflow);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if (width===390 || width===1440) {
        if (anchor) await anchor.evaluate(el=>window.scrollTo({top:el.getBoundingClientRect().top+scrollY-80,behavior:"instant"}));
        await page.evaluate(async()=>Promise.all([...document.querySelectorAll("main img")].filter(i=>i.getClientRects().length && i.getBoundingClientRect().top<innerHeight && i.getBoundingClientRect().bottom>0).map(i=>i.decode().catch(()=>{}))));
        if (["announcement","spotlight","overview","filters"].includes(name) || process.argv.includes("--team-history")) await capture(name+"-"+width,{},page);
      }
    }
    await page.setViewportSize({width:390,height:844});
  };
  const play = (ref, home, away, ph, pa) => cup.play({ type:"score", score:{ref,home,away,ph,pa} });
  const card = ref => main.locator('[data-ref="'+ref+'"]');
  const publishedPage = async () => {
    await visit(path, "th");
    await main.getByRole("heading",{name:title}).waitFor();
    assert.deepEqual(await main.locator("dd").allTextContents(),["36","80",String(cup.current.slots.filter(s=>s.match).length),
      String(cup.current.slots.filter(s=>s.match?.status==="finished").length)]);
  };

  if (grid) {
    published = true;
    status = "active";
    return grid.verify({p,base,path,visit,choose,events,capture});
  }

  if (sharePreview) {
    const { checkDenied, checkPreview, checkHomePreview, mobileProof } = await import("./competition-share-preview.browser.mjs");
    await checkDenied(base, path, title, cup.id);
    assert.equal(reads, 0);
    published = true;
    await checkHomePreview(ctx, base, capture);
    const preview = await checkPreview(base, path, title, true);
    await checkPreview(base, "/competitions/fixture-league", "Fixture league", false);
    await publishedPage();
    await button("แชร์รายการ").tap();
    const url = await p.locator("dialog[open] input").inputValue();
    assert.equal(url, publicUrl);
    await p.keyboard.press("Escape");
    await mobileProof(ctx, base, url, preview, capture);
    await link("ค้นหาทีม").tap();
    await main.getByRole("searchbox").fill("THU");
    const name = "ธารานคร ยูไนเต็ด";
    await main.locator("li").filter({hasText:name}).getByRole("link").tap();
    await button("แชร์ทีม").tap();
    const shared = await localTeamLink(cup.current.teams.find(t => t.name === name).team_id);
    await p.goto(shared);
    await main.getByRole("heading", { name, exact:true }).waitFor();
    console.log("PASS hidden/missing 404, no projection, mobile artwork tap and competition/team share destinations");
    return;
  }

  if (scrollChecks) {
    const { swipe } = await import("./dialog-scroll.browser.mjs");
    published = true;
    const cdp = await ctx.newCDPSession(p);
    const dialog = p.locator("dialog[open]");
    for (const [width,height] of [[320,568],[1280,650]]) {
      await p.setViewportSize({ width,height });
      const touch = width===320;
      const activate = locator => touch ? locator.tap() : locator.click();
      async function fits(label) {
        await dialog.waitFor();
        await p.evaluate(()=>document.fonts.ready);
        const origin = await p.evaluate(()=>scrollY);
        for (let i=0;i<6 && await dialog.evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop>1);i++) {
          await swipe(p,cdp,touch,await dialog.boundingBox());
        }
        assert(await dialog.evaluate((el,baseY)=>{
          const rect=el.getBoundingClientRect();
          const last=el.querySelectorAll("button").item(el.querySelectorAll("button").length-1);
          return rect.top>=-1 && rect.bottom<=innerHeight+1 && el.scrollWidth<=el.clientWidth+1 &&
            last.getBoundingClientRect().bottom<=rect.bottom+1 && baseY===scrollY;
        },origin),label);
        console.log("PASS",width,label);
      }
      await visit("/","th");
      await fits("announcement");
      await activate(dialog.getByRole("link",{name:"ดูโปรแกรมและผล"}));
      await p.waitForURL(base+path);
      await activate(button("แชร์รายการ"));
      await fits("share competition");
      assert.equal(await dialog.locator("input").inputValue(),publicUrl);
      await p.keyboard.press("Escape");
      await activate(link("ค้นหาทีม"));
      await main.getByRole("searchbox").fill("THU");
      const name = "ธารานคร ยูไนเต็ด";
      await activate(main.locator("li").filter({hasText:name}).getByRole("link"));
      await activate(button("แชร์ทีม"));
      await fits("share team");
      await localTeamLink(cup.current.teams.find(t=>t.name===name).team_id);
      await p.keyboard.press("Escape");
      await visit("/","th");
      await p.waitForLoadState("networkidle");
      assert.equal(await dialog.count(),0);
      await p.evaluate(id=>localStorage.removeItem("ksw:announcement:"+id),cup.id);
    }
    await cdp.detach();
    return;
  }

  if (process.argv.includes("--announcement-cta")) {
    published = true;
    const { webkit, devices } = createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
    const useWebKit = process.argv.includes("--webkit");
    const browser = useWebKit ? await webkit.launch({headless:true}) : ctx.browser();
    try {
      const device = await browser.newContext({
        ...devices[useWebKit ? "iPhone 13" : "Pixel 7"], serviceWorkers:"block",
      });
      try {
        device.setDefaultTimeout(8000);
        await device.route("**/*", r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
        await device.route("**/api/analytics/events", r => r.fulfill({status:204}));
        await sampleLogos(device);
        const page = await device.newPage();
        const docs = [], errors = [];
        page.on("pageerror", e => errors.push(e.message));
        page.on("request", r => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) docs.push(r.url()); });
        const popup = page.getByRole("dialog",{name:title});
        const open = async () => {
          await page.goto(base+"/");
          await popup.waitFor();
        };
        const staysClosed = async () => {
          await page.waitForLoadState("networkidle");
          assert.equal(page.url(),base+"/");
          assert.equal(await page.locator("dialog[open]").count(),0);
          assert(await page.locator("#competition-title").isVisible());
        };
        await open();
        const cta = popup.getByRole("link",{name:"ดูโปรแกรมและผล"});
        assert.equal(await cta.getAttribute("href"),path);
        // Observe the bubbled click after React handlers, before the browser leaves Home.
        await page.evaluate(() => window.addEventListener("click", e => {
          const a = e.target.closest("a");
          const taps = JSON.parse(sessionStorage.getItem("fixture-taps") || "[]");
          taps.push({inDialog:!!a?.closest("dialog[open]"), canceled:e.defaultPrevented});
          sessionStorage.setItem("fixture-taps", JSON.stringify(taps));
        }));
        await cta.tap();
        await page.waitForURL(base+path);
        await page.getByRole("heading",{name:title,exact:true}).waitFor();
        assert.deepEqual(await page.locator("main dd").allTextContents(),["36","80","64","0"]);
        const taps = await page.evaluate(()=>JSON.parse(sessionStorage.getItem("fixture-taps")));
        console.log(browser.browserType().name(), page.viewportSize(), "event detail after one tap", taps, "document requests",docs.length);
        assert.deepEqual(taps,[{inDialog:true,canceled:false}]);
        assert.deepEqual(docs,[base+"/",base+path]);
        assert.equal(device.pages().length,1);
        await page.goBack();
        await staysClosed();
        await page.reload();
        await staysClosed();
        for (const action of ["ปิด","ไว้ภายหลัง","Escape","backdrop"]) {
          await page.evaluate(id=>localStorage.removeItem("ksw:announcement:"+id),cup.id);
          await open();
          if (action==="Escape") await page.keyboard.press("Escape");
          else if (action==="backdrop") await page.touchscreen.tap(3,3);
          else await popup.getByRole("button",{name:action,exact:true}).tap();
          await popup.waitFor({state:"hidden"});
          await staysClosed();
        }
        assert.equal(docs.filter(url=>url===base+path).length,1);
        assert.deepEqual(errors,[]);
        console.log("PASS single native navigation, same tab, return/reload, close/later/ESC/backdrop, no click-through");
      } finally { await device.close(); }
    } finally { if (useWebKit) await browser.close(); }
    return;
  }

  if (process.argv.includes("--team-history")) {
    published = true;
    status = "active";
    await play(1,2,1);
    await play(2,0,3);
    await play(4,0,0);
    await publishedPage();
    const views = () => events.filter(e=>e.eventType==="competition_view" && e.competitionId===cup.id).length;
    const partners = main.getByRole("region",{name:"พันธมิตรของชมรม"});
    const ad = partners.getByRole("link",{name:"Peak"});
    async function earlyPartners() {
      await p.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
      assert.equal(await partners.count(),1);
      assert.deepEqual(await partners.locator("img").evaluateAll(list=>list.map(e=>e.alt)),["Peak","Coast"]);
      const gridBox = await partners.boundingBox();
      assert(gridBox.y >= 0 && gridBox.y + gridBox.height <= 844 && gridBox.height <= 115);
      assert((await ad.boundingBox()).height >= 44);
      assert.equal(await ad.getAttribute("href"),"https://example.invalid/partner");
      assert(gridBox.y + gridBox.height <= (await main.locator("h2").first().boundingBox()).y);
    }
    await earlyPartners();
    await sizes("overview");
    await ad.evaluate(a=>a.addEventListener("click",e=>e.preventDefault()));
    await ad.tap();
    await ad.tap();
    await tab("โปรแกรม");
    await earlyPartners();
    assert(await main.locator("[data-ref]").count()>40);
    await button("ตัวกรอง").tap();
    await main.getByLabel("สนาม",{exact:true}).selectOption({label:"Field 1"});
    await main.getByLabel("สถานะ",{exact:true}).selectOption("scheduled");
    await sizes("program",main.locator("nav").first());
    assert.equal(events.filter(e=>e.eventType==="sponsor_click" && e.sponsorId===sponsor).length,1);
    assert.equal(views(),1);

    hasPartners = false;
    await p.reload();
    await main.locator("#fixtures").waitFor();
    assert.equal(await partners.count(),0);
    assert.equal(await main.locator("#fixtures").evaluate(el=>el.previousElementSibling===null),true);
    hasPartners = true;
    await cup.advanceTo(86);
    await play(86,1,1,3,5);
    const opponent = cup.current.slots.find(s=>s.ref===86).match.away_team_id;
    const name = cup.current.teams.find(t=>t.team_id===opponent).name;
    assert.notEqual(name,"KSW L.C.");
    await publishedPage();
    await tab("สายแข่ง");
    await card(86).getByRole("link").last().tap();
    await button("แชร์ทีม").click();
    const shared = await localTeamLink(opponent);
    await p.keyboard.press("Escape");
    await earlyPartners();
    await button("แชร์ทีม").blur();
    await sizes("team");
    console.log("PASS one early partner grid on overview/program/team, no empty placement, tier order, tap and view dedupe");

    await cup.advanceTo(107);
    await play(107,2,2,4,3);
    await play(109,1,0);
    await cup.play({type:"complete",confirm:true});
    status = "completed";
    // Force a fresh document: a same-path navigation from a fragment can stay on the active client.
    await visit("/competitions","th");
    await visit(path,"th");
    const summary = main.locator("#ksw-tournament-summary");
    const podium = main.locator("#champion-summary");
    await podium.waitFor();
    assert.match(await podium.innerText(),/80 แมตช์/);
    assert.equal(await main.locator("#match-archive li").count(),80);
    assert.equal(await main.count(),1);
    assert.match(await summary.innerText(),/สถิติรอบแบ่งกลุ่ม/);
    for(const [label,value] of [["อันดับกลุ่ม","1"],["แข่ง","3"],["ชนะ","3"],["แพ้","0"]]){
      assert.equal(await summary.getByText(label,{exact:true}).locator("..").locator("p").last().innerText(), value);
    }
    const pathText = await summary.locator("ol").innerText();
    assert.match(pathText,/กลุ่ม E[\s\S]*รอบ 16 ทีม[\s\S]*#86[\s\S]*1 : 1[\s\S]*จุดโทษ 3 : 5/);
    assert.doesNotMatch(pathText,/รอบก่อนรอง|รอบรอง|รอบชิง|ชิงอันดับ 3/);
    await sizes("completed",podium);
    const before = views();
    await link("ผลรายทีม").press("Enter");
    await main.getByRole("searchbox").waitFor();
    assert.equal(await main.locator("li a[href*='team=']").count(),36);
    await main.locator('li a[href$="'+opponent+'"]').tap();
    await main.getByRole("heading",{name,exact:true}).waitFor();
    await button("ติดตามทีม").tap();
    await link("บทสรุปของฤดูกาล").click();
    await podium.waitFor();
    assert.equal(await main.locator("#match-archive li").count(),80);
    assert.equal(views(),before);
    await link("ผลรายทีม").tap();
    await button("ติดตามแล้ว").waitFor();
    console.log("PASS Chronicle default, 80-match archive, explicit group record, actual R16 exit, keyboard and followed team");

    const device = await ctx.browser().newContext({serviceWorkers:"block",viewport:{width:390,height:844},hasTouch:true});
    try {
      device.setDefaultTimeout(8000);
      await device.route("**/*",r=>new URL(r.request().url()).origin===base ? r.continue() : r.abort());
      await sampleLogos(device);
      const recorded = [];
      await device.route("**/api/analytics/events",r=>{
        recorded.push(r.request().postDataJSON());
        return r.fulfill({status:204});
      });
      const fresh = await device.newPage();
      await fresh.goto(shared);
      const history = fresh.locator("main");
      await history.getByRole("heading",{name,exact:true}).waitFor();
      assert.equal(await history.count(),1);
      assert.equal(await history.locator("#match-archive,#champion-summary").count(),0);
      assert.equal(await history.getByRole("region",{name:"พันธมิตรของชมรม"}).count(),1);
      assert.equal(await history.getByRole("button",{name:"ติดตามทีม",exact:true}).count(),1);
      assert.equal(await history.getByText("นัดถัดไป",{exact:true}).count(),0);
      const expected = cup.current.slots.filter(s=>[s.match.home_team_id,s.match.away_team_id].includes(opponent));
      assert.deepEqual(await history.locator("[data-ref]").evaluateAll(list=>list.map(el=>Number(el.dataset.ref))),
        expected.sort((a,b)=>a.start.localeCompare(b.start)||a.ref-b.ref).map(s=>s.ref));
      assert.equal(await history.locator('[data-state="finished"]').count(),expected.length);
      assert.match(await history.locator('[data-ref="86"]').innerText(),/จุดโทษ 3 : 5/);
      assert.match(await history.locator('[data-ref="107"]').innerText(),/จุดโทษ 4 : 3/);
      await sizes("history",null,fresh);
      await fresh.goto(base+path+"#view=team&team=invalid");
      await history.getByRole("searchbox").waitFor();
      await history.getByRole("link",{name:"บทสรุปของฤดูกาล"}).click();
      await history.locator("#champion-summary").waitFor();
      assert.equal(recorded.filter(e=>e.eventType==="competition_view").length,1);
    } finally { await device.close(); }
    published = false;
    const denial = await fetch(shared);
    assert.equal(denial.status,404);
    assert(!(await denial.text()).includes(cup.id));
    console.log("PASS same pre-completion link in a clean browser, exact bound results including bronze, invalid team, unpublished denial");
    return;
  }

  for (const url of ["/","/competitions",path,path+"?team=invalid#view=program"]) {
    const response = await fetch(base+url);
    const html = await response.text();
    assert.equal(response.status,url.startsWith(path)?404:200);
    assert(!html.includes(title) && !html.includes(cup.id) && !html.includes("competition-title"));
  }
  assert.equal(reads,0);
  console.log("PASS unpublished metadata, direct links, archive, empty home and no privileged projection");
  published = true;
  await visit("/", "th");
  const spotlight = main.locator('[aria-labelledby="competition-title"]');
  const dialog = p.getByRole("dialog",{name:title});
  const key = "ksw:announcement:" + cup.id;
  await dialog.waitFor();
  assert.deepEqual(await dialog.locator("dd").allTextContents(),["36","8","80"]);
  await sizes("announcement");
  const focused = locator => locator.evaluate(el=>el===document.activeElement);
  assert(await focused(dialog.getByRole("button",{name:"ปิด",exact:true})));
  await p.keyboard.press("Shift+Tab");
  assert(await focused(dialog.getByText("ไว้ภายหลัง")));
  await p.keyboard.press("Tab");
  await p.keyboard.press("Escape");
  await dialog.waitFor({state:"hidden"});
  await p.waitForFunction(()=>document.activeElement.id==="signature-title");
  const noPopup = async () => {
    await p.waitForLoadState("networkidle");
    assert.equal(await p.locator("dialog[open]").count(),0);
  };
  await p.reload();
  await noPopup();
  assert.match(await spotlight.innerText(),/KSW L\.C\.[\s\S]*VS[\s\S]*ธารานคร/);
  assert.match(await spotlight.innerText(),/กลุ่ม E/);
  assert.match(await spotlight.innerText(),/Field 1/);
  assert.equal(await spotlight.locator("img").count(),2);
  assert.equal(await spotlight.getByRole("link").getAttribute("href"),path);
  await sizes("spotlight",spotlight);
  const marks = await spotlight.locator("img").evaluateAll(images=>images.map(i=>i.complete && i.naturalWidth>0));
  assert.deepEqual(marks,[true,true]);
  const nextVisit = async () => {
    await p.evaluate(k=>localStorage.setItem(k,"1999-01-01"),key);
    await visit("/", "th");
    await dialog.waitFor();
  };
  await nextVisit();
  await p.touchscreen.tap(5,6);
  await dialog.waitFor({state:"hidden"});
  await nextVisit();
  await dialog.getByText("ไว้ภายหลัง").tap();
  await dialog.waitFor({state:"hidden"});
  await p.addInitScript(() => {
    if (location.search==="?deny=1") Object.defineProperty(Storage.prototype,"getItem",{value(){throw new Error("blocked");}});
  });
  await p.evaluate(k=>localStorage.removeItem(k),key);
  await visit("/?deny=1","th","/");
  await noPopup();
  assert(await spotlight.isVisible());
  await visit("/", "th");
  await dialog.waitFor();
  await dialog.getByRole("link").tap();

  await p.waitForURL(base+path);
  await main.locator("dl").waitFor();
  assert.deepEqual(await main.locator("dd").allTextContents(),["36","80","64","0"]);
  assert.equal(await main.locator("[data-ref]").count(),4);
  assert.equal(await main.locator('[data-state="finished"]').count(),0);
  assert.equal(await main.getByText("0 : 0").count(),0);
  const shortcut = main.locator('a[href*="view=team&team="]').filter({hasText:/^KSW$/});
  assert(guestJunctionReads>0);
  assert.equal(await shortcut.count(),1);
  assert.equal(await card(1).getAttribute("data-club"),"true");
  await sizes("overview");
  console.log("PASS guest junction empty, ID-only KSW, modal controls, keyboard, daily suppression, CTA and storage denial");
  const views = () => events.filter(e=>e.eventType==="competition_view" && e.competitionId===cup.id).length;
  await tab("โปรแกรม");
  await button("ล้างตัวกรอง").click();
  const refs = await main.locator("[data-ref]").evaluateAll(list=>list.map(el=>Number(el.dataset.ref)));
  assert.deepEqual(refs,[...cup.current.slots].sort((a,b)=>a.start.localeCompare(b.start)||a.ref-b.ref).map(s=>s.ref));
  assert.equal(new Set(refs).size,80);
  await button("ตัวกรอง").tap();
  const stage = main.getByLabel("รอบ / กลุ่ม",{exact:true});
  const groupLabels = [..."ABCDEFGH"].map(g=>"กลุ่ม "+g);
  assert.deepEqual(await stage.locator("option").allTextContents(),["ทุกรอบ / กลุ่ม",...groupLabels,
    "รอบ 16 ทีม","รอบก่อนรองชนะเลิศ","รอบรองชนะเลิศ","ชิงอันดับ 3","รอบชิงชนะเลิศ"]);
  for (const label of ["วันที่แข่ง","สนาม"]) {
    const values = await main.getByLabel(label,{exact:true}).locator("option").evaluateAll(opts=>opts.slice(1).map(o=>o.value));
    assert.deepEqual(values,[...values].sort(new Intl.Collator("th",{numeric:true}).compare));
  }
  await stage.selectOption({label:"กลุ่ม A"});
  assert.equal(await main.locator("[data-ref]").count(),10);
  await sizes("filters",main.locator("nav").first());
  await button("ล้างตัวกรอง").click();
  assert.equal(await main.locator('[data-state="pending"]').count(),16);
  assert.match(await card(86).innerText(),/อันดับ 1 กลุ่ม E/);
  assert.match(await card(107).innerText(),/ผู้แพ้คู่ 104/);
  assert.match(await card(109).innerText(),/ผู้ชนะคู่ 105/);
  assert.doesNotMatch(await main.locator("#fixtures").innerText(),/@[A-Z]|\b[WL]\d+/);
  await tab("ตาราง");
  assert.equal(await main.locator("table").count(),1);
  assert.match(await main.innerText(),/ยังไม่เริ่ม/);
  await tab("ภาพรวม");
  assert.equal(views(),1);
  assert.equal(await main.getByAltText("Inactive brand").count(),0);
  const ad = main.getByRole("link",{name:"Peak"});
  await ad.evaluate(a=>a.addEventListener("click",e=>e.preventDefault()));
  await ad.click();
  await ad.click();
  assert.equal(events.filter(e=>e.eventType==="sponsor_click" && e.sponsorId===sponsor).length,1);
  assert.equal(views(),1);
  console.log("PASS 80 distinct ordered slots, sources, before-start counts, sponsor analytics and tab dedupe");

  await visit("/","th");
  await noPopup();
  await spotlight.getByRole("link").tap();
  await p.waitForURL(base+path);
  hasClub = false;
  await publishedPage();
  assert.equal(await shortcut.count(),0);
  await nextVisit();
  assert.doesNotMatch(await spotlight.textContent(),/VS/);
  await dialog.getByRole("link").tap();
  await p.waitForURL(base+path);
  await p.goBack();
  await spotlight.waitFor();
  await noPopup();
  hasClub = true;
  status = "active";
  await play(1,2,1);
  await play(2,0,3);
  await play(4,0,0);
  await publishedPage();
  assert.match(await card(4).innerText(), /0 : 0/);
  await main.locator('a[href*="status=finished"]').press("Enter");
  await main.locator("#fixtures").waitFor();
  assert.equal(await main.locator("[data-ref]").count(),3);
  assert.equal(await main.getByLabel("วันที่แข่ง",{exact:true}).inputValue(),"");
  await link("ค้นหาทีม").tap();
  const search = main.getByRole("searchbox");
  const directory = main.getByLabel("กลุ่ม",{exact:true});
  await directory.waitFor();
  assert.deepEqual(await directory.locator("option").allTextContents(),["ทุกกลุ่ม",...groupLabels]);
  await search.fill("THU");
  await directory.selectOption({label:"กลุ่ม E"});
  await main.locator("li").filter({hasText:"ธารานคร ยูไนเต็ด"}).getByRole("link").tap();
  await button("ติดตามทีม").click();
  const teamTitle = main.getByRole("heading",{name:"ธารานคร ยูไนเต็ด",exact:true});
  await teamTitle.waitFor();
  assert.match(await main.innerText(),/อันดับชั่วคราว/);
  await sizes("team",main.locator("nav").first());
  await button("แชร์ทีม").click();
  const shared = await localTeamLink(cup.current.teams.find(t=>t.name==="ธารานคร ยูไนเต็ด").team_id);
  // Exercise blocked clipboard fallback without reading or modifying the system clipboard.
  await p.evaluate(()=>Object.defineProperty(navigator,"clipboard",{value:undefined, configurable:true}));
  await button("คัดลอกลิงก์").click();
  await main.getByText("เลือกลิงก์แล้ว กรุณาคัดลอกจากช่องด้านบน").waitFor();
  assert(await p.locator("dialog[open] input").evaluate(el=>el.selectionStart===0 && el.selectionEnd===el.value.length));
  await p.keyboard.press("Escape");
  const device = await ctx.browser().newContext({serviceWorkers:"block"});
  await device.route("**/*",r=>new URL(r.request().url()).origin===base ? r.continue() : r.abort());
  await device.route("**/api/analytics/events",r=>r.fulfill({status:204}));
  const fresh = await device.newPage();
  try {
    await fresh.goto(shared);
    await fresh.getByRole("heading",{name:"ธารานคร ยูไนเต็ด",exact:true}).waitFor();
    assert.equal(await fresh.getByRole("button",{name:"ติดตามทีม",exact:true}).count(),1);
  } finally { await device.close(); }
  await publishedPage();
  await tab("ตาราง");
  assert.equal(await main.locator('nav a[aria-current="true"]').innerText(),"E");
  await sizes("standings",main.locator("nav").first());
  assert.deepEqual(await main.getByRole("navigation",{name:"กลุ่ม",exact:true}).locator("a").allTextContents(),[..."ABCDEFGH"]);
  await main.locator('a[href*="view=team&team="]').filter({hasText:"KSW"}).first().click();
  await main.getByRole("heading",{name:"KSW L.C.",exact:true}).waitFor();
  await p.goto(base+path+"#view=team&team=invalid");
  await search.waitFor();
  await p.goto(shared);
  await button("ติดตามแล้ว").click();
  await publishedPage();
  await tab("ทีม");
  await search.waitFor();
  assert.equal(await main.locator("li a[href*='team=']").count(),36);
  await tab("โปรแกรม");
  await button("ตัวกรอง").tap();
  await main.getByLabel("สนาม",{exact:true}).selectOption({label:"Field 1"});
  await main.getByLabel("สถานะ",{exact:true}).selectOption("scheduled");
  await sizes("program",main.locator("nav").first());
  await search.fill("nonexistent");
  assert(await main.getByText("ไม่พบรายการที่ตรงกัน").isVisible());
  await button("ล้างตัวกรอง").click();
  await search.fill("THU");
  assert.equal(await main.locator("[data-ref]").count(),3);
  await choose("en");
  await main.getByRole("heading",{name:title}).waitFor();
  await tab("Bracket");
  await main.getByText("Full bracket",{exact:true}).click();
  assert.match(await card(86).innerText(),/Rank 1 in group E/);
  await sizes("english");
  await choose("th");
  console.log("PASS group results, follow, direct link, fresh device, reset, non-club search, filters and English");

  await cup.advanceTo(86);
  await play(86,1,1,3,5);
  await publishedPage();
  await tab("ตาราง");
  assert.match(await main.innerText(),/ยืนยันผู้เข้ารอบแล้ว/);
  await tab("สายแข่ง");
  await card(86).waitFor();
  assert.match(await card(86).innerText(),/\(3\)[\s\S]*\(5\)/);
  assert.equal(await main.locator("[role=region] section:visible").count(),1);
  await sizes("bracket",main.locator("nav").first());
  await link("สายเต็ม").click();
  await main.locator('[role=region][data-all=true]').waitFor();
  assert.equal(await main.locator("[role=region] section:visible").count(),4);
  assert.equal(await main.locator("[role=region] [data-ref]").count(),15);
  assert.equal(await main.locator('[role=region] [data-ref="107"]').count(),0);
  assert.match(await main.innerText(),/ผู้แพ้คู่ 104/);
  await cup.advanceTo(107);
  await play(107,2,2,4,3);
  await play(109,1,0);
  await publishedPage();
  await tab("โปรแกรม");
  await button("ล้างตัวกรอง").click();
  assert.match(await card(107).innerText(),/4 : 3/);
  await card(107).getByRole("link").first().click();
  await main.locator('nav a[aria-current="page"][href*="view=team"]').waitFor();
  await main.locator("li [data-ref='107']").waitFor();
  assert.equal(await main.locator("[data-ref='109']").count(),0);
  await visit("/", "th");
  assert.match(await spotlight.innerText(),/ผลล่าสุด/);
  assert.doesNotMatch(await spotlight.innerText(),/VS/);
  await cup.play({type:"complete",confirm:true});
  await p.evaluate(k=>localStorage.removeItem(k),key);
  await visit("/","th");
  await noPopup();
  status = "completed";
  await visit(path,"th");
  assert.equal(await main.locator("#match-archive li").count(),80);
  assert.match(await main.locator("#champion-summary").innerText(), /80 แมตช์/);
  await sizes("completed",main.locator("#champion-summary"));
  await visit("/", "th");
  assert.equal(await spotlight.count(),0);
  await visit("/competitions","th");
  assert(await main.locator("a[href='"+path+"']").count()>0);
  for (const type of ["league","cup","tournament","friendly","council","standard"]) {
    await visit("/competitions/fixture-"+type,"th");
    assert.equal(await main.getByRole("link",{name:"ค้นหาทีม"}).count(),0);
  }
  console.log("PASS qualification, penalties, bronze branch, final, completed archive, legacy routes");
}
