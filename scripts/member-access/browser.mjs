import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const registry = "/admin/members/access";
const out = "docs/evidence/issue-13-v13";
const old = "legacy-typo@example.invalid", replacement = "replacement@example.invalid";
const ordinary = "ordinary-typo@example.invalid", corrected = "ordinary@example.invalid";
const canceled = "cancel-unused@example.invalid";
const unbound = "cancel-reservation@example.invalid";
const levels = {none:"ไม่อนุญาตให้เข้าใช้งาน", member:"สมาชิกทั่วไป", finance:"สมาชิกที่ดูข้อมูลการเงินได้"};
const names = {create:"ลงทะเบียนใหม่", edit:"แก้ไข", disable:"ปิดสิทธิ์", enable:"เปิดสิทธิ์", cancel:"ยกเลิกการลงทะเบียน"};
const named = name => ({name, exact:true});
const button = (scope, name) => scope.getByRole("button", named(name));
const row = (page, address) => page.getByRole("article", named(address));
const email = dialog => dialog.getByRole("textbox", named("อีเมล"));
const level = dialog => dialog.getByRole("combobox", named("ระดับสิทธิ์"));
const verified = dialog => dialog.getByRole("checkbox", named("ยืนยันว่าตรวจสอบตัวบุคคลและเจ้าของอีเมลแล้ว"));
const choose = (dialog, mode) => level(dialog).selectOption({label:levels[mode]});

async function open(page, intent, address, input = "click") {
  const trigger = button(address ? row(page,address) : page, names[intent]);
  if (input === "keyboard") { await trigger.focus(); await trigger.press("Enter"); }
  else if (input === "touch") await trigger.tap();
  else await trigger.click();
  const dialog = page.getByRole("dialog", named(intent === "edit" ? "แก้ไขสิทธิ์" : names[intent]));
  await dialog.waitFor();
  assert.equal(await page.getByRole("dialog").count(), 1);
  assert.ok(await dialog.evaluate(el => el.matches(":modal")), "editor blocks the background");
  assert.equal(await button(dialog,"บันทึก").count(), 1);
  if (address) {
    const original = dialog.getByRole("textbox", named("อีเมลเดิม"));
    assert.equal(await original.inputValue(), address);
    assert.ok(await original.evaluate(el => el.readOnly));
  }
  return dialog;
}

async function succeeded(page, dialog) {
  await dialog.waitFor({state:"hidden"});
  await page.locator("main").getByRole("status").filter({hasText:/\S/}).waitFor();
}

async function save(page, dialog) {
  await button(dialog,"บันทึก").click();
  await succeeded(page,dialog);
}

async function fits(page, dialog) {
  const width = page.viewportSize().width;
  assert.deepEqual(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth]), [width,width]);
  if (dialog) assert.ok(await dialog.evaluate(el => {
    const box = el.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight + 1
      && el.scrollWidth <= el.clientWidth + 1;
  }), "opened editor fits the viewport without horizontal scrolling");
}

async function evidence(page, filename, dialog) {
  await fits(page,dialog);
  await page.screenshot({path:out + "/" + filename, animations:"disabled"});
}

async function oldOtpDenied(context, base, code) {
  const page = await context.newPage();
  await page.goto(base + "/member");
  await page.getByLabel("อีเมลที่ลงทะเบียน").fill(old);
  await button(page,"รับรหัสทางอีเมล").click();
  await page.waitForURL(base + "/member?step=code");
  await page.getByLabel("รหัสจากอีเมล").fill(code);
  await button(page,"ยืนยันรหัส").click();
  await page.waitForURL(base + "/member?step=retry");
  assert.ok(!(await context.cookies(base)).some(c => c.name === "ksw-member-session"));
  await page.goto(base + "/club-finance");
  await page.waitForURL(base + "/member");
}

export async function verifyBrowser({base,fixture,admin,sql,until,legacyMember}) {
  for (const origin of [base,fixture]) assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(process.env.KSW_MEMBER_BROWSER_ONLY, "1");
  assert.equal(existsSync(".env.local"), false, "run in the disposable fixture clone without hosted environment files");
  assert.match(legacyMember, /^[a-f0-9-]{36}$/);
  assert.match(admin, /^ksw-admin-session=\d+\.[a-f0-9]{64}$/);
  // Require the actual pre-migration identity and attempt, not a V1.3 lookalike row.
  assert.equal(sql("select count(*) from club_members"), "2");
  assert.equal(sql("select count(*) from club_members where nickname in ('Legacy fixture','Synthetic member')"), "2");
  assert.equal(sql("select count(*) from club_access_grants"), "1");
  const oldId = sql(`select g.user_id from club_access_grants g join auth.users u on u.id=g.user_id
    join ksw_access.identity_addresses a on a.legacy_revoked_grant=g.id and a.user_id=g.user_id
    join ksw_access.attempts t on t.user_id=g.user_id and t.operation='send' and t.attempts>0
    where g.member_id='${legacyMember}' and g.email='${old}' and u.email=g.email
    and not g.login_enabled and not g.finance_read and not g.history_complete and u.last_sign_in_at is null
    and exists(select from ksw_access.grant_history h where h.grant_id=g.id and h.finance_read)`);
  assert.match(oldId, /^[a-f0-9-]{36}$/, "original upgraded revoked Finance fixture");
  const member = sql("select id from club_members where nickname='Synthetic member'");
  assert.match(member, /^[a-f0-9-]{36}$/);
  const mail = async path => {
    const res = await fetch(fixture + "/mail/api/v1/" + path, {redirect:"error"});
    assert.ok(res.ok, "loopback Mailpit response");
    return res.json();
  };
  const mailId = await until(async () => (await mail("messages")).messages.find(m =>
    m.To.length === 1 && m.To[0].Address === old)?.ID, "pre-upgrade local message");
  const code = (await mail("message/" + encodeURIComponent(mailId))).HTML.match(/test code:\s*(\d{6,10})\b/)?.[1];
  assert.ok(code, "pending code exists only in the local fixture mailbox");

  const state = (address, mode, owner) => {
    const data = JSON.parse(sql(`select row_to_json(r) from club_access_admin_list() r where email='${address}'`));
    assert.equal(data.member_id, owner);
    assert.equal(data.login_enabled, mode !== "none");
    assert.equal(data.finance_read, mode === "finance");
    if (mode !== "none") assert.equal(data.status, "eligible");
    assert.equal(sql(`select count(*) from ksw_access.eligible where email='${address}'`), mode === "none" ? "0" : "1");
    return data;
  };
  const shown = async (page,address,mode,owner) => {
    await row(page,address).getByText(levels[mode], {exact:true}).waitFor();
    const data = state(address,mode,owner);
    await row(page,address).getByText(data.status === "eligible" ? "ผูกบัญชีแล้ว" : "รอผูกบัญชี", {exact:true}).waitFor();
  };

  const {chromium} = createRequire(import.meta.url)(process.env.KSW_PLAYWRIGHT_MODULE || "playwright");
  const browser = await chromium.launch({headless:true, executablePath:process.env.KSW_CHROMIUM,
    args:["--disable-background-networking","--disable-sync","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const withContext = async (width, isAdmin, run) => {
    const mobile = width < 500;
    const ctx = await browser.newContext({viewport:{width,height:mobile ? 812 : 900}, hasTouch:mobile,
      isMobile:mobile, serviceWorkers:"block"});
    try {
      await ctx.route("**/*", r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
      await ctx.routeWebSocket("**/*", ws => ws.close());
      if (isAdmin) await ctx.addCookies([{name:"ksw-admin-session",value:admin.slice(admin.indexOf("=")+1),url:base,httpOnly:true}]);
      await run(ctx);
    } finally { await ctx.close(); }
  };
  try {
    // Run this variant in a second fresh clone/stack, never altering the primary cutover proof.
    const reenabled = process.env.KSW_MEMBER_BROWSER_REENABLED === "1";
    if (!reenabled) mkdirSync(out,{recursive:true});
    await withContext(1440,true,async ctx => {
      const page = await ctx.newPage();
      await page.goto(base + "/admin/members");
      await page.getByRole("link", named("สิทธิ์เข้าใช้งานสมาชิก")).click();
      await page.waitForURL(base + registry);
      await shown(page,old,"none",legacyMember);
      assert.equal(await button(row(page,old),names.cancel).count(),0,"incomplete legacy history is not a cancellation candidate");
      if (reenabled) {
        const enable = await open(page,"enable",old);
        await choose(enable,"finance"); await save(page,enable);
        await shown(page,old,"finance",legacyMember);
      }
      let d = await open(page,"edit",old,"keyboard");
      assert.equal(await d.getByRole("textbox",named("บุคคล")).inputValue(), "Legacy fixture");
      await email(d).fill(replacement);
      assert.equal(await level(d).inputValue(), "none");
      assert.deepEqual(await level(d).getByRole("option").allTextContents(), Object.values(levels));
      await choose(d,"member");
      await verified(d).check();

      // Hold the real Next action unchanged and attempt a second submit while the first is pending.
      let release, posts = 0;
      const held = new Promise(resolve => { release = resolve; });
      const gate = async r => {
        if (r.request().method() === "POST") { posts++; await held; }
        await r.fallback();
      };
      await page.route(base + registry,gate);
      try {
        await button(d,"บันทึก").press("Enter");
        await until(() => posts === 1, "one real editor save in flight");
        const pending = button(d,"กำลังบันทึก…");
        await pending.waitFor();
        assert.ok(await pending.isDisabled());
        await d.getByRole("status").filter({hasText:"กำลังบันทึก…"}).waitFor();
        assert.ok(await d.locator('form[aria-busy=true]').isVisible());
        if (!reenabled) await evidence(page,"desktop-legacy-pending.png",d);
        await page.keyboard.press("Escape");
        assert.ok(await d.isVisible());
        await d.locator("form").evaluate(form => form.requestSubmit());
        state(old,reenabled ? "finance" : "none",legacyMember);
        release();
        await succeeded(page,d);
        await shown(page,replacement,"member",legacyMember);
        await page.waitForLoadState("networkidle");
        assert.equal(posts,1,"one Admin save; duplicate submit did not queue another action");
      } finally { release(); await page.unroute(base + registry,gate); }
      assert.equal(await row(page,old).count(),0);
      assert.equal(sql(`select count(*) from club_access_grants g join club_access_grants n on n.id=g.replacement_id
        where g.email='${old}' and g.retired_at is not null and g.retirement_basis='legacy_member_reverified'
        and g.retired_member_id='${legacyMember}' and g.retired_auth_id='${oldId}' and g.member_id is null
        and not g.login_enabled and not g.finance_read and n.email='${replacement}' and n.user_id<>'${oldId}'`),"1");
      assert.equal(sql(`select count(*) from ksw_access.eligible where user_id='${oldId}' or email='${old}'`),"0");
      if (!reenabled) await evidence(page,"desktop-legacy-saved.png");
      await withContext(1440,false,ctx => oldOtpDenied(ctx,base,code));
      assert.equal(sql(`select count(*) from auth.users where id='${oldId}' and email='${old}' and last_sign_in_at is null`),"1");
      if (reenabled) {
        console.log("PASS separately re-enabled upgraded legacy typo: one save, member-only replacement, old identity denied");
        return;
      }

      const create = async (address, target, mode) => {
        const draft = await open(page,"create");
        await draft.getByRole("combobox",named("บุคคล")).selectOption(target);
        await email(draft).fill(address);
        await choose(draft,mode);
        await verified(draft).check();
        await save(page,draft);
      };
      await create(ordinary,member,"member");
      await shown(page,ordinary,"member",member);
      d = await open(page,"edit",ordinary);
      await choose(d,"finance"); await save(page,d);
      await shown(page,ordinary,"finance",member);
      d = await open(page,"disable",ordinary);
      assert.equal(await email(d).count(),0);
      assert.equal(await level(d).count(),0);
      await save(page,d);
      await shown(page,ordinary,"none",member);
      d = await open(page,"enable",ordinary);
      assert.equal(await level(d).inputValue(),"none","opening cannot silently restore Finance");
      await button(d,"บันทึก").click();
      await d.getByRole("alert").waitFor();
      state(ordinary,"none",member);
      await choose(d,"finance"); await save(page,d);
      await shown(page,ordinary,"finance",member);

      d = await open(page,"edit",ordinary);
      assert.equal(await level(d).inputValue(),"finance");
      await email(d).fill(replacement);
      assert.equal(await level(d).inputValue(),"none","changing an active Finance identity clears its level");
      await choose(d,"member"); await verified(d).check();
      await button(d,"บันทึก").click();
      await d.getByRole("alert").filter({hasText:/\S/}).waitFor();
      assert.equal(await email(d).inputValue(),replacement);
      assert.equal(await level(d).inputValue(),"member");
      assert.ok(await verified(d).isChecked());
      state(ordinary,"finance",member);
      state(replacement,"member",legacyMember);
      await evidence(page,"desktop-conflict-retained.png",d);
      await email(d).fill(corrected);
      assert.equal(await level(d).inputValue(),"none");
      assert.equal(await verified(d).isChecked(),false);
      await verified(d).check(); await save(page,d);
      await shown(page,corrected,"none",member);
      assert.equal(await row(page,ordinary).count(),0);
      assert.equal(sql(`select count(*) from ksw_access.eligible where email in ('${ordinary}','${corrected}')`),"0");

      // Simulate an interruption AFTER the old reservation is retired. Retry in the same dialog.
      const retryFrom = "retry-source@example.invalid", retryTo = "retry-destination@example.invalid";
      await create(retryFrom,"viewer","none");
      sql(`create function fixture_interrupt_binding() returns trigger language plpgsql as $$
        begin if new.email='${retryTo}' and new.user_id is not null then raise exception 'fixture'; end if;
        return new; end $$;
        create trigger fixture_interrupt_binding before update on club_access_grants
          for each row execute function fixture_interrupt_binding()`);
      d = await open(page,"edit",retryFrom);
      await email(d).fill(retryTo); await choose(d,"member"); await verified(d).check();
      await button(d,"บันทึก").click();
      await d.getByRole("alert").waitFor();
      assert.equal(await email(d).inputValue(),retryTo);
      assert.equal(await level(d).inputValue(),"member");
      assert.ok(await verified(d).isChecked());
      assert.equal(sql(`select count(*) from ksw_access.eligible where email in ('${retryFrom}','${retryTo}')`),"0");
      sql("drop trigger fixture_interrupt_binding on club_access_grants");
      await button(d,"บันทึกต่อ").click(); await succeeded(page,d);
      await shown(page,retryTo,"member",null);
      assert.equal(await row(page,retryFrom).count(),0);

      // Cancel an ordinary, bound registration created through the editor, before any login.
      await create(canceled,"viewer","member");
      await shown(page,canceled,"member",null);
      d = await open(page,"cancel",canceled);
      await save(page,d);
      await row(page,canceled).waitFor({state:"hidden"});
      assert.equal(sql(`select count(*) from club_access_grants where email='${canceled}' and retired_at is not null
        and retirement_basis='unused' and not login_enabled and not finance_read`),"1");
      // A reservation that never reached provider binding is also eligible for cancellation.
      sql(`insert into club_access_grants(email) values('${unbound}')`);
      await page.reload();
      await shown(page,unbound,"none",null);
      await save(page,await open(page,"cancel",unbound));
      await row(page,unbound).waitFor({state:"hidden"});
      assert.equal(sql(`select count(*) from club_access_grants where email='${unbound}' and retired_at is not null
        and retirement_basis='unused' and retired_auth_id is null`),"1");
      console.log("PASS desktop Admin: upgraded legacy typo in one save, old OTP denied, normal new/edit, levels, disable/enable, active typo, error retention, unused bound and unbound cancellation");
    });
    if (reenabled) return;
    for (const width of [375,320]) await withContext(width,true,async ctx => {
      const page = await ctx.newPage();
      await page.goto(base + registry);
      const trigger = button(row(page,corrected),names.edit);
      const d = await open(page,"edit",corrected,"touch");
      await fits(page,d);
      const field = email(d);
      await field.tap(); await field.press("Tab");
      assert.ok(await level(d).evaluate(el => document.activeElement === el),"email to level by keyboard");
      await page.keyboard.press("End");
      assert.equal(await level(d).inputValue(),"finance");
      if (width === 375) {
        await choose(d,"member");
        await button(d,"บันทึก").tap();
        await succeeded(page,d);
      } else {
        await evidence(page,"mobile-320-open-editor.png",d);
        await page.keyboard.press("Escape");
        await d.waitFor({state:"hidden"});
        assert.ok(await trigger.evaluate(el => document.activeElement === el),"focus returns to opener");
      }
      await fits(page);
      await shown(page,corrected,"member",member);
      console.log("PASS mobile Admin",width,width === 375 ? "touch save, keyboard and overflow" : "keyboard dismiss, focus return, overflow and unchanged rights");
    });
  } finally { await browser.close(); }
}
