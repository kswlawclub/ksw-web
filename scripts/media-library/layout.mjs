// Local-only layout probe. Supply built CSS and the verified club Chrome profile directory.
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {randomUUID} from "node:crypto";
import {mkdtempSync,readFileSync,readdirSync,writeFileSync,rmSync} from "node:fs";
import {createServer} from "node:http";
import {tmpdir} from "node:os";
import {resolve,join} from "node:path";
import {createRequire} from "node:module";
import ts from "typescript";

const require=createRequire(import.meta.url);
const cssRoot=process.env.KSW_QA_BUILD,profile=process.env.KSW_QA_PROFILE;
assert(cssRoot&&profile&&/^Profile [0-9]+$/.test(profile));
const css=readdirSync(cssRoot,{recursive:true}).filter(f=>f.endsWith(".css")).map(f=>readFileSync(join(cssRoot,f),"utf8")).join("\n");
assert(css.includes("overflow-y-auto"));
const dir=mkdtempSync(join(tmpdir(),"ksw-media-layout-")),key="/"+randomUUID()+"/";
let server,timeout;
try{
  const alias={};
  for(const [name,path] of Object.entries({workspace:"src/app/admin/media/workspace.tsx","@/components/admin-media-picker":"src/components/admin-media-picker.tsx","@/lib/gallery-media":"src/lib/gallery-media.ts"})){
    const out=join(dir,path.split("/").pop()+".js");alias[name]=out;
    writeFileSync(out,ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText);
  }
  writeFileSync(join(dir,"actions.js"),"export const listManagedMedia=()=>{}, selectDraftMedia=()=>{}, saveManagedMedia=()=>{}, archiveManagedMedia=()=>{};");
  // Only transport and the image wrapper are substituted. Actual picker, hooks and classes run in Chrome.
  alias["next/image"]=join(dir,"image.js");
  writeFileSync(alias["next/image"],'import React from "react"; export default function Image({unoptimized,...p}){return React.createElement("img",p)}');
  const initial={ok:true,data:{items:[{id:"fixture",title:"ภาพฝึกซ้อมสโมสร".repeat(12),category:"training",
    image_url:"",thumbnail_url:"data:image/gif;base64,R0lGODlhAQABAAAAACw=",media_state:"ready",media_revision:1}],
    slots:["home.hero","life.feature","life.sideline","life.community"].map(slot=>({slot,revision:1,asset_id:null}))}};
  writeFileSync(join(dir,"entry.js"),'import React from "react";import {createRoot} from "react-dom/client";import {MediaWorkspace} from "workspace";createRoot(document.querySelector("main")).render(React.createElement(MediaWorkspace,{initial:'+JSON.stringify(initial)+'}));');
  const webpack=require("next/dist/compiled/webpack/webpack").webpack;
  await new Promise((ok,no)=>{const compiler=webpack({mode:"production",devtool:false,entry:join(dir,"entry.js"),output:{path:dir,filename:"bundle.js"},
    resolve:{alias,modules:[resolve("node_modules")]},optimization:{minimize:false}});compiler.run((err,stats)=>compiler.close(()=>err||stats?.hasErrors()?no(err??Error(stats.toString({all:false,errors:true}))):ok()));});
  const probe=async()=>{
    const tick=()=>new Promise(r=>setTimeout(r,40));
    const rows=[];
    try{
      for(const w of [375,390,1440]){
        const f=document.createElement("iframe");f.style.cssText="border:0;width:"+w+"px;height:812px";f.src="frame";document.body.append(f);
        await new Promise(r=>f.onload=r);const d=f.contentDocument;
        const btn=s=>[...d.querySelectorAll("button")].find(b=>b.textContent.includes(s));
        for(let i=0;i<100&&!btn("เพิ่มภาพ");i++)await tick();
        const fits=()=>d.documentElement.scrollWidth<=w;
        if(!fits()||!btn("เพิ่มภาพ"))throw Error("library "+w);
        btn("เพิ่มภาพ").click();await tick();
        const rect=btn("บันทึกภาพ").getBoundingClientRect();
        if(!d.querySelector("dialog[open]")||rect.bottom>812||rect.top<0||!fits())throw Error("save "+w);
        d.querySelector('[aria-label="ปิด"]').click();await tick();btn("ตำแหน่งร่าง").click();await tick();
        d.querySelector("li button").click();await tick();if(!fits()||btn("บันทึกตำแหน่งร่าง").disabled)throw Error("draft "+w);
        rows.push(w);f.remove();
      }
      await fetch("report",{method:"POST",body:JSON.stringify(rows)});
    }catch(e){await fetch("report",{method:"POST",body:JSON.stringify(String(e))});}
    window.close();
  };
  const result=new Promise((ok,no)=>{
    timeout=setTimeout(()=>no(Error("UI probe timed out")),75000);
    server=createServer(async(req,res)=>{
      if(!req.url.startsWith(key)){res.writeHead(404).end();return;}
      res.setHeader("Cache-Control","no-store");res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'");
      const p=req.url.slice(key.length);
      if(p==="report"&&req.method==="POST"){let body="";for await(const chunk of req)body+=chunk;res.end();ok(JSON.parse(body));}
      else if(p==="bundle.js"){res.setHeader("Content-Type","application/javascript");res.end(readFileSync(join(dir,"bundle.js")));}
      else if(p==="style.css"){res.setHeader("Content-Type","text/css");res.end(css);}
      else {res.setHeader("Content-Type","text/html; charset=utf-8");res.end(p==="frame"?'<!doctype html><link rel="stylesheet" href="style.css"><main></main><script src="bundle.js"></script>':'<!doctype html><title>KSW media fixture</title><body><script>('+probe.toString()+')()</script>');}
    }).listen(0,"127.0.0.1",()=>execFile("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",["--profile-directory="+profile,"http://127.0.0.1:"+server.address().port+key],e=>{if(e)no(e);}));
  });
  assert.deepEqual(await result,[375,390,1440]);console.log("PASS library, modal Save and independent draft picker: 375, 390, 1440");
}finally{clearTimeout(timeout);server?.closeAllConnections();server?.close();rmSync(dir,{recursive:true,force:true});}
