// Executes the real actions against a strictly in-memory adapter. No credentials/network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import {adminCopy} from "./lib/football-rating-test-support.mjs";
import * as icons from "lucide-react";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(resolve(root, path), "utf8");
const members = await import(new URL("../src/lib/club-members.ts", import.meta.url).href);
const actionsPath = "src/app/admin/members/actions.ts";
const adminPath = "src/app/admin/members/page.tsx";
const editorPath = "src/app/admin/members/member-editor.tsx";
const filterPanel = await import("../src/lib/filter-panel.ts");
const register = await import("../src/app/admin/members/member-register.ts");
const registrationPath = "src/app/admin/members/registration/page.tsx";
const lineupClientPath = "src/app/lineup-builder/lineup-builder-client.tsx";
const id = "c522634a-8515-4bfe-a45d-bf37a7416a99";
const staged = { ...members.parseMemberPayload({ nickname: "โก้", membership_type: "extraordinary", club_role: "staff", is_active: false, lineup_enabled: false, photo_url: "/images/staff/staff-04.png" }).payload, id, created_at: "2026-09-06", updated_at: null };

function loadModule(path, imports) {
  const { outputText } = ts.transpileModule(read(path), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
  const loaded = { exports: {} };
  const requireMock = (name) => {
    assert.ok(Object.hasOwn(imports, name), `Unmocked import blocked: ${name}`);
    return imports[name];
  };
  new Function("require", "module", "exports", outputText)(requireMock, loaded, loaded.exports);
  return loaded.exports;
}

// Exercise the actual local event/cleanup functions without mounting UI or calling actions.
function localCallback(path, predicate, bindings) {
  const source = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let found;
  function visit(node) {
    if (!found && predicate(node, source)) found = node;
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(found, `Callback not found in ${path}`);
  const expression = ts.isCallExpression(found) ? found.arguments[0] : found;
  const { outputText } = ts.transpileModule(`const callback = ${expression.getText(source)};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  return new Function(...Object.keys(bindings), `${outputText}\nreturn callback;`)(...Object.values(bindings));
}

const namedFunction = (name) => (node) => ts.isFunctionDeclaration(node) && node.name?.text === name;

function photoHarness() {
  const liveUrls = new Set();
  const revoked = [];
  let sequence = 0;
  let selection = null;
  const bindings = {
    URL: {
      createObjectURL() { const url = `blob:test-${++sequence}`; liveUrls.add(url); return url; },
      revokeObjectURL(url) { assert.ok(liveUrls.delete(url), "URL must be released once"); revoked.push(url); },
    },
    photoPreviewUrlRef: { current: null },
    setPhotoSelection: (next) => { selection = next; },
  };
  const select = localCallback(editorPath, namedFunction("selectPhotoFile"), bindings);
  const setupCleanup = localCallback(editorPath, (node, source) => ts.isCallExpression(node)
    && node.expression.getText(source) === "useEffect"
    && node.arguments[0].getText(source).includes("photoPreviewUrlRef"), bindings);
  return { select, cleanup: setupCleanup(), liveUrls, revoked, current: () => selection };
}

test("photo selection keeps file/URL atomic and releases replacements even before another render", () => {
  const harness = photoHarness();
  const first = { name: "first.png" };
  const second = { name: "second.png" };
  harness.select(first);
  assert.deepEqual(harness.current(), { file: first, previewUrl: "blob:test-1" });
  harness.select(second);
  assert.deepEqual(harness.current(), { file: second, previewUrl: "blob:test-2" });
  assert.deepEqual([...harness.liveUrls], ["blob:test-2"]);
  assert.deepEqual(harness.revoked, ["blob:test-1"]);
  harness.select(null);
  assert.equal(harness.current(), null);
  assert.equal(harness.liveUrls.size, 0);
  harness.select(null);
  harness.cleanup();
  assert.deepEqual(harness.revoked, ["blob:test-1", "blob:test-2"]);
});

test("photo unmount cleanup releases the current URL and is safe to repeat", () => {
  const harness = photoHarness();
  // Initial Strict Mode effect cleanup has no resource and does not change state.
  harness.cleanup();
  harness.select({ name: "new.png" });
  harness.cleanup();
  harness.cleanup();
  assert.equal(harness.liveUrls.size, 0);
  assert.deepEqual(harness.revoked, ["blob:test-1"]);
});

test("cancel/edit/save/remove/invalid photo paths all clear selection through the event handler", () => {
  const source = read(editorPath);
  assert.doesNotMatch(source, /setPhotoFile|setPhotoPreview/);
  assert.match(source, /photoFile = photoSelection\?\.file \?\? null/);
  assert.match(source, /photoPreview = photoSelection\?\.previewUrl \?\? ""/);
  assert.match(source, /onRemoved\(\)/);
  assert.match(source, /selectPhotoFile\(file\)/);
});

test("role guide and search reset on opening or switching slots, never on a drag click", () => {
  for (const [active, next, suppressed, detail, expectedPosition, reset] of [
    [null, 0, false, 1, 0, true], [0, 1, false, 1, 1, true],
    [1, 1, false, 1, 1, false], [0, 1, true, 1, 0, false], [0, 1, true, 0, 1, true],
  ]) {
    let expanded = true, search = "query", position = active;
    const pickerOpener = { current: null };
    const openPositionPicker = localCallback(lineupClientPath, namedFunction("openPositionPicker"), {
      activePickerPosition: active, pickerOpener,
      setSearch: value => { search = value; },
      setMobileRoleGuideExpanded: value => { expanded = value; },
      setActivePickerPosition: value => { position = value; },
    });
    const click = localCallback(lineupClientPath, (node, source) =>
      ts.isArrowFunction(node) && node.parent.parent?.name?.getText(source) === "onClick"
      && node.getText(source).includes("suppressPointerClick.current"), {
      openPositionPicker, index: next, member: null, suppressPointerClick: {current: suppressed},
      ratingUI: {dismiss() {}},
    });
    click({detail});
    assert.equal(expanded, !reset);
    assert.equal(search, reset ? "" : "query");
    assert.equal(position, expectedPosition);
    assert.deepEqual(pickerOpener.current, suppressed && detail ? null : {index:next, fromList:false});
  }
  const source = read(lineupClientPath);
  assert.equal((source.match(/setMobileRoleGuideExpanded\(false\)/g) ?? []).length, 1);
  assert.doesNotMatch(source, /document\.addEventListener\("mousedown", closeOnOutsideClick\)/);
  assert.doesNotMatch(source, /eslint-disable/);
});

function actionHarness(seed = [staged], options = {}) {
  const rows = structuredClone(seed);
  const calls = [];
  const refreshed = [];
  let authorized = false;
  const client = {
    from(table) {
      assert.equal(authorized, true);
      assert.equal(table, "club_members");
      let patch;
      let target;
      const query = {
        select(columns) { calls.push(["select", columns]); return query; },
        order(column, order) { calls.push(["order", column, order]); return query; },
        range(from,to) {
          const size=options.limit??(to-from+1);
          const count=options.drift && from ? rows.length+1 : rows.length;
          calls.push(["range",from,to]);
          return Promise.resolve({ data:structuredClone(rows.slice(from,from+size)), count, error:null });
        },
        insert(payload) { calls.push(["insert", payload]); rows.push({ ...payload, id: "test-created-id" }); return Promise.resolve({ error: null }); },
        update(payload) { patch = payload; calls.push(["update", payload]); return query; },
        eq(column, value) { assert.equal(column, "id"); target = value; return query; },
        maybeSingle() {
          if (options.writeError) return Promise.resolve({ error: { message: "Write rejected" }, data: null });
          const row = rows.find((member) => member.id === target);
          if (row && patch) Object.assign(row, patch);
          return Promise.resolve({ data: row ? { id: row.id } : null, error: null });
        },
      };
      return query;
    },
  };
  const actions = loadModule(actionsPath, {
    sharp: () => { throw new Error("Lifecycle must not process photos"); },
    "next/cache": { revalidatePath: (path) => refreshed.push(path) },
    "@/lib/club-members": members,
    "@/lib/admin-server-auth": { requireAdminSession: async () => { if (options.deny) throw new Error("Unauthorized"); authorized = true; } },
    "@/lib/supabase-admin": { getSupabaseAdmin: () => { assert.equal(authorized, true); return client; } },
  });
  return { actions, rows, calls, refreshed };
}

// Render the real page and dispatch its callbacks with local state and in-memory actions only.
function adminPresentationHarness(seed) {
  const backend = actionHarness(seed);
  const states = [];
  let cursor = 0;
  const page = loadModule(adminPath, {
    "@/i18n/admin-client": {useCopy:()=>adminCopy},
    "react/jsx-runtime": jsxRuntime,
    react: { ...React, useCallback: fn=>fn,
      useState(initial) {
        const index = cursor++;
        if (!Object.hasOwn(states, index)) states[index] = index === 0 ? false : Array.isArray(initial) ? structuredClone(seed) : typeof initial === "function" ? initial() : initial;
        return [states[index], (value) => { states[index] = typeof value === "function" ? value(states[index]) : value; }];
      },
      useEffect() {}, useMemo: (derive) => derive(), useRef: (current) => ({ current }),
    },
    "next/link": ({ children, ...props }) => React.createElement("a", props, children),
    "lucide-react": icons,
    "@/lib/club-members": members,
    "./actions": backend.actions,
    "./lineup-actions": {listRegisterMembers:backend.actions.listMembers},
    "./lineup-switch": {LineupSwitch:()=>null},
    "@/lib/filter-panel": filterPanel,
    "./member-presentation": {MemberChip:()=>null,MemberAges:()=>null}, "./members.css": {}, "./member-editor": {}, "./member-register": register,
    "./member-profile": {MemberAvatar: () => null}, "./export-dialog": { ExportDialog: () => null },
    "@/components/admin-page-heading": {AdminPageHeading: ({children})=>React.createElement("header",null,children)},
    "./rating-actions": { listMemberFootballRatings: async () => ({ ok: true, ratings: {} }) },
    "@/components/admin-member-rating-modal": { AdminMemberRatingModal: () => null },
  });
  function render() {
    cursor = 0;
    const tree = page.default();
    const nodes = [];
    function visit(node) {
      if (Array.isArray(node)) node.forEach(visit);
      else if (React.isValidElement(node)) { nodes.push(node); visit(node.props.children); }
    }
    visit(tree);
    return { html: renderToStaticMarkup(tree), nodes };
  }
  return { ...backend, render };
}

test("Admin defaults to current members; tabs separate rows/counts and filters keep base totals", () => {
  const current = { ...staged, id: "current", nickname: "current-only", is_active: true, membership_type: "ordinary", club_role: "coach" };
  const harness = adminPresentationHarness([staged, current]);
  let rendered = harness.render();
  assert.match(rendered.html, /สมาชิกปัจจุบัน 1 คน/);
  assert.ok(rendered.nodes.some(n=>n.props.id==="member-tab-active" && n.props["aria-selected"]));
  assert.equal(rendered.nodes.filter((node) => node.type === "li").length, 1);
  assert.ok(rendered.nodes.some((node) => node.key === current.id));
  assert.ok(!rendered.nodes.some((node) => node.key === staged.id));
  rendered.nodes.find((node) => node.props.role === "tab" && node.props.id === "member-tab-inactive").props.onClick();
  rendered = harness.render();
  assert.match(rendered.html, /รายชื่อที่ไม่ใช้งาน 1 รายการ/);
  assert.ok(rendered.nodes.some((node) => node.key === staged.id));
  assert.ok(!rendered.nodes.some((node) => node.key === current.id));
  const typeSelect = rendered.nodes.find((node) => node.type === "select" && node.props.children?.[0]?.props?.children === "ทุกประเภท");
  typeSelect.props.onChange({ target: { value: "ordinary" } });
  rendered = harness.render();
  assert.match(rendered.html, /แสดง 0 จาก 1 รายการ/);
  assert.match(rendered.html, /ไม่พบรายชื่อที่ไม่ใช้งาน/);
  assert.equal(rendered.nodes.filter((node) => node.props.role === "tab").length, 2);
  assert.equal(harness.calls.length, 0);
});

test("Admin lifecycle callback reloads rows, moves records between tabs and updates public counts", async () => {
  const original = { ...staged, is_active: true, lineup_enabled: true };
  const harness = adminPresentationHarness([original]);
  const previousWindow = globalThis.window;
  let confirmations = 0;
  globalThis.window = { confirm: () => { confirmations++; return true; } };
  try {
    let rendered = harness.render();
    rendered.nodes.find((node) => node.type === "button" && String(node.props.onClick).includes("changeMemberStatus")).props.onClick();
    await new Promise((resolve) => setImmediate(resolve));
    rendered = harness.render();
    assert.equal(confirmations, 1);
    assert.match(rendered.html, /สมาชิกปัจจุบัน 0 คน/);
    assert.equal(rendered.nodes.some((node) => node.key === staged.id), false);
    assert.deepEqual(harness.rows, [{ ...original, is_active: false }]);
    assert.equal(members.getCurrentMemberCounts(harness.rows).total, 0);
    rendered.nodes.find((node) => node.props.id === "member-tab-inactive").props.onClick();
    rendered = harness.render();
    assert.match(rendered.html, /รายชื่อที่ไม่ใช้งาน 1 รายการ/);
    rendered.nodes.find((node) => node.type === "button" && String(node.props.onClick).includes("changeMemberStatus")).props.onClick();
    await new Promise((resolve) => setImmediate(resolve));
    rendered = harness.render();
    assert.match(rendered.html, /รายชื่อที่ไม่ใช้งาน 0 รายการ/);
    assert.deepEqual(harness.rows, [original]);
    assert.equal(members.getCurrentMemberCounts(harness.rows).total, 1);
    assert.equal(confirmations, 1);
    assert.ok(harness.refreshed.includes("/team"));
    assert.equal(harness.calls.filter(([name]) => name === "range").length, 2);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test("Admin status tabs support arrow/Home/End navigation with connected panel and focus", () => {
  const harness = adminPresentationHarness([staged]);
  const previousDocument = globalThis.document;
  let focused;
  globalThis.document = { getElementById: (id) => ({ focus: () => { focused = id; } }) };
  try {
    for (const [key, expected] of [["ArrowRight", "inactive"], ["ArrowRight", "active"], ["ArrowLeft", "inactive"], ["Home", "active"], ["End", "inactive"]]) {
      let prevented = false;
      const before = harness.render();
      const selected = before.nodes.find((node) => node.props.role === "tab" && node.props["aria-selected"]);
      selected.props.onKeyDown({ key, preventDefault: () => { prevented = true; } });
      assert.equal(prevented, true);
      assert.equal(focused, `member-tab-${expected}`);
      const after = harness.render();
      const tab = after.nodes.find((node) => node.props.role === "tab" && node.props["aria-selected"]);
      const panel = after.nodes.find((node) => node.props.role === "tabpanel");
      assert.equal(tab.props.id, focused);
      assert.equal(tab.props.tabIndex, 0);
      assert.equal(tab.props["aria-controls"], panel.props.id);
      assert.equal(panel.props["aria-labelledby"], focused);
    }
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test("real list action selects classification, includes inactive Staff and keeps original order contract", async () => {
  const { actions, rows, calls } = actionHarness();
  const result = await actions.listMembers();
  assert.deepEqual(result.members, rows);
  assert.equal(result.members[0].is_active, false);
  assert.match(calls[0][1], /membership_type, club_role/);
  assert.deepEqual(calls[1], ["order", "created_at", { ascending: false }]);
  assert.equal(calls.some(([name]) => name === "update" || name === "insert"), false);
});

test("register combines capped reads and refuses incomplete or drifting pages",async()=>{
  const rows=Array.from({length:5},(_,i)=>({...staged,id:String(i)}));
  const ok=actionHarness(rows,{limit:2});
  assert.deepEqual((await ok.actions.listMembers()).members,rows);
  assert.deepEqual(ok.calls.filter(([op])=>op==="range").map(([,start])=>start),[0,2,4]);
  for(const options of [{limit:0},{limit:2,drift:true}]) assert.deepEqual(await actionHarness(rows,options).actions.listMembers(),{ok:false});
});

test("lineup writes require Admin and an exact fresh readback before revalidation",async()=>{
  let allowed=false,reply=null,request;
  const refreshed=[];
  const db={rpc:(name,args)=>{
    assert.equal(name,"club_set_lineup_preference");request=args;
    return {maybeSingle:async()=>reply};
  }};
  const client={getSupabaseAdmin:()=>db};
  const prefs=loadModule("src/lib/lineup-preferences.ts",{
    "server-only":{},"./club-members":members,"./supabase-admin":client,
  });
  const {saveLineupPreference}=loadModule("src/app/admin/members/lineup-actions.ts",{
    "@/lib/admin-server-auth":{requireAdminSession:async()=>{if(!allowed)throw Error("Denied");}},
    "@/lib/supabase-admin":client,"@/lib/club-members":members,"@/lib/lineup-preferences":prefs,
    "next/cache":{revalidatePath:path=>refreshed.push(path)},"./actions":{},
  });
  const revision="abf2c2f7-e035-47d9-b7e1-b9aa8ae1166a";
  const run=()=>saveLineupPreference(id,false,revision);
  await assert.rejects(run,/Denied/);
  allowed=true;
  for(const args of [[id,"false",null],["bad",true,null],[id,true],[id,true,{}]])
    assert.equal((await saveLineupPreference(...args)).ok,false);
  assert.equal(request,undefined);
  const good={member_id:id,enabled:false,revision:"af253124-d3ab-48dc-905b-2ac997a3f002"};
  for(reply of [{error:{},data:good},{data:null},{data:{...good,revision}},{data:{...good,revision:null}},
    {data:{...good,member_id:revision}},{data:{...good,enabled:true}},{data:[good,good]}]){
    assert.equal((await run()).ok,false);
  }
  assert.deepEqual(refreshed,[]);
  reply={data:good};
  assert.deepEqual(await run(),{ok:true,enabled:false,revision:good.revision});
  assert.deepEqual(request,{p_member_id:id,p_enabled:false,p_expected_revision:revision});
  assert.deepEqual(refreshed,["/admin/members","/lineup-builder"]);
});

test("real create/update actions reject invalid classification and flags before database access", async () => {
  for (const change of [{ membership_type: "ORDINARY" }, { membership_type: null }, { club_role: "admin" }, { club_role: ["coach"] }, { is_active: "false" }, { lineup_enabled: 1 }]) {
    const harness = actionHarness();
    for (const operation of [() => harness.actions.createMember({ ...staged, ...change }), () => harness.actions.updateMember(id, { ...staged, ...change })]) {
      assert.equal((await operation()).ok, false);
    }
    assert.deepEqual(harness.calls, []);
  }
});

test("real create supports ordinary/extraordinary coach without mandatory personal information", async () => {
  for (const membership_type of ["ordinary", "extraordinary"]) {
    const harness = actionHarness([]);
    const result = await harness.actions.createMember({ ...staged, membership_type, club_role: "coach", id: "ignored-client-id" });
    assert.equal(result.ok, true);
    assert.equal(harness.rows[0].club_role, "coach");
    assert.equal(harness.rows[0].membership_type, membership_type);
    assert.equal(harness.rows[0].lawyer_license_no, null);
    assert.equal(harness.calls[0][1].id, undefined);
  }
});

test("editing staged Staff preserves inactive/lineup flags, ID and membership type", async () => {
  const harness = actionHarness();
  assert.equal((await harness.actions.updateMember(id, { ...staged, nickname: "edited nickname" })).ok, true);
  assert.deepEqual(harness.rows[0], { ...staged, nickname: "edited nickname" });
  assert.equal(Object.hasOwn(harness.calls.find(([op])=>op==="update")[1],"lineup_enabled"),false);
});

test("real deactivate/reactivate actions preserve record, photo and independent lineup setting", async () => {
  for (const lineup_enabled of [true, false]) {
    const original = { ...staged, is_active: true, lineup_enabled };
    const harness = actionHarness([original]);
    assert.equal((await harness.actions.setMemberActive(id, false)).ok, true);
    assert.deepEqual(harness.rows, [{ ...original, is_active: false }]);
    assert.equal((await harness.actions.setMemberActive(id, true)).ok, true);
    assert.deepEqual(harness.rows, [original]);
    assert.deepEqual(harness.calls.filter(([name]) => name === "update").map(([, patch]) => patch), [{ is_active: false }, { is_active: true }]);
    assert.deepEqual(new Set(harness.refreshed), new Set(["/admin/members", "/team", "/lineup-builder"]));
  }
});

test("every member mutation/list requires Admin; hard-delete action is absent", async () => {
  const { actions, calls } = actionHarness([], { deny: true });
  for (const operation of [() => actions.listMembers(), () => actions.createMember(staged), () => actions.updateMember(id, staged), () => actions.setMemberActive(id, false)]) await assert.rejects(operation, /Unauthorized/);
  assert.deepEqual(calls, []);
  assert.equal(actions.deleteMemberById, undefined);
  assert.doesNotMatch(read(actionsPath), /\.delete\(/);
  assert.doesNotMatch(read(adminPath), /deleteMemberById|deleteMember\(/);
});

test("status action rejects invalid input and reports missing rows without false success", async () => {
  const harness = actionHarness([]);
  for (const [memberId, active] of [["", false], [id, "false"], [id, null], [id, 1]]) assert.equal((await harness.actions.setMemberActive(memberId, active)).ok, false);
  assert.deepEqual(harness.calls, []);
  assert.match((await harness.actions.setMemberActive(id, false)).error, /Member not found/);
  assert.deepEqual(harness.refreshed, []);
});

test("write errors do not refresh or report success", async () => {
  const harness = actionHarness([staged], { writeError: true });
  const result = await harness.actions.setMemberActive(id, true);
  assert.equal(result.ok, false);
  assert.deepEqual(harness.rows, [staged]);
  assert.deepEqual(harness.refreshed, []);
});

test("UI defaults and edit mappings preserve separate type/role/active/lineup values", () => {
  const source = read(adminPath) + read(editorPath);
  for (const entry of ["membershipType: defaultMemberClassification.membership_type", "clubRole: defaultMemberClassification.club_role", "membershipType: member.membership_type", "clubRole: member.club_role", "isActive: member.is_active", "lineupEnabled: member.lineup_enabled", "membership_type: form.membershipType", "club_role: form.clubRole"]) assert.ok(source.includes(entry));
  assert.match(source, /useState<MemberStatusTab>\("active"\)/);
  assert.doesNotMatch(source, /activeStatus|สถานะสมาชิก|members\.length\} members/);
  assert.match(source, /getMemberListView\(members,statusTab,filters\)/);
  assert.match(source, /compareMembers\(a,b,sortBy,asOf\)/);
  assert.match(source, /existing\?\.is_active && !form\.isActive && !window\.confirm/);
  assert.match(source, /member\.is_active && !window\.confirm/);
  assert.match(source, /if \(mutationInFlight\.current \|\| lineupControl\.pending \|\| unavailable\) return/);
});

test("Admin, CSV and Lineup share names and the guarded bookmark has no old table", () => {
  for (const path of [adminPath, "src/app/admin/members/register-export.ts", "src/app/lineup-builder/lineup-builder-client.tsx"]) {
    const source = read(path);
    assert.match(source, /getMemberDisplayName/);
    assert.doesNotMatch(source, /function (?:publicMemberName|formatPublicLawyerName)/);
  }
  const registration = read(registrationPath);
  assert.match(registration, /await requireAdminSession\(\);\s+redirect\("\/admin\/members"\)/);
  assert.doesNotMatch(registration, /listMembers|<table|useState|exportCsv/);
  for(const file of [adminPath,actionsPath,"src/components/admin-modules.ts"]) {
    assert(!read(file).includes("/admin/members/registration"));
  }
});

test("Lineup only adds the already-public membership_type column; eligibility stays active && lineup", () => {
  const query = read("src/app/lineup-builder/page.tsx");
  assert.match(query, /"id, nickname, photo_url, shirt_number, birth_year_be, is_active, lineup_enabled, membership_type"/);
  assert.match(query, /\.eq\("is_active", true\)/);
  assert.doesNotMatch(query, /\.eq\("lineup_enabled"/);
  assert.match(query, /resolveLineup\(roster.members\)/);
  assert.match(query, /member => member\.is_active && member\.lineup_enabled/);
  assert.doesNotMatch(query, /\.eq\("(?:membership_type|club_role)"/);
});
test("private profile reads require Admin and only query one member plus the current registry",async()=>{
  let admin=false, enabled=true, registry=[], failure=false, calls=[];
  const db={
    from(name){assert.equal(name,"club_members");return {select(cols){assert.equal(cols,"contact_email,jersey_name");return {eq(key,value){assert.equal(key,"id");assert.equal(value,id);return {maybeSingle:()=>({data:{jersey_name:"A.SAMPLE",contact_email:null}})};}};}};},
    rpc(name){assert.equal(name,"club_access_admin_list");return {select(cols){assert.equal(cols,"member_id,email,status");return {eq(key,value){assert.equal(key,"member_id");assert.equal(value,id);return {limit(n){assert.equal(n,2);return {data:registry,error:failure};}};}};}};},
  };
  const {readMemberDetail}=loadModule("src/app/admin/members/member-detail-actions.ts",{
    "@/lib/admin-server-auth":{requireAdminSession:async()=>{if(!admin)throw Error("Unauthorized");}},
    "@/lib/member-access":{memberAccessEnabled:()=>enabled},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>{calls.push("db");return db;}},
    "@/lib/club-members":members,
  });
  await assert.rejects(readMemberDetail(id),/Unauthorized/);assert.equal(calls.length,0);admin=true;
  assert.equal((await readMemberDetail("invalid")).login.status,"unavailable");assert.equal(calls.length,0);
  assert.equal((await readMemberDetail(id)).login.status,"notLinked");
  registry=[{member_id:id,email:"login@example.test",status:"eligible"}];assert.deepEqual((await readMemberDetail(id)).login,{status:"linked",email:"login@example.test"});
  registry.push(registry[0]);assert.equal((await readMemberDetail(id)).login.status,"unavailable");
  registry=[{member_id:"other",email:"unused@example.test"}];assert.equal((await readMemberDetail(id)).login.status,"unavailable");
  registry=[{member_id:id,email:"hidden@example.test",status:"identity_unavailable"}];
  assert.deepEqual((await readMemberDetail(id)).login,{status:"unavailable"});
  registry=[{member_id:id,email:"inactive@example.test",status:"inactive"}];
  assert.deepEqual((await readMemberDetail(id)).login,{status:"unavailable"});
  registry=[];failure=true;assert.equal((await readMemberDetail(id)).login.status,"unavailable");
  enabled=false;assert.equal((await readMemberDetail(id)).login.status,"unavailable");
});
test("real Admin creates, updates, preserves omitted private fields and clears explicitly",async()=>{
  const h=actionHarness([staged]);
  const input={...staged,contact_email:" contact@example.test ",jersey_name:"a.sample"};
  assert((await h.actions.createMember(input)).ok);
  assert.equal(h.rows.at(-1).jersey_name,"A.SAMPLE");assert.equal(h.rows.at(-1).contact_email,"contact@example.test");
  assert((await h.actions.updateMember(id,input)).ok);
  assert((await h.actions.updateMember(id,{...staged,nickname:"New"})).ok);
  const row=h.rows.find(r=>r.id===id);
  assert.equal(row.contact_email,"contact@example.test");assert.equal(row.jersey_name,"A.SAMPLE");
  assert(!(await h.actions.updateMember(id,{...staged,jersey_name:"X".repeat(41)})).ok);
  assert((await h.actions.updateMember(id,{...staged,contact_email:"",jersey_name:null})).ok);
  assert.equal(h.rows.find(r=>r.id===id).jersey_name,null);assert.equal(h.rows.find(r=>r.id===id).contact_email,null);
});

const csv = loadModule("src/app/admin/members/register-export.ts", {
  "@/lib/club-members": members, "./member-register": register,
  "@/app/lineup-builder/tactical-age": await import("../src/app/lineup-builder/tactical-age.ts"),
});
test("Excel CSV keeps the standard eight and original 18 fields, BOM, CRLF and quoted Thai",()=>{
  const {registerCsv,columns,standard}=csv;
  const day=new Date("2026-12-31T16:59:59.999Z");
  assert.deepEqual(standard,["number","fullName","lawyerLicenseNo","birthDate","displayAge","shirtNo","nickname","phone"]);
  assert.equal(new Set(columns.map(([k])=>k)).size,23);
  const row={...staged,nickname:'ฟ้า, "สวย"\nทดสอบ',birth_day:2,birth_month:1,birth_year_be:2540,shirt_number:0};
  const render=(selected,now=day)=>registerCsv([row],selected,now,k=>k);
  assert.match(render(standard),/^\uFEFF"No\.","Full Name","Lawyer License No\.","Birth Date \(B\.E\.\)","mr.annual","Shirt No\.","Nickname","Phone"\r\n/);
  assert(render(standard).includes('"02/01/2540","29","-","ฟ้า, ""สวย""\nทดสอบ"'));
  assert(render(["exactAge","displayAge"],new Date("2026-12-31T17:00:00Z")).endsWith('"29","30"'));
  assert.equal(register.registerDay(day),"2026-12-31");
  assert.equal(register.registerDay(new Date(+day+1)),"2027-01-01");
  assert.equal(register.matchesRosterSearch({...row,first_name:null,last_name:null},"0","ฟ้า"),false);
  assert.equal(register.birthFields({...row,birth_day:31,birth_month:2},day).attained,null);
  assert.equal(register.birthFields({...row,birth_year_be:2570},day).annual,null);
  const partial=register.birthFields({...row,birth_day:null},day);
  assert.deepEqual([partial.month,partial.day,partial.annual,partial.attained],[1,null,29,null]);
  assert.throws(()=>render([]));
  const fields=columns.slice(0,18).map(([key])=>key);
  assert.deepEqual(fields,["number","fullName","firstName","lastName","lawyerLicenseNo","birthDate","birthDay",
    "birthMonth","birthYearBe","exactAge","displayAge","shirtNo","nickname","publicDisplay","phone","status","membershipType","clubRole"]);
  const all=registerCsv([{...row,jersey_name:"HIDDEN",contact_email:"PRIVATE"}],fields,day,k=>k);
  assert.doesNotMatch(all,/HIDDEN|PRIVATE/);
  assert(all.includes('"Inactive","extraordinary","staff"'));
});
test("spreadsheet expressions, separators, line breaks and leading controls stay in one text cell",()=>{
  for(const value of ["=1+1","+1","-1","@test","  =2","\ttext","\rabc","\n12","\u200b=3","  ＋2",'=CONCAT("a","b")']) {
    const rendered=csv.registerCsv([{...staged,nickname:value}],["nickname"],new Date(),k=>k);
    assert.equal(rendered,'\uFEFF"Nickname"\r\n"'+String.fromCharCode(39)+value.replaceAll('"','""')+'"');
  }
});
