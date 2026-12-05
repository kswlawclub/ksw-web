import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";

const out = "docs/evidence/issue-13-v132";
const send = ["รับรหัสทางอีเมล", "กำลังส่งรหัส…"];
const verify = ["ยืนยันรหัส", "กำลังยืนยันรหัส…"];
const resend = ["ขอรหัสใหม่", "กำลังส่งรหัสใหม่…"];
const change = ["เปลี่ยนอีเมล", "กำลังเปลี่ยนอีเมล…"];
const flowName = "ksw-member-otp-flow";
const logout = ["ออกจากบัญชีสมาชิก", "กำลังออกจากระบบ…"];
const named = name => ({name, exact:true});
const button = (page, name) => page.getByRole("main").getByRole("button", named(name));
const addressField = page => page.getByLabel("อีเมลที่ลงทะเบียน");
const codeField = page => page.getByLabel("รหัสจากอีเมล");

async function fits(page) {
  const width = page.viewportSize().width;
  assert.deepEqual(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth]), [width,width]);
}

async function screenshot(page, name) {
  await fits(page);
  const main = page.getByRole("main");
  const fields = main.locator("input:visible, textarea:visible");
  const sensitiveText = main.getByText(/@|\d{6}/);
  assert.ok(await fields.count() > 0,"evidence contains the masked form");
  if (await codeField(page).count()) {
    assert.ok(await sensitiveText.count() > 0,"requested address is covered by the evidence mask");
  }
  mkdirSync(out, {recursive:true});
  await main.screenshot({path:out + "/" + name, animations:"disabled",
    mask:[fields,sensitiveText], maskColor:"#374151"});
}

// Release the original request unchanged. Keep counting through the settled redirect:
// Next can queue another form action without putting a second POST on the wire yet.
async function heldSubmit(page, until, labels, mode, nextURL, done, capture) {
  const idle = button(page,labels[0]), pending = button(page,labels[1]);
  await idle.scrollIntoViewIfNeeded();
  assert.ok(await idle.isEnabled(), labels[0]);
  const path = new URL(page.url()).pathname;
  const origin = new URL(page.url()).origin;
  const local = url => url.origin === origin;
  const posts = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const intercept = async route => {
    const req = route.request();
    if (req.method() === "POST") {
      posts.push({path:new URL(req.url()).pathname, action:!!req.headers()["next-action"]});
      await gate;
    }
    await route.fallback();
  };
  await page.route(local,intercept);
  try {
    const field = labels === send ? addressField(page) : labels === verify ? codeField(page) : idle;
    if (mode === "keyboard") {
      await field.focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
    } else {
      const box = await idle.boundingBox();
      assert.ok(box);
      const x = box.x + box.width/2, y = box.y + box.height/2;
      if (mode === "touch") {
        await page.touchscreen.tap(x,y);
        await page.touchscreen.tap(x,y);
      } else await page.mouse.dblclick(x,y);
    }
    await pending.waitFor();
    assert.ok(await pending.isDisabled(), labels[1]);
    await page.getByRole("status").filter({hasText:labels[1]}).waitFor();
    assert.ok(await page.getByRole("main").locator('[aria-busy="true"]').isVisible());
    // Try implicit submission and a direct form submit even if the fieldset lost focus.
    if (labels === send || labels === verify) await field.focus();
    await page.keyboard.press("Enter");
    await pending.evaluate(el => el.form.requestSubmit());
    const expected = [{path,action:true}];
    await until(() => posts.length > 0,"Next form action intercepted");
    if (capture) await screenshot(page,capture);
    assert.deepEqual(posts,expected,"one real Next action held");
    release();
    await page.waitForURL(nextURL);
    await done();
    await page.waitForLoadState("networkidle");
    assert.deepEqual(posts,expected,"no duplicate or queued POST");
  } finally {
    release();
    await page.unroute(local,intercept);
  }
}

async function entryScreen(page) {
  await button(page,send[0]).waitFor();
  const field = addressField(page);
  assert.ok(await field.isEditable() && await field.inputValue() === "","blank editable entry");
  assert.equal(await field.getAttribute("name"),"email");
  assert.equal(await page.getByRole("main").locator('input[type=hidden][name=operation][value=send]').count(),1);
  assert.equal(await codeField(page).count(),0);
  assert.ok(!(await page.getByRole("main").innerText()).includes("@"),"no previous address on entry");
}

async function codeScreen(page, address, until) {
  await button(page,verify[0]).waitFor();
  const main = page.getByRole("main"), otp = codeField(page);
  await until(() => otp.evaluate(el => el === document.activeElement),"OTP focus");
  assert.equal(await main.locator('[name=email], input[type=email]').count(),0,"verification takes no email field");
  assert.equal(await main.locator('input[type=hidden][name=operation][value=verify]').count(),1);
  for (const [label,intent] of [[resend[0],"resend"],[change[0],"change"]]) {
    assert.equal(await button(page,label).getAttribute("name"),"intent");
    assert.equal(await button(page,label).getAttribute("value"),intent);
  }
  assert.ok(await otp.evaluate(el => {
    const probe = el.cloneNode();
    const valid = value => { probe.value = value; return probe.checkValidity(); };
    return el.value === "" && el.inputMode === "numeric" && el.autocomplete === "one-time-code" &&
      !valid("") && !valid("12345") && valid("123456") && !valid("1234567") && !valid("12345x");
  }),"empty numeric OTP input accepts exactly six digits");
  const note = page.getByRole("note");
  await note.waitFor();
  const copy = await note.innerText();
  assert.ok(/spam\s*\/\s*junk/i.test(copy) && /OTP\s*6\s*หลัก/i.test(copy) && /10\s*นาที/.test(copy),"generic OTP guidance");
  const notice = await note.boundingBox(), field = await codeField(page).boundingBox();
  assert.ok(notice && field && notice.y + notice.height <= field.y,"guidance appears above the OTP input");
  const text = await main.innerText();
  assert.ok(text.includes(address),"submitted address is visible as text");
  return text.replaceAll(address,"[address]");
}

async function menu(page, mobile, signedIn, finance, {admin=false,visit=false,capture=false} = {}) {
  const header = page.getByRole("banner");
  const footer = page.getByRole("contentinfo").getByRole("navigation");
  const entry = footer.getByRole("link",named(signedIn ? "My Account" : "Member Access"));
  await entry.waitFor();
  assert.equal(await entry.getAttribute("href"),"/member");
  assert.equal(await entry.locator("svg[aria-hidden=true]").count(),1);
  assert.equal(await footer.locator('a[href="/member"]').count(),1);
  const toggle = header.getByRole("button",named("Toggle navigation"));
  if (mobile) await toggle.tap();
  const nav = header.getByRole("navigation");
  await nav.getByRole("link",named("Home")).waitFor();
  const hub = nav.getByRole("link",named("Member Hub"));
  if (signedIn) assert.equal(await hub.getAttribute("href"),"/member");
  assert.equal(await nav.locator('a[href="/member"]').count(),Number(signedIn));
  for (const [label,visible] of [["Admin",admin],["Club Finance",finance || admin]]) {
    const link=nav.getByRole("link",named(label));
    await link.waitFor({state:visible ? "visible" : "detached"});
  }
  if (capture) {
    await fits(page);
    mkdirSync(out,{recursive:true});
    const prefix=out+"/"+(mobile ? "mobile" : "desktop");
    await nav.screenshot({path:prefix+"-public-header.png"});
    if (mobile) await toggle.tap();
    await footer.screenshot({path:prefix+"-public-footer.png"});
  } else if (mobile) await toggle.tap();
  if (visit) await entry.click();
}

export async function verifyOtpBrowser({base,fixture,until,sql,email,viewer,admin}) {
  assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(base) && fixture === "http://127.0.0.1:49517","loopback fixture only");
  assert.ok(email === "member@example.invalid" && viewer === "guest@example.invalid","synthetic accounts only");
  assert.equal(typeof sql,"function","pass the isolated fixture SQL helper");
  const mail = async path => {
    const r = await fetch(fixture + "/mail/api/v1/" + path,{redirect:"error"});
    assert.ok(r.ok,"loopback Mailpit");
    return r.json();
  };
  const messages = async () => (await mail("messages")).messages;
  const seen = new Set();
  const nextCode = async address => {
    const id = await until(async () => (await messages()).find(m => !seen.has(m.ID) &&
      m.To.length === 1 && m.To[0].Address === address)?.ID,"new delivery to intended recipient");
    seen.add(id);
    const message = await mail("message/" + encodeURIComponent(id));
    const code = /test code:\s*([0-9]{6})\b/.exec(message.HTML)?.[1];
    assert.ok(code,"fixture delivered six digits");
    return code;
  };
  const noExtraDelivery = async () => {
    const all = await messages();
    assert.ok(all.length === seen.size && all.every(m => seen.has(m.ID)),"no unexpected Mailpit delivery");
  };
  assert.equal((await messages()).length,0,"fresh OTP-only fixture");
  const {chromium} = createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
  const browser = await chromium.launch({headless:true, executablePath:process.env.KSW_CHROMIUM,
    args:["--disable-background-networking","--disable-sync","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  let phase = "context setup", width;
  try {
    for (width of [1440,375]) {
      const mobile = width === 375, address = mobile ? viewer : email;
      const context = await browser.newContext({viewport:{width,height:mobile ? 812 : 900},
        isMobile:mobile, hasTouch:mobile, serviceWorkers:"block"});
      try {
        await context.route("**/*",r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
        await context.routeWebSocket("**/*", ws => ws.close());
        const page = await context.newPage();
        const memberURL = base + "/member";
        const codeURL = memberURL + "?step=code", retryURL = memberURL + "?step=retry";
        const flow = async () => (await context.cookies(memberURL)).find(c => c.name === flowName);
        const submit = (...args) => heldSubmit(page,until,...args);
        const screen = () => codeScreen(page,address,until);
        const fallback = async () => {
          await entryScreen(page);
          await page.getByRole("main").getByRole("status").filter({hasText:/หมดอายุ/}).waitFor();
        };
        const attempts = () => Number(sql(`select a.attempts from ksw_access.attempts a
          join public.club_access_grants g using (user_id)
          where a.operation='send' and g.member_id is ${mobile ? "" : "not"} null`));
        phase = "missing flow fallback";
        await page.goto(codeURL);
        await fallback();
        await page.goto(memberURL);
        await entryScreen(page);
        let unknownCopy, unknownRetry;
        if (!mobile) {
          phase = "unknown request";
          const unknown = "unregistered@example.invalid";
          await addressField(page).fill(unknown);
          await button(page,send[0]).click();
          await page.waitForURL(codeURL);
          unknownCopy = await codeScreen(page,unknown,until);
          await codeField(page).fill("123456");
          await submit(verify,"keyboard",retryURL,async () => {
            unknownRetry = await codeScreen(page,unknown,until);
            assert.ok(!(await context.cookies(memberURL)).some(c => c.name === "ksw-member-session"));
          });
          await submit(resend,"keyboard",codeURL,async () => {
            assert.ok(await codeScreen(page,unknown,until) === unknownCopy,"generic unknown resend");
          });
          await noExtraDelivery();
          phase = "explicit address change";
          await submit(change,"click",memberURL,() => entryScreen(page));
          assert.ok(!await flow(),"change clears the flow cookie");
          await page.goto(retryURL);
          await fallback();
          phase = "browser-expired flow fallback";
          await addressField(page).fill(unknown);
          await button(page,send[0]).click();
          await page.waitForURL(codeURL);
          await codeScreen(page,unknown,until);
          const issued = await flow();
          assert.ok(issued?.httpOnly && issued.expires > Date.now()/1000,"expiring HTTP-only flow");
          // Shorten only Chromium's retention of this real fixture cookie.
          await context.addCookies([{...issued,expires:Math.floor(Date.now()/1000)+3}]);
          assert.ok(await flow(),"cookie present before expiry");
          await until(async () => !await flow(),"fixture browser cookie expiry");
          await submit(resend,"click",memberURL + "?step=expired",fallback);
          await page.reload();
          await fallback();
          await noExtraDelivery();
        }
        phase = "initial held send";
        await page.goto(base + "/partners");
        await menu(page,mobile,false,false,{capture:true,visit:true});
        await page.waitForURL(memberURL);
        await entryScreen(page);
        await addressField(page).fill(address);
        let initialCopy;
        await submit(send,mobile ? "touch" : "keyboard",codeURL,async () => {
          initialCopy = await screen();
          if (!mobile) assert.ok(initialCopy === unknownCopy,"same known and unknown send feedback");
        },mobile ? undefined : "desktop-send-pending.png");
        let code = await nextCode(address);
        assert.equal(attempts(),1);
        phase = "refresh preserves flow";
        await page.reload();
        assert.ok(await screen() === initialCopy,"same requested address and guidance after refresh");
        assert.equal(attempts(),1);
        if (mobile) await screenshot(page,"mobile-code-guidance.png");
        phase = "retry keeps the requested address";
        for (let attempt = 0; attempt < 2; attempt++) {
          await codeField(page).fill((code[0] === "0" ? "1" : "0") + code.slice(1));
          await submit(verify,mobile ? "keyboard" : "click",retryURL,async () => {
            await page.getByRole("alert").filter({hasText:/ไม่สามารถยืนยันรหัสได้/}).waitFor();
            const copy = await screen();
            if (!mobile) assert.ok(copy === unknownRetry,"same known and unknown retry feedback");
            assert.ok(await button(page,verify[0]).isEnabled(),"retry is available even on the same URL");
            assert.ok(!(await context.cookies(base)).some(c => c.name === "ksw-member-session"));
          },mobile && attempt === 0 ? "mobile-verify-pending.png" : undefined);
        }
        // Each allowed resend must deliver a NEW message. Space even the denied
        // request beyond GoTrue's 1s SMTP floor so it cannot explain the result.
        for (let n=2; n <= (mobile ? 2 : 4); n++) {
          phase = "held resend " + n;
          await delay(1200);
          await submit(resend,mobile ? "touch" : n === 3 ? "keyboard" : "click",codeURL,async () => {
            assert.ok(await screen() === initialCopy,"same generic response even when throttled");
          },!mobile && n === 2 ? "desktop-resend-pending.png" : undefined);
          assert.equal(attempts(),Math.min(3,n),"resend uses the original send budget");
          if (n <= 3) code = await nextCode(address);
          await noExtraDelivery();
        }
        phase = "verify latest delivered code";
        await codeField(page).fill(code);
        await submit(verify,mobile ? "touch" : "keyboard",mobile ? memberURL : base + "/club-finance",
          () => menu(page,mobile,true,!mobile));
        assert.ok(!await flow(),"successful verification clears the flow");
        if (mobile) {
          await page.goto(base + "/club-finance");
          await page.waitForURL(memberURL);
        } else {
          await page.getByRole("heading",named("เงินกองกลางคงเหลือปัจจุบัน")).waitFor();
        }
        phase = "account menu and logout";
        const setAdmin = async enabled => {
          if (enabled) await context.addCookies([{name:"ksw-admin-session",value:admin.split("=")[1],url:base,httpOnly:true}]);
          else await context.clearCookies({name:"ksw-admin-session"});
          await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        };
        await setAdmin(true);
        await menu(page,mobile,true,!mobile,{admin:true});
        await setAdmin(false);
        await menu(page,mobile,true,!mobile,{visit:true});
        await page.waitForURL(memberURL);
        await page.getByRole("status").filter({hasText:"เข้าสู่ระบบแล้ว"}).waitFor();
        await submit(logout,mobile ? "touch" : "click",memberURL,async () => {
          await entryScreen(page);
          await page.getByRole("status").filter({hasText:"ออกจากระบบแล้ว"}).waitFor();
          await menu(page,mobile,false,false);
          assert.ok(!(await context.cookies(base)).some(c => c.name === "ksw-member-session"));
        });
        await page.goto(base + "/club-finance");
        await page.waitForURL(memberURL);
        await fits(page);
        await setAdmin(true);
        await menu(page,mobile,false,false,{admin:true});
        await setAdmin(false);
        await menu(page,mobile,false,false);
        await noExtraDelivery();
      } finally { await context.close(); }
    }
  } catch (error) {
    // Playwright call logs (including fill and cookie operations) can contain
    // credentials. Report the stage and source location, not the call log.
    const line = /otp-browser\.mjs:(\d+):\d+/.exec(error?.stack)?.[1];
    throw new Error(`OTP browser check failed: ${phase} (${width}px, line ${line || "unknown"})`);
  } finally { await browser.close(); }
}
