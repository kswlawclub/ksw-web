import assert from "node:assert/strict";
import { join } from "node:path";
import sharp from "sharp";
import { fixtureId } from "./football-rating-test-support.mjs";

const ages = [null,24,34,35,39,40,44,45,49,50,56,55,32,null,29];
const names = ["Keeper","Sky","River","Moon","West","Forest","East","Cloud","Storm","Star","South","North","Ocean","Bay","Hill"];

async function checkMarkers(page, filled, cup) {
  const state = await page.locator(".lineup-premium-pitch").evaluate((field, [filled,cup]) => {
    const pitch = field.getBoundingClientRect();
    const markers = [...field.querySelectorAll(".lineup-marker")];
    const visible = el => el && el.clientWidth > 0 && el.scrollWidth <= el.clientWidth + 1;
    return {
      count: markers.length, overflow: document.documentElement.scrollWidth-innerWidth,
      tails: field.querySelectorAll(".lineup-marker-tail, .rotate-45").length,
      fit: markers.every((button,i) => {
        const circle = button.querySelector(".lineup-marker-circle");
        const rect = circle.getBoundingClientRect(), hit = button.getBoundingClientRect();
        const style = getComputedStyle(circle);
        const label = button.nextElementSibling;
        const badge = button.querySelector(":scope > span[aria-hidden]");
        const hasTag = button.querySelector("small[data-band]") || /\bB[1-6]\b/.test(button.title + label?.textContent);
        const bounds = button.parentElement.getBoundingClientRect();
        return rect.height === rect.width && (style.borderRadius === "50%" || (style.borderRadius.endsWith("px") && parseFloat(style.borderRadius) >= rect.width/2)) &&
          bounds.left >= pitch.left && bounds.right <= pitch.right && bounds.top >= pitch.top && bounds.bottom <= pitch.bottom &&
          hit.width >= 44 && hit.height >= 44 && (!filled || (visible(badge) &&
            visible(label) && visible(label.querySelector("strong + span")) &&
            !hasTag && circle.hasAttribute("data-band") === (cup && i !== 0)));
      }),
    };
  }, [filled,cup]);
  assert.deepEqual(state,{count:11,overflow:0,tails:0,fit:true});
}

export async function verifyCupRules({ browser, isolate, visit, members, output, gesture }) {
  const before=process.argv.includes("--before");
  const original=members.slice();
  members.splice(0, members.length,...ages.map((age,i)=>({
    ...original[0],nickname:names[i],birth_year_be:age===null ? null : 2570-age,
    id:fixtureId(i+1),shirt_number:i+11,photo_url:i===3 ? "/team-logos/ksw-lc.png" : null,
  })));
  try {
    for (const [width,height] of [[390,844],[1440,900],[320,740],[375,812]]) for (const locale of ["th","en"]) {
      if(before && !(width===390 && locale==="th" || width===1440 && locale==="en"))continue;
      const mobile=width<1024;
      const ctx=await browser.newContext({viewport:{width,height},hasTouch:mobile,reducedMotion:"reduce"});
      try {
        await isolate(ctx,locale);
        const p=await ctx.newPage(),errors=[];
        p.on("pageerror",e=>errors.push(e.message));
        p.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
        await visit(p);
        await p.evaluate(()=>document.fonts.ready);
        const press=el=>mobile ? el.tap() : el.click();
        const selectMode=mode=>press(p.locator('[data-profile="'+mode+'"]'));
        const year=p.locator("#studio-age-year"), shape=p.locator("#studio-formation");
        const markers=p.locator(".lineup-marker");
        const summary=p.locator("#cup-quotas"), rows=p.locator(".lineup-picker-scroll > div");
        const band=i=>markers.nth(i).locator(".lineup-marker-circle").getAttribute("data-band");
        const cells=summary.locator("li[data-band]");
        const totals=async (expected,unknown=0)=>{
          assert.deepEqual((await cells.locator("strong").allTextContents()).map(Number),expected);
          const message=summary.locator('[aria-live] p');
          assert.equal(await message.count(),Number(unknown>0));
          if(unknown)assert.match(await message.innerText(),new RegExp("(Unknown age|ไม่ทราบอายุ) "+unknown+"$"));
          assert.equal(await summary.locator('[data-met],[role=alert]').count(),0);
          assert.doesNotMatch(await summary.innerText(),/meets|invalid|eligible|short|over \d|ผ่านเฉพาะ|เกินโควตา|ยังขาด/i);
        };
        const snap=async (stage,fullPage=false)=>{
          if(!output || !(width===390 && locale==="th" || width===1440 && locale==="en" || width===320 && locale==="en"))return;
          await p.mouse.move(0,0);
          if(fullPage)await p.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
          await p.waitForTimeout(480);
          const bottom = await p.locator("main").evaluate(el => Math.floor(el.getBoundingClientRect().bottom));
          const image = fullPage ? await p.screenshot({fullPage,clip:{x:0,y:0,width,height:bottom},animations:"disabled"}) :
            await p.screenshot({animations:"disabled"});
          await sharp(image).webp({quality:92})
            .toFile(join(output,locale+"-"+width+"-"+stage+".webp"));
        };
        if(before) {
          await selectMode("cup28");
          await press(markers.nth(2));
          await rows.first().waitFor();
          assert(await rows.locator("select").count()>0);
          await snap("before");
          console.log("V1.3 synthetic picker",width,locale);
          continue;
        }
        const open=async slot=>{
          await press(markers.nth(slot));
          if (mobile) await press(p.getByRole("button",{name:locale==="th"?"เปลี่ยนผู้เล่น":"Change player",exact:true}));
          await rows.first().waitFor();
        };
        const find=async name=>{
          await p.getByRole("searchbox").fill(name);
          const hit=rows.filter({hasText:name});
          assert.equal(await hit.count(),1);
          return hit;
        };
        const board=()=>p.evaluate(()=>{
          const field=document.querySelector(".lineup-premium-pitch");
          return {
            slots:[...field.querySelectorAll(".lineup-marker")].map(el=>[el.ariaLabel,el.parentElement.style.cssText,el.nextElementSibling?.querySelector("strong")?.textContent]),
            dimensions:[field.clientWidth,field.clientHeight],
            switches:[...document.querySelectorAll('main [role="switch"]')].map(el=>el.ariaChecked),
            formation:document.querySelector("#studio-formation").value,
            opponent:document.querySelector("#opponent-current").textContent,
          };
        });
        const allShapes=async filled=>{
          if (locale!=="en" || ![320,1440].includes(width))return;
          const shapes=await shape.locator("option").allTextContents();
          assert.equal(shapes.length,33);
          for(const mode of ["general","league","cup28"]) {
            await selectMode(mode);
            for(const name of shapes){
              await shape.selectOption(name);
              await checkMarkers(p,filled,mode!=="general");
              if(mode==="cup28")await totals(filled?[1,1,2,2,2,2]:[0,0,0,0,0,0]);
            }
          }
          console.log("PASS round markers and labels",width,filled?"filled":"empty","33 formations x three profiles");
        };
        const defaultYear=await year.inputValue();
        const league=p.locator("#league-counts");
        const leagueRows=league.locator("li[data-band]");
        const leagueCounts=async counts=>{
          assert.deepEqual((await leagueRows.locator("strong").allTextContents()).map(Number),counts);
          assert.equal(await league.locator("details,small,select,button").count(),0);
          assert.equal(await summary.count(),0);
        };
        await selectMode("league");
        assert.equal(await year.inputValue(),defaultYear);
        assert(await year.isEnabled());
        await leagueCounts([0,0,0,0,0]);
        assert(await p.locator("main [data-profile]").evaluateAll(items=>items.length===3 &&
          items.every(el=>el.clientWidth>=44 && el.scrollWidth<=el.clientWidth+1 &&
            el.getBoundingClientRect().right<=innerWidth && el.getBoundingClientRect().y===items[0].getBoundingClientRect().y)));
        await selectMode("general");
        assert.equal(await summary.count(),0);
        await year.selectOption(String(Number(defaultYear)-1));
        await shape.selectOption("3-6-1");
        await checkMarkers(p,false,false);
        const empty=await board();
        await selectMode("cup28");
        assert.deepEqual(await board(),empty);
        assert(await year.isDisabled());
        assert.equal(await year.inputValue(),"2570");
        await checkMarkers(p,false,true);
        await totals([0,0,0,0,0,0]);
        const disclosure=summary.locator("summary");
        const rules=summary.locator("ul");
        assert(!await rules.isVisible());
        await press(disclosure);
        assert(await rules.isVisible());
        assert.equal(await p.locator("dialog[open],#cup-quotas table").count(),0);
        assert.match(await rules.innerText(),/lasts for the match|จนจบนัด/);
        assert.match(await rules.innerText(),/cannot return|ห้ามกลับลง/);
        assert.match(await rules.innerText(),/can rotate|เปลี่ยนหมุนเวียน/);
        assert.match(await rules.innerText(),/only as goalkeeper|เฉพาะตำแหน่งผู้รักษาประตู/);
        await snap("rules",true);
        await disclosure.press("Enter");
        assert(!await rules.isVisible());
        await allShapes(false);
        await shape.selectOption("4-3-3");
        const colors=await cells.evaluateAll(items=>items.map(el=>getComputedStyle(el).borderInlineStartColor));
        assert.deepEqual(colors,["rgb(255, 255, 255)","rgb(104, 180, 255)","rgb(255, 223, 53)",
          "rgb(255, 119, 119)","rgb(86, 234, 145)","rgb(195, 207, 218)"]);
        await press(markers.nth(2));
        await rows.first().waitFor();
        await snap("after");
        assert.equal(await rows.count(),ages.length);
        assert.equal(await p.locator("main select").count(),2); // formation and year
        assert.doesNotMatch((await rows.allTextContents()).join(" "),/\bB[1-6]\b|reentry|rolling|preview|ห้ามกลับลง|หมุนเวียน/i);
        const expectedBands=[null,"1","2","3","3","4","4","5","5","6","6","6","2",null,"1"];
        for(const [i,name] of names.entries()) {
          const row=rows.filter({hasText:name});
          assert.equal(await row.count(),1);
          assert.equal(await row.locator("button:not([aria-haspopup])").count(),1);
          const button=row.locator("button").first();
          const text=await button.innerText();
          assert(text.includes("#"+(11+i)) && text.endsWith(String(ages[i]??"-")),text);
          assert.equal(await button.getAttribute("data-band"),expectedBands[i]);
          const stripe=await button.evaluate(el=>getComputedStyle(el).boxShadow);
          if(expectedBands[i])assert(stripe.includes(colors[Number(expectedBands[i])-1]),stripe);
          else assert.equal(stripe,"none");
        }
        const pick=async (slot,i)=>{
          await press(rows.filter({hasText:names[i]}).locator("button").first());
          await rows.first().waitFor({state:"detached"});
          assert((await markers.nth(slot).getAttribute("title")).includes(names[i]));
        };
        await pick(2,2);
        await selectMode("general");
        await press(p.locator("#opponent-current").locator(".."));
        await press(p.getByRole("option",{name:/AWY/}));
        for(let slot=0;slot<11;slot++) {
          if(slot===2)continue;
          await press(markers.nth(slot));
          assert.equal(await rows.locator("[data-band]").count(),0);
          await pick(slot,slot);
        }
        await press(p.getByRole("switch").first());
        await press(p.getByRole("switch").last());
        await markers.nth(2).press("ArrowRight");
        const moved=await board();
        await selectMode("league");
        assert.equal(await year.inputValue(),String(Number(defaultYear)-1));
        await year.selectOption("2570");
        assert.deepEqual(await board(),moved);
        await leagueCounts([2,2,2,2,2]);
        const palette=["rgb(201, 58, 58)","rgb(231, 201, 71)","rgb(255, 255, 255)","rgb(59, 130, 196)","rgb(216, 173, 69)"];
        assert.deepEqual(await leagueRows.evaluateAll(items=>items.map(el=>getComputedStyle(el).borderTopColor)),palette);
        assert(await leagueRows.evaluateAll(items=>items.every(el=>el.scrollWidth<=el.clientWidth+1)));
        assert.deepEqual(await markers.locator(".lineup-marker-circle[data-band]").evaluateAll(
          circles=>circles.map(el=>getComputedStyle(el).borderColor)),palette.flatMap(color=>[color,color]));
        assert.equal(await band(0),null);
        assert.equal(await league.locator("[aria-live] p").count(),0);
        await snap("league",true);
        await selectMode("general");
        assert.equal(await year.inputValue(),"2570");
        await year.selectOption(String(Number(defaultYear)-1));
        await selectMode("cup28");
        assert.deepEqual(await board(),moved);
        await totals([1,1,2,2,2,2]);
        assert.deepEqual(await Promise.all(ages.slice(0,11).map((_,i)=>band(i))),expectedBands.slice(0,11));
        assert.match(await markers.nth(1).getAttribute("title"),/24$/);
        assert(await markers.nth(0).locator("small").filter({hasText:"GK"}).isVisible());
        assert.deepEqual(await markers.locator(".lineup-marker-circle[data-band]").evaluateAll(
          circles=>circles.map(el=>getComputedStyle(el).borderColor)),expectedBands.slice(1,11).map(b=>colors[Number(b)-1]));
        assert(await cells.evaluateAll(items=>items.every(li=>
          [li,...li.children].every(el=>el.scrollWidth<=el.clientWidth+1))));
        await snap("cup",true);
        await markers.nth(2).press("ArrowLeft");
        await press(p.getByRole("switch").first());
        await selectMode("league");
        await year.selectOption("2570");
        await open(2);
        assert.equal(await rows.count(),names.length);
        assert.equal(await rows.locator("select").count(),0);
        for(let i=1;i<=10;i++) {
          const button=rows.filter({hasText:names[i]}).locator("button").first();
          assert((await button.evaluate(el=>getComputedStyle(el).boxShadow)).includes(palette[Math.floor((i-1)/2)]));
        }
        await pick(2,13);
        assert.equal(await band(2),null);
        assert.match(await markers.nth(2).getAttribute("title"),/Bay.*-$/);
        assert.match(await league.innerText(),/ไม่ทราบอายุ 1|Unknown age 1/);
        await leagueCounts([1,2,2,2,2]);
        await open(2);
        await press(p.getByRole("button",{name:/^(Clear Position|ล้างตำแหน่ง)$/}));
        await press(markers.nth(2));
        await snap("league-picker");
        await pick(2,2);
        await leagueCounts([2,2,2,2,2]);
        await year.selectOption(String(Number(defaultYear)-1));
        await selectMode("cup28");
        await open(2);
        await find("North");
        await pick(2,11);
        assert.equal(await band(2),"6");
        assert.match(await markers.nth(2).getAttribute("title"),/North.*55$/);
        await totals([1,0,2,2,2,3]);
        const replaced=await board();
        await shape.selectOption("3-5-2");
        await selectMode("league");
        assert.equal(await year.inputValue(),String(Number(defaultYear)-1));
        await selectMode("general");
        assert.equal(await year.inputValue(),String(Number(defaultYear)-1));
        assert.equal(await summary.count(),0);
        assert.equal(await markers.locator("[data-band]").count(),0);
        await selectMode("cup28");
        await press(p.locator("main button[title]").filter({hasText:/Undo|ย้อนกลับ/}));
        assert.deepEqual(await board(),replaced);
        await open(3);
        await press((await find("North")).getByRole("button",{name:/Swap|สลับ/i}));
        assert.equal(await band(3),"6");
        assert.equal(await band(2),"3");
        await press(p.getByRole("switch").first());
        const beforeDrag=await board();
        await gesture(p,markers.nth(3),mobile,18,12);
        assert.notDeepEqual(await board(),beforeDrag);
        assert.equal(await band(3),"6");
        await press(p.getByRole("switch").first());
        await open(0);
        await press((await find("North")).getByRole("button",{name:/Swap|สลับ/i}));
        assert.equal(await band(0),null);
        assert.equal(await band(3),null);
        assert.match(await markers.nth(3).getAttribute("title"),/Keeper.*-$/);
        await totals([1,0,2,2,2,2],1);
        await open(3);
        await press((await find("North")).getByRole("button",{name:/Swap|สลับ/i}));
        await totals([1,0,2,2,2,3]);
        await open(3);
        await press(p.getByRole("button",{name:/^(Clear Position|ล้างตำแหน่ง)$/}));
        await press(markers.nth(3));
        await press((await find("Moon")).getByRole("button",{name:/Move|ย้าย/i}));
        assert.equal(await band(3),"3");
        assert.equal(await band(2),null);
        await press(markers.nth(2));
        await pick(2,14);
        await totals([2,0,2,2,2,2]);
        await open(2);
        await pick(2,2);
        await totals([1,1,2,2,2,2]);
        await allShapes(true);
        if ((width===390 || width===1440) && locale==="en") {
          if(mobile)await press(p.getByRole("button",{name:"Tools",exact:true}));
          await press(p.getByRole("button",{name:"Clear Players",exact:true}));
          await press(p.getByRole("alertdialog").getByRole("button",{name:"Clear Players",exact:true}));
          if(mobile)await p.keyboard.press("Escape");
          assert.equal(await markers.locator("[data-band]").count(),0);
          await totals([0,0,0,0,0,0]);
        }
        await p.reload({waitUntil:"networkidle"});
        assert.equal(await year.inputValue(),defaultYear);
        assert.equal(await summary.count(),0);
        assert.equal(await p.locator(".lineup-marker-selected").count(),0);
        assert.deepEqual(errors,[]);
        console.log("PASS Cup",width,locale,"single action, rules, natural colors and counts, modes, transfer, Undo, GK, drag and reload");
      } finally {await ctx.close()}
    }
  } finally {members.splice(0,members.length,...original)}
}
