import assert from "node:assert/strict";
import {createRequire} from "node:module";
import test from "node:test";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import * as icons from "lucide-react";
import {loadRatingModule as load} from "../lib/football-rating-test-support.mjs";

// Isolated DOM; no browser profile, cookies, network or hosted account. jsdom
// can be supplied as an external test tool, like the existing browser fixture.
test("Admin edits a previously used address: one modal, one attestation, one save",async()=>{
  const {JSDOM}=createRequire(import.meta.url)(process.env.KSW_TEST_DOM_MODULE || "jsdom");
  const dom=new JSDOM('<main id="app"></main>',{url:"http://localhost/"});
  const w=dom.window, previous=new Map();
  for(const [name,value] of Object.entries({window:w,document:w.document,FormData:w.FormData,
    IS_REACT_ACT_ENVIRONMENT:true})){
    previous.set(name,Object.getOwnPropertyDescriptor(globalThis,name));
    Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});
  }
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  let root,finish;
  const calls=[];
  try{
    const {createRoot}=await import("react-dom/client");
    const report=load("src/app/admin/members/access/sign-in.ts",{
      "@/lib/bangkok-date-time":{}, "@/lib/club-members":{},
    });
    const {AccessEditor}=load("src/app/admin/members/access/access-editor.tsx",{
      react:React,"react/jsx-runtime":jsx,"lucide-react":icons,
      "@/lib/club-members":{getMemberDisplayName:assert.fail},
      "./sign-in":report, "./sign-in-overview":{SignInOverview:()=>null,SignInStatus:()=>null},
      "./intake-inbox":{IntakeInbox:assert.fail},"./intake-actions":{enrollFromIntake:assert.fail},
      "./actions":{cancelAccess:assert.fail,saveAccess:form=>{
        calls.push(Object.fromEntries(form)); return new Promise(resolve=>{finish=resolve;});
      }},
    });
    const g={id:"source",revision:"rev",member_id:"person",email:"old@example.invalid",
      status:"eligible",login_enabled:true,finance_read:true,signIn:{kind:"unknown"}};
    root=createRoot(w.document.querySelector("main"));
    await React.act(()=>root.render(React.createElement(AccessEditor,{rows:[g],asOf:new Date().toISOString(),
      members:[{id:"person",is_active:true,nickname:"Synthetic member"}]})));
    const button=label=>[...w.document.querySelectorAll("button")].find(b=>b.textContent===label);
    await React.act(()=>button("แก้ไข").click());
    const dialog=w.document.querySelector("dialog[open]");
    assert.deepEqual([...dialog.querySelectorAll("input[readonly]")].map(el=>el.value),["Synthetic member",g.email]);
    const email=dialog.querySelector("input[type=email]"),level=dialog.querySelector("select");
    await React.act(()=>{
      Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,"value").set.call(email,"new@example.invalid");
      email.dispatchEvent(new w.Event("input",{bubbles:true}));
    });
    assert.equal(level.value,"none","old Finance right not copied");
    assert.match(dialog.textContent,/เซสชันเดิมทุกอุปกรณ์/);
    await React.act(()=>button("บันทึก").click());
    assert.equal(calls.length,0); assert.ok(dialog.querySelector("[role=alert]"));
    await React.act(()=>{level.value="member";level.dispatchEvent(new w.Event("change",{bubbles:true}));});
    await React.act(()=>dialog.querySelector("input[type=checkbox]").click());
    await React.act(()=>button("บันทึก").click());
    const pending=button("กำลังบันทึก…"); assert.ok(pending.disabled);
    pending.click();
    assert.deepEqual(calls,[{id:"source",revision:"rev",email:"new@example.invalid",level:"member",verified:"on"}]);
    await React.act(async()=>{finish({ok:true,message:"บันทึกสิทธิ์ที่เลือกแล้ว"});});
    assert.equal(w.document.querySelector("dialog"),null);
    assert.match(w.document.querySelector("[role=status]").textContent,/บันทึกสิทธิ์ที่เลือกแล้ว/);
  }finally{
    if(root) await React.act(()=>root.unmount());
    dom.window.close();
    for(const [name,descriptor] of previous) {
      if(descriptor) Object.defineProperty(globalThis,name,descriptor); else delete globalThis[name];
    }
  }
});
