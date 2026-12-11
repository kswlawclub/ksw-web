import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import {indexCatalog,parseLocale,preferenceNames,scopeForPath,translator} from "../src/i18n/locale.ts";
const src = new URL("../src/",import.meta.url);
const read = path => readFileSync(new URL(path,src),"utf8");
const rows = Object.fromEntries(["public","admin","shell","tactics"].map(ns=>[ns,JSON.parse(read("i18n/"+ns+".json"))]));
const catalogs = Object.fromEntries(Object.entries(rows).map(([ns,list])=>[ns,indexCatalog(list)]));

test("separate preferences and Thai fallback, including protected routes and direct URLs",()=>{
  assert.notEqual(preferenceNames.admin,preferenceNames.public);
  for(const bad of ["zh","zh-CN","EN","fr","",undefined,"__proto__"])assert.equal(parseLocale("public",bad),"th");
  assert.equal(parseLocale("admin","zh-Hans"),"th");assert.equal(parseLocale("public","zh-Hans"),"zh-Hans");
  for(const path of ["/","/team","/competitions/a","/seasons/a","/partners","/gallery","/lineup-builder"])assert.equal(scopeForPath(path),"public");
  for(const path of ["/admin","/admin/login","/admin/finance"])assert.equal(scopeForPath(path),"admin");
  for(const path of ["/member","/member/x","/club-finance","/api/admin/session","/debug/supabase"])assert.equal(scopeForPath(path),null);
});
test("messages are complete in the supported languages and preserve interpolation slots",()=>{
  for(const [ns,list] of Object.entries(rows)){
    for(const row of list){
      assert.equal(row.length,ns==="admin"?2:3,JSON.stringify(row));
      const slots=s=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();
      for(const text of row){assert.ok(text.trim());assert.deepEqual(slots(text),slots(row[0]),JSON.stringify(row));}
    }
  }
  const t=translator(catalogs.public,"zh-Hans");
  assert.equal(t("เยี่ยมชมเว็บไซต์ {name}",{name:"Home"}),"访问 Home 网站");
  assert.equal(t("Fixture FC"),"Fixture FC");
  assert.equal(translator(catalogs.shell,null)("Home"),"Home");
});
function parse(file){return ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);}
function walk(node,fn){fn(node);ts.forEachChild(node,child=>walk(child,fn));}
test("Thai labels in both knockout templates' diagrams and feature lists have English copy",()=>{
  const en=translator(catalogs.admin,"en");
  for(const name of ["council-two-division","ksw-standard"]){
    const file="lib/knockout-templates/"+name+".ts";
    walk(parse(file),node=>{
      if(!ts.isPropertyAssignment(node)||!["featureBullets","steps","championLabel","description","statusLabel"].includes(node.name.getText()))return;
      walk(node.initializer,value=>{
        if(ts.isStringLiteral(value)&&/[ก-ฮ]/.test(value.text))assert.doesNotMatch(en(value.text),/[ก-ฮ]/,value.text);
      });
    });
  }
});
test("every literal translation lookup has a row in its own namespace",()=>{
  const missing=new Set();
  for(const file of readdirSync(src,{recursive:true}).filter(p=>p.endsWith(".tsx"))){
    const content=read(file),ns=content.match(/@\/i18n\/(public|admin|shell)-(?:server|client)/)?.[1];if(!ns)continue;
    walk(parse(file),node=>{
      if(!ts.isCallExpression(node)||!ts.isIdentifier(node.expression)||node.expression.text!=="tr")return;
      function check(arg){
        if(ts.isStringLiteral(arg)&&!Object.hasOwn(catalogs[ns],arg.text))missing.add(ns+": "+arg.text);
        if(ts.isConditionalExpression(arg)){check(arg.whenTrue);check(arg.whenFalse);}
      }
      check(node.arguments[0]);
    });
  }
  assert.deepEqual([...missing],[]);
});
test("all formation briefs and positional instructions support English and Chinese",()=>{
  const file="app/lineup-builder/lineup-builder-client.tsx";let count=0;
  walk(parse(file),node=>{
    if(!ts.isVariableDeclaration(node)||!["formationGuides","positionRoleGuides","dutyText"].includes(node.name.getText())||!node.initializer)return;
    walk(node.initializer,entry=>{
      if(!ts.isStringLiteral(entry)||!/[ก-๙]/.test(entry.text))return;
      count++;for(const lang of ["en","zh-Hans"])assert.doesNotMatch(translator(catalogs.tactics,lang)(entry.text),/[ก-๙]/);
    });
  });
  assert(count>300);
});
