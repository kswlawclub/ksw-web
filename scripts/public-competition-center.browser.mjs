import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import * as organizer from "./standard-cup.browser.mjs";

let cup, published = false, status = "upcoming", reads = 0;
const sponsor = randomUUID();
const title = "ฟุตบอลถ้วยมิตรภาพ · รุ่นทั่วไป";
const slug = "friendship-fixture";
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
  if (table === "sponsors") return send([
    {id:sponsor, name:"Peak", logo_url:"/sample/01.svg", website_url:"https://example.invalid/partner", tier:"main", is_active:true},
    {id:"test", name:"Coast", logo_url:"/sample/02.svg", tier:"official", is_active:true},
    {id:"absent", name:"Inactive brand", logo_url:"/sample/03.svg", tier:"supporter", is_active:false},
  ]);
  const scope = where.get("competition_id") ?? where.get("league_id");
  if (scope && !scope.includes(cup.id)) return send([]);
  if (table === "teams" || table === "competition_teams") {
    const teams = cup.tables.teams.map(t => {
      const i = cup.current.teams.findIndex(v => v.team_id === t.id);
      const ksw = t.name === "KSW L.C.";
      return { ...t, is_ksw:ksw, is_active:true,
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
  const widths = [320,375,390,1280,1440];
  const main = p.locator("main");
  const events = [];
  await p.route("**/api/analytics/events", route => {
    events.push(route.request().postDataJSON());
    return route.fulfill({status:204});
  });
  await ctx.route(base + "/sample/*.svg", route => {
    const id = route.request().url().split("/").at(-1).split(".")[0];
    const color = ["#225685","#0f634e","#8e2932","#182d40","#5e446f"][Number(id) % 5];
    const body = id.startsWith("0")
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="48"><path fill="${color}" d="M2 39L18 5l16 34-16-12z"/><text x="39" y="33" fill="${color}" font-size="24" font-family="sans-serif" font-weight="bold">${id==="01"?"PEAK":"Coast"}</text></svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><path d="M5 6L24 2l19 4v19q0 13-19 21Q5 38 5 25z" fill="${color}"/><path fill="#f6cb71" d="M6 9h36v5H6z"/><text x="24" y="33" text-anchor="middle" fill="white" font-size="19" font-family="sans-serif" font-weight="bold">${id}</text></svg>`;
    return route.fulfill({contentType:"image/svg+xml",body});
  });
  const link = name => main.getByRole("link",{ name, exact:true }).first();
  const button = name => main.getByRole("button",{ name, exact:true }).first();
  const tab = async name => {
    await link(name).click();
    await main.locator('nav [aria-current="page"]').filter({hasText:name}).waitFor();
  };
  const sizes = async (name, anchor) => {
    for (const width of widths) {
      await p.setViewportSize({width,height:width<760?844:name==="bracket" && width===1440?1920:960});
      await p.mouse.move(1,1);
      await p.evaluate(async () => {
        await document.fonts.ready;
        window.scrollTo({top:0,behavior:"instant"});
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      });
      const overflow = await main.evaluate(node => [...node.querySelectorAll("button, a, select, input, h1, h2, article")]
        .filter(e => {
          const rect = e.getBoundingClientRect();
          return rect.width && (rect.left < -1 || rect.right > innerWidth+1) && !e.closest('[role="region"],table,.overflow-x-auto');
        }).map(e=>e.tagName+":"+e.textContent.slice(0,25)));
      assert.deepEqual(overflow,[],name+" "+width+" "+overflow);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if (width===390 || width===1440) {
        if (anchor) await anchor.evaluate(el=>window.scrollTo({top:el.getBoundingClientRect().top+scrollY-80,behavior:"instant"}));
        await p.evaluate(async()=>Promise.all([...document.querySelectorAll("main img")].filter(i=>i.getBoundingClientRect().top<innerHeight).map(i=>i.decode().catch(()=>{}))));
        if (name !== "english") await capture(name+"-"+width);
      }
    }
    await p.setViewportSize({width:390,height:844});
  };
  const play = (ref, home, away, ph, pa) => cup.play({ type:"score", score:{ref,home,away,ph,pa} });
  const card = ref => main.locator('[data-ref="'+ref+'"]');
  const publishedPage = async () => {
    await visit(path, "th");
    await main.getByRole("heading",{name:title}).waitFor();
    assert.deepEqual(await main.locator("dd").allTextContents(),["36","80",String(cup.current.slots.filter(s=>s.match).length),
      String(cup.current.slots.filter(s=>s.match?.status==="finished").length)]);
  };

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
  assert.match(await spotlight.innerText(),/KSW L.C.*VS/);
  await sizes("home");
  await spotlight.getByRole("link").tap();
  await p.waitForURL(base+path);
  await main.locator("dl").waitFor();
  assert.deepEqual(await main.locator("dd").allTextContents(),["36","80","64","0"]);
  assert.equal(await main.locator("[data-ref]").count(),4);
  assert.equal(await main.locator('[data-state="finished"]').count(),0);
  assert.equal(await main.getByText("0 : 0").count(),0);
  const views = () => events.filter(e=>e.eventType==="competition_view" && e.competitionId===cup.id).length;
  await tab("โปรแกรม");
  await button("ล้างตัวกรอง").click();
  const refs = await main.locator("[data-ref]").evaluateAll(list=>list.map(el=>Number(el.dataset.ref)));
  assert.deepEqual(refs,[...cup.current.slots].sort((a,b)=>a.start.localeCompare(b.start)||a.ref-b.ref).map(s=>s.ref));
  assert.equal(new Set(refs).size,80);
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

  status = "active";
  await play(1,2,1);
  await play(2,0,3);
  await play(4,0,0);
  await publishedPage();
  await sizes("overview");
  assert.match(await card(4).innerText(), /0 : 0/);
  await main.locator('a[href*="status=finished"]').press("Enter");
  await main.locator("#fixtures").waitFor();
  assert.equal(await main.locator("[data-ref]").count(),3);
  assert.equal(await main.getByLabel("วันที่แข่ง",{exact:true}).inputValue(),"");
  await link("ค้นหาทีม").tap();
  const search = main.getByRole("searchbox");
  await search.fill("THU");
  await main.getByRole("combobox").selectOption({label:"กลุ่ม E"});
  await main.locator("li").filter({hasText:"ธารานคร ยูไนเต็ด"}).getByRole("link").tap();
  await button("ติดตามทีม").click();
  const teamTitle = main.getByRole("heading",{name:"ธารานคร ยูไนเต็ด",exact:true});
  await teamTitle.waitFor();
  assert.match(await main.innerText(),/อันดับชั่วคราว/);
  await sizes("team",main.locator("nav").first());
  await button("แชร์ทีม").click();
  const shared = await p.locator("dialog[open] input").inputValue();
  assert.equal(shared,base+path+"#view=team&team="+cup.current.teams.find(t=>t.name==="ธารานคร ยูไนเต็ด").team_id);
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
