import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const out = "docs/evidence/issue-13-v131";
const send = ["รับรหัสทางอีเมล", "กำลังส่งรหัส…"];
const verify = ["ยืนยันรหัส", "กำลังยืนยันรหัส…"];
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
  mkdirSync(out, {recursive:true});
  await page.screenshot({path:out + "/" + name, animations:"disabled"});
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
    if (labels !== logout) await field.focus();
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

async function codeScreen(page) {
  await button(page,verify[0]).waitFor();
  const note = page.getByRole("note");
  await note.waitFor();
  const copy = await note.innerText();
  assert.match(copy,/spam\s*\/\s*junk/i);
  assert.match(copy,/OTP\s*6\s*หลัก/i);
  assert.match(copy,/10\s*นาที/);
  const notice = await note.boundingBox(), field = await codeField(page).boundingBox();
  assert.ok(notice && field && notice.y + notice.height <= field.y,"guidance appears above the OTP input");
  return page.getByRole("main").innerText();
}

async function menu(page, mobile, signedIn, finance, visitAccount = false) {
  const header = page.getByRole("banner");
  const toggle = header.getByRole("button",named("Toggle navigation"));
  if (mobile) await toggle.tap();
  const nav = header.getByRole("navigation");
  const link = nav.getByRole("link",named(signedIn ? "บัญชีสมาชิก" : "เข้าสู่ระบบสมาชิก"));
  await link.waitFor();
  assert.equal(await link.getAttribute("href"),"/member");
  assert.equal(await nav.getByRole("link",named("Club Finance")).count(),finance ? 1 : 0);
  assert.equal(await nav.getByRole("link",named("Admin")).count(),0);
  if (visitAccount) await link.click();
  else if (mobile) await toggle.tap();
}

export async function verifyOtpBrowser({base,fixture,until,email,viewer}) {
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(fixture,"http://127.0.0.1:49517");
  assert.deepEqual([email,viewer],["member@example.invalid","guest@example.invalid"]);
  const mail = async path => {
    const r = await fetch(fixture + "/mail/api/v1/" + path,{redirect:"error"});
    assert.ok(r.ok,"loopback Mailpit");
    return r.json();
  };
  const messages = async () => (await mail("messages")).messages;
  assert.equal((await messages()).length,0,"fresh OTP-only fixture");
  const {chromium} = createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
  const browser = await chromium.launch({headless:true, executablePath:process.env.KSW_CHROMIUM,
    args:["--disable-background-networking","--disable-sync","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  try {
    for (const width of [1440,375]) {
      const mobile = width === 375, address = mobile ? viewer : email;
      const context = await browser.newContext({viewport:{width,height:mobile ? 812 : 900},
        isMobile:mobile, hasTouch:mobile, serviceWorkers:"block"});
      try {
        await context.route("**/*",r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
        await context.routeWebSocket("**/*", ws => ws.close());
        const page = await context.newPage();
        const memberURL = base + "/member";
        await page.goto(memberURL);
        await menu(page,mobile,false,false);
        let unknownCopy;
        if (!mobile) {
          await addressField(page).fill("unregistered@example.invalid");
          await button(page,send[0]).click();
          await page.waitForURL(memberURL + "?step=code");
          unknownCopy = await codeScreen(page);
          await page.getByRole("link",named("ขอรหัสใหม่")).click();
          await page.waitForURL(memberURL);
        }
        await addressField(page).fill(address);
        const submit = (...args) => heldSubmit(page,until,...args);
        await submit(send,mobile ? "touch" : "keyboard",memberURL + "?step=code",async () => {
          const copy = await codeScreen(page);
          if (!mobile) assert.equal(copy,unknownCopy,"send feedback must not reveal eligibility");
        },mobile ? undefined : "desktop-send-pending.png");
        if (mobile) await screenshot(page,"mobile-code-guidance.png");
        const id = await until(async () => (await messages()).find(m =>
          m.To.length === 1 && m.To[0].Address === address)?.ID,"synthetic Mailpit delivery");
        const code = (await mail("message/" + encodeURIComponent(id))).HTML.match(/test code:\s*(\d{6,10})\b/)?.[1];
        assert.ok(code,"numeric fixture OTP");
        for (let attempt = 0; attempt < 2; attempt++) {
          await addressField(page).fill(address);
          await codeField(page).fill((code[0] === "0" ? "1" : "0") + code.slice(1));
          await submit(verify,mobile ? "keyboard" : "click",memberURL + "?step=retry",async () => {
            await page.getByRole("alert").filter({hasText:/ไม่สามารถยืนยันรหัสได้/}).waitFor();
            await codeScreen(page);
            assert.ok(await button(page,verify[0]).isEnabled(),"retry is available even on the same URL");
            assert.ok(!(await context.cookies(base)).some(c => c.name === "ksw-member-session"));
          });
        }
        await addressField(page).fill(address);
        await codeField(page).fill(code);
        await submit(verify,mobile ? "touch" : "keyboard",mobile ? memberURL : base + "/club-finance",
          () => menu(page,mobile,true,!mobile));
        await menu(page,mobile,true,!mobile,true);
        await page.waitForURL(memberURL);
        await page.getByRole("status").filter({hasText:"เข้าสู่ระบบแล้ว"}).waitFor();
        await submit(logout,mobile ? "touch" : "click",memberURL,async () => {
          await button(page,send[0]).waitFor();
          await addressField(page).waitFor();
          await page.getByRole("status").filter({hasText:"ออกจากระบบแล้ว"}).waitFor();
          await menu(page,mobile,false,false);
          assert.ok(!(await context.cookies(base)).some(c => c.name === "ksw-member-session"));
        });
        await page.goto(base + "/club-finance");
        await page.waitForURL(memberURL);
        await fits(page);
        const recipients = (await messages()).map(m => m.To.map(t => t.Address));
        assert.deepEqual(recipients.sort(),(mobile ? [[email],[viewer]] : [[email]]).sort(),"only intended fixture deliveries");
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}
