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
        const tag = button.querySelector(":scope > small[data-band]");
        const bounds = button.parentElement.getBoundingClientRect();
        return rect.height === rect.width && (style.borderRadius === "50%" || (style.borderRadius.endsWith("px") && parseFloat(style.borderRadius) >= rect.width/2)) &&
          bounds.left >= pitch.left && bounds.right <= pitch.right && bounds.top >= pitch.top && bounds.bottom <= pitch.bottom &&
          hit.width >= 44 && hit.height >= 44 && (!filled || (visible(badge) &&
            visible(label) && visible(label.querySelector("strong + span")) &&
            (!cup || !i || (visible(tag) && tag.getBoundingClientRect().right <= badge.getBoundingClientRect().left))));
      }),
    };
  }, [filled,cup]);
  assert.deepEqual(state,{count:11,overflow:0,tails:0,fit:true});
}

export async function verifyCupRules({ browser, isolate, visit, members, output, gesture }) {
  const original=members.slice();
  members.splice(0, members.length,...ages.map((age,i)=>({
    ...original[0],nickname:names[i],birth_year_be:age===null ? null : 2570-age,
    id:fixtureId(i+1),shirt_number:i+11,photo_url:i===3 ? "/team-logos/ksw-lc.png" : null,
  })));
  try {
    for (const [width,height] of [[390,844],[1440,900],[320,740],[375,812]]) for (const locale of ["th","en"]) {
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
        const success=()=>summary.locator('[data-met="true"]').count();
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
          for(const mode of ["general","cup28"]) {
            await selectMode(mode);
            for(const name of shapes){
              await shape.selectOption(name);
              await checkMarkers(p,filled,mode==="cup28");
              if(mode==="cup28")assert.equal(await success(),Number(filled));
            }
          }
          console.log("PASS round markers and labels",width,filled?"filled":"empty","33 formations x both modes");
        };
        const defaultYear=await year.inputValue();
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
        assert.equal(await success(),0);
        assert.equal(await summary.locator("li").count(),6);
        await snap("empty",true);
        await press(summary.locator("button"));
        const rules=p.locator("dialog[open]");
        assert.equal(await rules.locator("tbody tr").count(),7);
        assert.match(await rules.innerText(),/No reentry|ห้ามกลับลง/);
        assert.match(await rules.innerText(),/Rolling subs|เปลี่ยนหมุนเวียน/);
        assert.match(await rules.innerText(),/GK return only|กลับได้เฉพาะ GK/);
        await snap("rules");
        await p.keyboard.press("Escape");
        assert(await summary.locator("button").evaluate(el=>document.activeElement===el));
        await allShapes(false);
        await selectMode("general");
        await shape.selectOption("4-3-3");
        await press(p.locator("#opponent-current").locator(".."));
        await press(p.getByRole("option",{name:/AWY/}));
        for(let slot=0;slot<11;slot++) {
          await press(markers.nth(slot));
          await press(rows.filter({hasText:names[slot]}).locator("button").first());
        }
        await press(p.getByRole("switch").first());
        await press(p.getByRole("switch").last());
        await markers.nth(2).press("ArrowRight");
        const moved=await board();
        await snap("general",true);
        await selectMode("cup28");
        assert.deepEqual(await board(),moved);
        assert.equal(await success(),1);
        assert.deepEqual(await Promise.all(ages.slice(0,11).map((_,i)=>band(i))),[null,"1","2","3","3","4","4","5","5","6","6"]);
        assert.match(await markers.nth(1).getAttribute("title"),/24.*B1/);
        assert.equal(new Set(await markers.locator("[data-band].lineup-marker-circle").evaluateAll(c=>c.map(el=>getComputedStyle(el).borderColor))).size,6);
        assert(await summary.locator("li").evaluateAll(items=>items.every(li=>{
          const count=li.querySelector("strong");
          return li.scrollWidth<=li.clientWidth+1 && count.scrollWidth<=count.clientWidth+1 &&
            count.getBoundingClientRect().height<=parseFloat(getComputedStyle(count).lineHeight)+1;
        })));
        await snap("cup",true);
        await markers.nth(2).press("ArrowLeft");
        await press(p.getByRole("switch").first());
        for(const formation of ["3-6-1","4-1-2-1-2"]) {
          await shape.selectOption(formation);
          await checkMarkers(p,true,true);
          await snap(formation,true);
          const saved=await board();
          await selectMode("general");
          assert.deepEqual(await board(),saved);
          await checkMarkers(p,true,false);
          await selectMode("cup28");
          assert.equal(await success(),1);
        }
        await allShapes(true);
        await shape.selectOption("4-3-3");
        await open(2);
        const filter=p.locator("main label select").filter({has:p.locator('option[value="all"]')});
        await filter.selectOption("2");
        assert.equal(await rows.count(),2);
        assert.match(await rows.first().innerText(),/B2/);
        assert.equal(await rows.locator('[data-met="true"]').count(),2);
        await snap("cover");
        await filter.selectOption("all");
        const older=await find("North");
        assert.equal(await older.locator("select").inputValue(),"6");
        assert.equal(await older.locator("option").count(),6);
        await older.locator("select").selectOption("1");
        assert.match(await older.innerText(),/B1 (Over|เกิน) 1/);
        assert.match(await older.innerText(),/No reentry|ห้ามกลับลง/);
        await snap("warning");
        await older.locator("select").selectOption("2");
        assert.equal(await older.locator('[data-met="true"]').count(),1);
        const apply=older.getByRole("button",{name:/Replace|เปลี่ยนแทน/});
        if(mobile)await press(apply);else await apply.press("Enter");
        assert.equal(await band(2),"2");
        assert.match(await markers.nth(2).getAttribute("title"),/North.*55.*B2/);
        assert.equal(await success(),1);
        await shape.selectOption("3-5-2");
        await selectMode("general");
        assert.equal(await year.inputValue(),String(Number(defaultYear)-1));
        assert.equal(await summary.count(),0);
        assert.equal(await markers.locator("[data-band]").count(),0);
        await selectMode("cup28");
        await press(p.locator("main button[title]").filter({hasText:/Undo|ย้อนกลับ/}));
        assert.equal(await band(2),"2");
        await open(3);
        const selected=await find("North");
        await press(selected.getByRole("button",{name:/Swap|สลับ/i}));
        assert.equal(await band(3),"2");
        assert.equal(await band(2),"3");
        await press(p.getByRole("switch").first());
        const beforeDrag=await board();
        await gesture(p,markers.nth(3),mobile,18,12);
        assert.notDeepEqual(await board(),beforeDrag);
        assert.equal(await band(3),"2");
        await press(p.getByRole("switch").first());
        await open(0);
        await press((await find("North")).getByRole("button",{name:/Swap|สลับ/i}));
        assert.equal(await band(0),null);
        assert.equal(await success(),0);
        assert.match(await summary.innerText(),/Unknown age|ไม่ทราบอายุ/);
        await open(3);
        await press((await find("North")).getByRole("button",{name:/Swap|สลับ/i}));
        assert.equal(await band(3),"6");
        assert.equal(await success(),1);
        await open(3);
        const current=await find("North");
        await current.locator("select").selectOption("1");
        await press(current.getByRole("button",{name:/Apply|ใช้กลุ่มนี้/}));
        assert.equal(await band(3),"1");
        assert.equal(await success(),0);
        assert.match(await summary.innerText(),/Over 1|เกิน 1/);
        // Remove the overridden player, reselect, then clear the entire plan.
        if (width===390 && locale==="en" || width===1440 && locale==="en") {
          await open(3);
          await press(p.getByRole("button",{name:"Clear Position",exact:true}));
          await press(markers.nth(3));
          const back=await find("North");
          assert.equal(await back.locator("select").inputValue(),"6");
          await press(back.getByRole("button",{name:"Pick",exact:true}));
          assert.equal(await band(3),"6");
          if(mobile)await press(p.getByRole("button",{name:"Tools",exact:true}));
          await press(p.getByRole("button",{name:"Clear Players",exact:true}));
          await press(p.getByRole("alertdialog").getByRole("button",{name:"Clear Players",exact:true}));
          if(mobile)await p.keyboard.press("Escape");
          assert.equal(await markers.locator("[data-band]").count(),0);
          assert.equal(await success(),0);
          await press(markers.nth(1));
          const unknown=await find("Bay");
          assert.equal(await unknown.locator("select").count(),0);
          await press(unknown.getByRole("button",{name:"Pick",exact:true}));
          assert.equal(await band(1),null);
          assert.match(await summary.innerText(),/Unknown age 1/);
        }
        await p.reload({waitUntil:"networkidle"});
        assert.equal(await year.inputValue(),defaultYear);
        assert.equal(await summary.count(),0);
        assert.equal(await p.locator(".lineup-marker-selected").count(),0);
        assert.deepEqual(errors,[]);
        console.log("PASS Cup",width,locale,"round markers, full XI, rules, modes, replacement, preview, swap, Undo, GK, drag and reload");
      } finally {await ctx.close()}
    }
  } finally {members.splice(0,members.length,...original)}
}
