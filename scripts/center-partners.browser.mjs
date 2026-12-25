// Synthetic, local only. Expected order is independent of the deliberately reversed API response.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const marks = [
  ["APEX", "#153b61"], ["North", "#237566"], ["RP", "#91394d"], ["FWD", "#204a8a"],
  ["Vale", "#9d4929"], ["Sola", "#684282"], ["M", "#226869"], ["Axis", "#183958"],
  ["Rise", "#963e43"], ["Pace", "#286144"], ["N°9", "#6b4189"], ["Base", "#254c77"],
  ["Aero", "#8a4236"], ["Kite", "#087168"], ["H", "#163e66"], ["Arc", "#77344f"],
];
function artwork(index) {
  const [name, color] = marks[index];
  const shape = index % 4;
  const [width, height] = shape === 2 ? [54,78] : shape === 3 ? [64,64] : [164,56];
  const icon = [
    '<path d="M2 47 24 6h11L13 47zm17 0 17-32 17 32H41l-5-10-6 10z"/>',
    '<path d="M28 2 52 26 28 50 4 26z"/><path fill="#fff" d="M15 34V18h6l13 10V18h6v16h-6L21 24v10z"/>',
    '<path d="M3 4h48v44L27 74 3 48z"/><path fill="#f4c562" d="M10 11h34v5H10zm8 37h18l-9 11z"/>',
    '<circle cx="32" cy="32" r="30"/><circle cx="32" cy="32" r="25" stroke="#fff" stroke-width="2" fill="none"/>',
  ][shape];
  const wide = shape < 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <g fill="${color}">${icon}</g>
    <text x="${wide ? 59 : width/2}" y="${wide ? 40 : 38}" text-anchor="${wide?"start":"middle"}"
      fill="${wide?color:"white"}" font-size="${wide?36:18}" font-weight="bold" font-family="sans-serif">${name}</text></svg>`;
}

let expected = [];
function selectCount(count) {
  const tiers = count === 16
    ? ["main","main","official","matchday","partner","official","official"]
    : count === 4 ? ["main","official","partner"] : ["main","official"];
  expected = marks.slice(0,count).map(([brand],i)=>({
    id:randomUUID(), is_active:true, name:i===1 ? "North · International Foundation for Community Sport and Education" : brand,
    logo_url:"/marks/"+i+".svg", tier:tiers[i] ?? "supporter",
    sort_order:i, website_url:i%3===0 ? "https://example.invalid/club/"+i : i%3===1 ? null : "mailto:fixture@example.invalid",
  }));
}

export function rows() {
  const valid = {id:randomUUID(),name:"Excluded",tier:"main",is_active:true,logo_url:"/marks/0.svg"};
  return [...expected].reverse().concat([
    {...valid,is_active:false}, {...valid,logo_url:" "}, {...valid,id:""}, {...valid,name:null},
  ]);
}

const labels = { th:"พันธมิตรของชมรม", en:"Club partners", "zh-Hans":"俱乐部合作伙伴" };
const widths = [320,375,390,440,1280,1440];

async function measure(p,language,before) {
  const wall=p.locator("main").getByRole("region",{name:labels[language],exact:true});
  assert.equal(await wall.count(),expected.length?1:0);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(!expected.length) {
    assert.equal(await p.locator("main [data-tier]").count(),0);
    assert.equal(await p.locator("main").getByText(labels[language],{exact:true}).count(),0);
    return;
  }
  const info=await wall.evaluate(async section=>{
    const grid=section.querySelector("ul"), title=section.firstElementChild;
    const logos=[...grid.querySelectorAll("img")];
    await Promise.all(logos.map(el=>el.decode()));
    const box=el=>el.getBoundingClientRect();
    const inside=(a,b)=>a.left>=b.left-1 && a.top>=b.top-1 && a.right<=b.right+1 && a.bottom<=b.bottom+1;
    const container=box(section);
    const items=logos.map(el=>{
      const link=el.closest("a"), li=el.closest("li"), r=box(el);
      return {
        name:el.alt, src:el.getAttribute("src"), tier:li.dataset.tier,
        width:r.width, height:r.height, row:Math.round(box(li).top+box(li).height/2),
        fits:el.naturalWidth>0 && r.width>0 && r.height>0 && getComputedStyle(el).objectFit==="contain" &&
          inside(r,box(li)) && inside(box(li),box(grid)) && inside(box(li),container),
        link:link?.getAttribute("href") ?? null,
        safe:!link || (link.target==="_blank" && link.relList.contains("noreferrer") && link.relList.contains("noopener")
          && box(link).width>=44 && box(link).height>=44 && inside(r,box(link))),
      };
    });
    return {
      items, cells:grid.children.length, label:title.textContent,
      above:box(title).bottom<=box(grid).top+1, positioned:section===section.parentElement.firstElementChild &&
        !["sticky","fixed"].includes(getComputedStyle(section).position) && container.bottom<=box(section.nextElementSibling).top+1,
      visible:[section,grid,...grid.querySelectorAll("li,a")].every(el=>getComputedStyle(el).overflowX==="visible" &&
        el.scrollWidth<=el.clientWidth+1),
      extra:grid.scrollWidth-grid.clientWidth, height:Math.ceil(container.height),
    };
  });
  assert.equal(info.cells,expected.length);
  assert.equal(info.label,labels[language]);
  assert(info.positioned);
  assert.deepEqual(info.items.map(x=>[x.name,x.src,x.link,x.tier]),expected.map(s=>[
    s.name,s.logo_url,s.website_url?.startsWith("https:")?s.website_url:null,
    ["partner","matchday"].includes(s.tier)?"official":s.tier,
  ]));
  assert(info.items.every(x=>x.safe));
  if (!before) {
    assert(info.above && info.visible && !info.extra && info.items.every(x=>x.fits),JSON.stringify(info));
    const main=info.items[0];
    for(const mark of info.items.filter(x=>x.tier!=="main")) {
      assert(main.width>mark.width && main.height>mark.height);
    }
    if(expected.length<=4) assert(info.height<=180,"compact normal count");
    if(expected.length===16) {
      const perRow=info.items.map(x=>info.items.filter(other=>Math.abs(other.row-x.row)<2).length);
      assert(p.viewportSize().width<760 ? Math.max(...perRow)===3 : Math.max(...perRow)>4);
    }
  }
  return [info.height,info.extra,info.items.filter(x=>x.fits).length];
}

export async function verify({p,base,path,visit,choose,events,capture}) {
  const before=process.argv.includes("--before");
  await p.route(base+"/marks/*.svg",route=>{
    const index=Number(new URL(route.request().url()).pathname.split("/").at(-1).split(".")[0]);
    return route.fulfill({contentType:"image/svg+xml",body:artwork(index)});
  });
  const tab = async view=>{
    const button=p.locator('main nav a[href="#view='+view+'"]');
    await button.click();
    await p.locator('main nav a[href="#view='+view+'"][aria-current=page]').waitFor();
  };
  for (const count of before ? [1,4,16] : [0,1,3,4,16]) {
    selectCount(count);
    await p.context().clearCookies();
    await visit(path,"th");
    await p.locator('main nav a[aria-current="page"]').waitFor();
    for (const locale of before ? ["th"] : Object.keys(labels)) {
      if (locale!=="th") await choose(locale);
      const metrics=[];
      for (const width of before ? [390,1440] : widths) {
        await p.setViewportSize({width,height:width<760?844:960});
        await p.mouse.move(0,0);
        await p.evaluate(async()=>{
          window.scrollTo({top:0,behavior:"instant"});
          await document.fonts.ready;
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        });
        metrics.push(await measure(p,locale,before));
        if (locale==="th" && [390,1440].includes(width) && [1,4,16].includes(count)) {
          await capture((before?"before":"after")+"-"+count+"-"+width);
        }
      }
      console.log(locale,count,"[height,overflow,contained]",JSON.stringify(metrics));
    }
  }
  if (before) return;

  await choose("th");
  const start=events.filter(e=>e.eventType==="competition_view").length;
  assert(start>0);
  for(const width of [375,1280]) {
    await p.setViewportSize({width,height:844});
    for(const view of ["overview","program","standings","bracket","team"]) {
      await tab(view);
      await measure(p,"th",false);
      if(view==="bracket" && width===375) {
        await p.locator('a[href="#view=bracket&round=all"]').tap();
        const tree=p.locator('[data-all="true"]');
        await tree.focus();
        await p.keyboard.press("ArrowRight");
        await p.waitForFunction(()=>document.querySelector('[data-all="true"]')?.scrollLeft>0);
        assert.equal(await p.evaluate(()=>window.scrollX),0);
      }
    }
  }
  const ad=p.getByRole("link",{name:expected[0].name,exact:true});
  await ad.evaluate(a=>a.addEventListener("click",e=>e.preventDefault()));
  await ad.tap();
  await ad.click();
  await tab("overview");
  await ad.click();
  assert.equal(events.filter(e=>e.eventType==="sponsor_click" && e.sponsorId===expected[0].id).length,1);
  assert.equal(events.filter(e=>e.eventType==="competition_view").length,start);
  console.log("PASS all five tabs on mobile and desktop, independent bracket scroll and sponsor/view deduplication");
}
