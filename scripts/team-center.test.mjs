import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
function load(path,imports={}){
  const src=readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  new Function("require","exports","module",js)(key=>{assert(Object.hasOwn(imports,key),key);return imports[key];},mod.exports,mod);
  return mod.exports;
}
const sort=load("src/lib/team-sort.ts"),model=load("src/app/admin/teams/team-register-model.ts",{"@/lib/team-sort":sort});
const id="11111111-1111-4111-8111-111111111111";
const payload={name:"Example",short_name:"EX",logo_url:null,is_ksw:false,is_active:true};
function actions(session,db){
  return load("src/app/admin/teams/actions.ts",{"next/cache":{revalidatePath(){}},sharp:{},
    "@/lib/competition-participants":{},"@/lib/team-sort":sort,"@/lib/admin-server-auth":{requireAdminSession:session},
    "@/lib/supabase-admin":{getSupabaseAdmin:()=>db}});
}
test("default includes legacy; stable name sort and date sort precede pagination; shrink clamps",()=>{
 const rows=Array.from({length:108},(_,i)=>({...payload,id:String(i),name:"Club "+i,short_name:"X"+i,is_active:i%2===0,is_ksw:i%4===0,
   created_at:i?new Date(Date.UTC(2026,0,i)).toISOString():null,classification:[null,"real","test"][i%3]}));
 const view=(changes={},page=1)=>model.registerView(rows,{...model.initialFilters,...changes},page);
 assert.deepEqual(view().counts,{real:36,test:36,unknown:36});assert.equal(view().total,72);assert.equal(view({},20).page,4);
 assert.equal(view().rows[0].name,"Club 0");assert.equal(view().rows[1].name,"Club 1");assert(view().rows.every(t=>t.classification!=="test"));
 assert.equal(view({kind:"all",sort:"newest"}).rows[0].name,"Club 107");assert.equal(view({kind:"all",sort:"oldest"}).rows[0].name,"Club 1");
 assert.equal(view({search:"X107",kind:"test"},5).page,1);
 assert(view({status:"active",affiliation:"ksw",kind:"real"}).rows.every(t=>t.is_active&&t.is_ksw&&t.classification==="real"));
});
test("guest denied before client access for register, save, deletion, assignment and upload",async()=>{
 const a=actions(()=>{throw Error("Unauthorized");},{});
 for(const [name,args] of [["loadAdminTeamsData",[]],["createTeam",[payload]],["updateTeam",[id,payload]],
   ["deleteTeamById",[id]],["assignTeamsToCompetition",[[id],id]],["removeTeamFromCompetition",[id,id]],["uploadTeamLogo",[new FormData()]]])
   await assert.rejects(a[name](...args),/Unauthorized/);
});
test("new register requires an explicit type; invalid or context type change cannot write; old payload preserves metadata",async()=>{
 const writes=[];const db={from(table){assert.equal(table,"teams");return {
   select:()=>({eq:()=>({maybeSingle:async()=>({data:{id}})})}),insert:p=>{writes.push(["insert",p]);return {};},
   update:p=>({eq:()=>{writes.push(["update",p]);return {};}})};},rpc:(name,args)=>{writes.push([name,args]);return {data:id};}};
 const a=actions(()=>{},db);
 for(const bad of ["REAL","unknown","",null])assert.equal((await a.createTeam({...payload,classification:bad},id)).ok,false);
 assert.equal((await a.createTeam(payload,id)).ok,false);assert.equal(writes.length,0);
 assert((await a.createTeam({...payload,classification:"real"},id)).ok);assert.equal(writes[0][1].p_classification,"real");
 assert((await a.updateTeam(id,payload)).ok);assert.deepEqual(writes[1],["update",payload]);assert((await a.createTeam(payload)).ok);
 assert.deepEqual(writes[2],["insert",payload]);
 const guard=actions(()=>{},{from(table){return {select:()=>({eq:()=>table==="teams"?{maybeSingle:async()=>({data:{id}})}:{eq:()=>({maybeSingle:async()=>({data:{is_active:false}})})}})};}});
 assert.equal((await guard.updateTeam(id,payload,id)).ok,false);
});
