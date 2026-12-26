"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, ListFilter, Plus, RotateCcw, Search } from "lucide-react";
import { filterPanelRef } from "@/lib/filter-panel";
import { AdminPageHeading } from "@/components/admin-page-heading";
import { useCopy } from "@/i18n/admin-client";
import { loadAdminTeamsData } from "./actions";
import { initialFilters, registerView, type RegistryTeam, type TeamFilters } from "./team-register-model";
import { Tag, teamDate, TeamLogo } from "./team-card";
import { TeamDialog } from "./team-dialog";
import "./teams.css";

export function TeamRegister(){
  const tr=useCopy(),[teams,setTeams]=useState<RegistryTeam[]>([]),[loading,setLoading]=useState(true);
  const [problem,setProblem]=useState(""),[notice,setNotice]=useState("");
  const [filters,setFilters]=useState(initialFilters),[requested,page]=useState(1);
  const [surface,show]=useState<{id:string|null}|null>(null);
  const trigger=useRef<HTMLElement|null>(null),add=useRef<HTMLButtonElement>(null),offset=useRef(0),seq=useRef(0);
  const load=useCallback(async(signal?:AbortSignal)=>{
    const n=++seq.current;
    try{const res=await loadAdminTeamsData();if(!res.ok)throw Error();if(seq.current!==n||signal?.aborted)return false;
      setTeams(res.teams??[]);setProblem("");return true;
    }catch{if(seq.current===n&&!signal?.aborted)setProblem("tc.failed");return false;}
    finally{if(seq.current===n&&!signal?.aborted)setLoading(false);}
  },[]);
  useEffect(()=>{const controller=new AbortController();void load(controller.signal);return ()=>controller.abort();},[load]);
  const view=useMemo(()=>registerView(teams,filters,requested),[teams,filters,requested]);
  function filter<K extends keyof TeamFilters>(key:K,value:TeamFilters[K]){setFilters(f=>({...f,[key]:value}));page(1);}
  function open(id:string|null,el:HTMLElement){offset.current=scrollY;trigger.current=el;setNotice("");show({id});}
  function close(){
    show(null);requestAnimationFrame(()=>{
      window.scrollTo({top:offset.current,behavior:"instant"});
      (trigger.current?.isConnected?trigger.current:add.current)?.focus({preventScroll:true});
    });
  }
  async function saved(row:RegistryTeam){
    const adding=!surface?.id;
    setTeams(prev=>adding?[...prev,row]:prev.map(t=>t.id===row.id?row:t));
    setNotice(adding?"tc.createdOK":"tc.saved");
    if(!await load())setProblem("tc.refresh");
    if(adding)close();
  }
  const selected=surface?.id?teams.find(t=>t.id===surface.id):null;
  function select<K extends Exclude<keyof TeamFilters,"search">>(key:K,values:readonly TeamFilters[K][]){
    return <label>{tr("tc."+key)}<select value={filters[key]} onChange={e=>filter(key,e.target.value as TeamFilters[K])}>
      {values.map(v=><option key={v} value={v}>{tr("tc."+v)}</option>)}</select></label>;
  }
  return <main className="mc-page tc-page" data-popup={surface?"":undefined}>
    <AdminPageHeading title={tr("mc.teams")}><button className="mc-primary" ref={add} disabled={loading||!!problem} onClick={e=>open(null,e.currentTarget)}><Plus size={17}/>{tr("Add Team")}</button></AdminPageHeading>
    <section aria-label={tr("tc.title")}><div className="tc-summary"><h2>{tr("tc.kind")}</h2><dl>{(["real","test","unknown"] as const).map(k=><div key={k}><dt>{tr("tc."+k)}</dt><dd>{loading||problem?"–":view.counts[k]}</dd></div>)}</dl></div>
    {notice&&<p role="status" className="tc-notice">{tr(notice)}</p>}{problem&&<p role="alert" className="tc-alert">{tr(problem)} <button onClick={()=>void load()}>{tr("tc.retry")}</button></p>}
    <div className="tc-tools"><label className="tc-search"><Search size={17}/><input type="search" aria-label={tr("tc.search")} placeholder={tr("tc.search")} value={filters.search} onChange={e=>filter("search",e.target.value)}/></label>
    <label className="tc-kind"><span className="sr-only">{tr("tc.kind")}</span><select value={filters.kind} onChange={e=>filter("kind",e.target.value as TeamFilters["kind"])}>
      {(["nonTest","all","real","test","unknown"] as const).map(k=><option key={k} value={k}>{tr("tc."+k)}</option>)}</select></label>
    <details className="tc-filters" ref={filterPanelRef}><summary><ListFilter size={16}/>{tr("tc.filters")}{(filters.affiliation!=="all"||filters.status!=="all"||filters.sort!=="name")&&" •"}</summary>
      <div>{select("affiliation",["all","ksw","general"])}{select("status",["all","active","inactive"])}{select("sort",["name","newest","oldest"])}</div></details>
    <button className="tc-reset" title={tr("tc.reset")} aria-label={tr("tc.reset")} onClick={()=>{setFilters(initialFilters);page(1);}}><RotateCcw size={16}/></button></div>
    <p className="tc-count" aria-live="polite">{loading?tr("Loading teams..."):!problem&&tr("tc.found",{count:view.total})}</p>
    <div className="tc-cols" aria-hidden="true">{["tc.name","tc.kind","tc.affiliation","tc.status","tc.created","Actions"].map(k=><span key={k}>{tr(k)}</span>)}</div>
    <ul className="tc-list">{view.rows.map(t=><li key={t.id} className="tc-row"><button className="tc-person" onClick={e=>open(t.id,e.currentTarget)}>
      <TeamLogo url={t.logo_url}/><span><strong>{t.name}</strong><small>{t.short_name}</small></span></button>
      <Tag value={t.classification??"unknown"}/><span className="tc-aff">{tr(t.is_ksw?"tc.ksw":"tc.general")}</span><Tag value={t.is_active?"active":"inactive"}/>
      <span className="tc-date">{teamDate(t.created_at,tr.locale)}</span><button className="tc-eye" aria-label={tr("mr.view")+": "+t.name} title={tr("mr.view")} onClick={e=>open(t.id,e.currentTarget)}><Eye size={18}/></button></li>)}</ul>
    {!loading&&!problem&&!view.total&&<p className="tc-empty">{tr("tc.blank")}</p>}
    {view.total>0&&<nav className="tc-pager" aria-label={tr("tc.title")}><span>{tr("tc.page",{page:view.page,pages:view.pages})}</span>
      <button disabled={view.page===1} aria-label={tr("tc.prior")} onClick={()=>page(view.page-1)}><ChevronLeft size={18}/></button>
      <button disabled={view.page===view.pages} aria-label={tr("tc.next")} onClick={()=>page(view.page+1)}><ChevronRight size={18}/></button></nav>}</section>
    {surface&&(!surface.id||selected)&&<TeamDialog key={surface.id??"new"} team={selected??null} close={close} saved={saved} deleted={async()=>{setNotice("Team deleted.");await load();close();}}/>}
  </main>;
}
