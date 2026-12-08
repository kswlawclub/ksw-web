import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import crypto from "node:crypto";
import ts from "typescript";
import * as media from "../../src/lib/gallery-media.ts";

const base="https://synthetic.invalid/storage/v1/object/public/gallery-images/";
test("only a matched pair on the configured origin, bucket and owned prefixes is reusable",()=>{
  const paths=(full,thumb)=>media.variantPaths(full,thumb,base);
  assert.deepEqual(paths(base+"full/999-test.webp",base+"thumb/999-test.webp"),["full/999-test.webp","thumb/999-test.webp"]);
  for(const name of ["../x.webp","%2fx.webp","x.webp?q=1","x.webp#x","x.webp\n","nested/x.webp","x.png"]){
    assert.equal(paths(base+"full/"+name,base+"thumb/"+name),null);
  }
  for(const url of ["/images/gallery/photo.jpg","https://other.invalid/full/x.webp",base+"competitions/covers/x.webp",null]){
    assert.equal(paths(url,base+"thumb/x.webp"),null);
  }
  assert.equal(paths(base+"full/x.webp",base+"thumb/y.webp"),null);
});

test("every server entry denies before obtaining a privileged client",async()=>{
  const source=readFileSync(new URL("../../src/app/admin/gallery/actions.ts",import.meta.url),"utf8");
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const actions={};let authCalls=0;
  const imports={
    sharp:{}, "node:crypto":crypto,"@/lib/gallery-media":media,"@/lib/admin-storage-images":{},
    "@/lib/admin-server-auth":{requireAdminSession(){authCalls++;throw Error("test: denied");}},
    "@/lib/supabase-admin":{getSupabaseAdmin(){assert.fail("unexpected privileged client");}}
  };
  new Function("require","exports",outputText)(key=>{assert(Object.hasOwn(imports,key));return imports[key];},actions);
  for(const action of Object.values(actions))await assert.rejects(action(),/test: denied/);
  assert.equal(authCalls,4);
});
