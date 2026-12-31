"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Download, ChartNoAxesColumn, ChevronLeft, ChevronRight, KeyRound, Eye, Plus, RotateCcw, Search, SlidersHorizontal, UserCheck, UserMinus } from "lucide-react";
import { filterPanelRef } from "@/lib/filter-panel";
import { AdminPageHeading } from "@/components/admin-page-heading";
import { AdminMemberRatingModal } from "@/components/admin-member-rating-modal";
import { useCopy } from "@/i18n/admin-client";
import { clubRoles, getMemberDisplayName, getMemberListView, memberStatusTabs, membershipTypes, matchesMemberFilters, type MemberFilters, type MemberStatusTab, type MemberPayload } from "@/lib/club-members";
import type { MemberFootballRating } from "@/lib/member-football-rating";
import { setMemberActive } from "./actions";
import { listRegisterMembers, saveLineupPreference, type RegisterMember } from "./lineup-actions";
import { LineupSwitch } from "./lineup-switch";
import { listMemberFootballRatings } from "./rating-actions";
import { compareMembers, fullName, matchesRosterSearch, memberPage, shirtNumberDisplay, sortOptions, untilBangkokMidnight, type SortOption } from "./member-register";
import { MemberEditor } from "./member-editor";
import { MemberAvatar, MemberProfile, type ProfilePosition } from "./member-profile";
import { MemberAges, MemberChip } from "./member-presentation";
import { ExportDialog } from "./export-dialog";
import "./members.css";

type Surface = ({kind:"export";row:null} | {kind:"profile"|"rating"; row:RegisterMember} | {kind:"editor";row:RegisterMember|null}) & {resume?:ProfilePosition};
const allFilters: MemberFilters = {membershipType:"all",clubRole:"all"};

export default function AdminMembersPage() {
  const tr=useCopy();
  const [loading,setLoading]=useState(true), [busy,setBusy]=useState(false);
  const [members,setMembers]=useState<RegisterMember[]>([]);
  const [ratings,setRatings]=useState<Record<string,MemberFootballRating>>({});
  const [ratingError,setRatingError]=useState(""), [loadError,setLoadError]=useState(false);
  const [statusTab,setStatusTab]=useState<MemberStatusTab>("active");
  const [filters,setFilters]=useState(allFilters), [lineup,setLineup]=useState("all"), [query,setQuery]=useState("");
  const [sortBy,setSortBy]=useState<SortOption>("youngest"), [requested,setPage]=useState(1);
  const [surface,setSurface]=useState<Surface|null>(null), [notice,setNotice]=useState(""), [error,setError]=useState("");
  const [ratingLoading,setRatingLoading]=useState(true);
  const [asOf,setAsOf]=useState(()=>new Date());
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>;
    const tick=()=>{
      const now=new Date();setAsOf(now);
      clearTimeout(timer);timer=setTimeout(tick,untilBangkokMidnight(now));
    };
    timer=setTimeout(tick,untilBangkokMidnight(new Date()));
    const resume=()=>{if(!document.hidden)tick();};
    document.addEventListener("visibilitychange",resume);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",resume);};
  },[]);
  const registerScroll=useRef(0), register=useRef<HTMLElement>(null);
  const showingPopup=surface!==null;
  useEffect(()=>{
    const viewport=window.visualViewport, host=register.current;
    if(!showingPopup || !viewport || !host)return;
    // Mobile keyboards can shrink the visual viewport without resizing 100dvh.
    function size(){
      host!.style.setProperty("--mr-viewport",viewport!.height+"px");
      host!.style.setProperty("--mr-viewport-top",viewport!.offsetTop+"px");
    }
    size();viewport.addEventListener("resize",size);viewport.addEventListener("scroll",size);
    return ()=>{
      viewport.removeEventListener("resize",size);viewport.removeEventListener("scroll",size);
      host.style.removeProperty("--mr-viewport");host.style.removeProperty("--mr-viewport-top");
    };
  },[showingPopup]);
  const lock=useRef(false), readSeq=useRef(0), opener=useRef<HTMLElement|null>(null), add=useRef<HTMLButtonElement>(null);

  const [lineupPending,setLineupPending]=useState<string|null>(null);
  const [lineupError,setLineupError]=useState("");
  const read=useCallback((signal?:AbortSignal)=>{
    const n=++readSeq.current;
    const current=()=>n===readSeq.current && !signal?.aborted;
    return listRegisterMembers().then(async result=>{
      if(!current()) return;
      if(!result.ok) throw Error();
      const rows=result.members??[];
      setMembers(rows);setLoadError(false);setLoading(false);setRatingLoading(true);setRatings({});setRatingError("");
      try {
        const ratingResult=await listMemberFootballRatings(rows.map(m=>m.id));
        if(!current()) return;
        setRatings(ratingResult.ok?ratingResult.ratings:{});
        setRatingError(ratingResult.ok?"":ratingResult.error);
      } catch {if(current()) setRatingError("โหลด Rating ไม่สำเร็จ กรุณาลองใหม่");}
      if(current()) setRatingLoading(false);
      return rows;
    }).catch(()=>{if(current()) setLoadError(true);})
      .finally(()=>{if(current()) setLoading(false);});
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    void read(controller.signal);
    return ()=>controller.abort();
  },[read]);

  const listView=useMemo(()=>getMemberListView(members,statusTab,filters),[members,statusTab,filters]);
  // The same projection supplies the register, dialog counts and fresh download.
  const selectRows=useCallback((source:RegisterMember[], both:boolean)=>{
    const rows=both
      ? source.filter(m=>matchesMemberFilters(m,filters))
      : getMemberListView(source,statusTab,filters).rows;
    return rows.filter(m=>(lineup==="all" || m.lineup_enabled===(lineup==="yes"))
      && matchesRosterSearch(m,query,getMemberDisplayName(m))).sort((a,b)=>compareMembers(a,b,sortBy,asOf));
  },[statusTab,filters,lineup,query,sortBy,asOf]);
  const sorted=useMemo(()=>selectRows(members,false),[members,selectRows]);
  const page=memberPage(sorted,requested);
  if(requested!==page.page) setPage(page.page);
  const filtered=Boolean(query.trim()||lineup!=="all"||filters.membershipType!=="all"||filters.clubRole!=="all");
  function tab(next:MemberStatusTab){setStatusTab(next);setPage(1);}
  function reset(){setQuery("");setLineup("all");setFilters(allFilters);setSortBy("youngest");setPage(1);}
  function open(next:Surface,trigger:HTMLElement){setLineupError("");registerScroll.current=window.scrollY;opener.current=trigger;setNotice("");setError("");setSurface(next);}
  function close(){setSurface(null);requestAnimationFrame(()=>{(opener.current?.isConnected?opener.current:add.current)?.focus({preventScroll:true});window.scrollTo({top:registerScroll.current,behavior:"instant"});});}
  async function refresh(){setError("");lock.current=true;setBusy(true);try{return await read();}finally{lock.current=false;setBusy(false);}}
  function back(){
    setLineupError("");
    if(loadError){close();return;}
    const row=surface?.row && members.find(m=>m.id===surface.row?.id);
    if(row && surface?.resume)setSurface({kind:"profile",row,resume:surface.resume});
    else close();
  }
  async function saved(payload:MemberPayload) {
    const visible=payload.is_active===(statusTab==="active")&&matchesMemberFilters(payload,filters)
      &&(lineup==="all"||payload.lineup_enabled===(lineup==="yes"))
      &&matchesRosterSearch(payload,query,getMemberDisplayName(payload));
    setNotice(visible?(surface?.row?"Member updated.":"Member added."):"mr.savedOutside");
    const rows=await refresh();
    const updated=surface?.row && rows?.find(m=>m.id===surface.row?.id);
    if(updated && surface?.resume)setSurface({kind:"profile",row:updated,resume:surface.resume});
    else close();
  }
  async function changeMemberStatus(member:RegisterMember){
    if(lock.current) return;
    if(member.is_active && !window.confirm(tr("ปิดใช้งาน {name} หรือไม่? ระบบจะเก็บข้อมูล รูป และการตั้งค่า Lineup Builder ไว้",{name:getMemberDisplayName(member)}))) return;
    lock.current=true;setBusy(true);setNotice("");setError("");
    try {
      const result=await setMemberActive(member.id,!member.is_active);
      if(!result.ok) throw Error();
      setNotice(member.is_active?"Member deactivated. Record and photo preserved.":"Member reactivated.");await read();
    } catch {setError("Could not change member status. Please try again.");}
    finally {lock.current=false;setBusy(false);}
  }
  async function changeLineup(member:RegisterMember, button:HTMLButtonElement) {
    if(lock.current || !member.is_active || loadError) return;
    lock.current=true;
    setBusy(true);
    setLineupPending(member.id);
    setLineupError("");setError("");setNotice("");
    const index=Array.from(register.current?.querySelectorAll(".mr-row .mr-switch")??[]).indexOf(button);
    try {
      const result=await saveLineupPreference(member.id,!member.lineup_enabled,member.lineup_revision);
      if(!result.ok) throw Error();
      const confirmed={lineup_enabled:result.enabled,lineup_revision:result.revision};
      setMembers(rows=>rows.map(row=>row.id===member.id?{...row,...confirmed}:row));
      setSurface(current=>current?.kind==="editor" && current.row?.id===member.id
        ? {...current,row:{...current.row,...confirmed}} : current);
    } catch {
      // A lost response can still mean a committed change. Never retry blindly.
      const rows=await read();
      const latest=rows?.find(row=>row.id===member.id);
      if(latest && latest.is_active===member.is_active) {
        setSurface(current=>current?.kind==="editor" && current.row?.id===member.id
          ? {...current,row:latest} : current);
        setLineupError("mr.poolFailed");
      } else {
        setLineupError("mr.poolUnavailable");
      }
    } finally {
      lock.current=false;
      setBusy(false);setLineupPending(null);
      // A matching filter may remove this row. Do not steal focus if the user moved on.
      if(index>=0 && (button===document.activeElement || document.activeElement===document.body)) {
        requestAnimationFrame(()=>{
          if(button.isConnected || document.activeElement!==document.body) return;
          const buttons=register.current?.querySelectorAll<HTMLButtonElement>(".mr-row .mr-switch");
          (buttons?.[index]??buttons?.[buttons.length-1]??register.current?.querySelector<HTMLInputElement>(".mr-search input"))?.focus();
        });
      }
    }
  }
  const lineupControl={pending:lineupPending,disabled:busy || loadError,change:changeLineup};
  const columns=["mc.members","mr.class","mr.age","mr.shirt",statusTab==="active"?"mr.pool":"mr.status","Actions"];
  return <main className="mc-page mr-page" ref={register} data-member-popup={surface ? "" : undefined}>
    <AdminPageHeading title={tr("mr.title")}>
      <nav className="mr-links" aria-label={tr("mr.access")}><Link href="/admin/members/access"><KeyRound size={16}/>{tr("mr.access")}</Link></nav>
      <div className="mr-heading-actions">
        <button className="mr-export-open" disabled={busy||loading||loadError||!members.length}
          onClick={e=>open({kind:"export",row:null},e.currentTarget)}><Download size={17}/>{tr("mr.export")}</button>
        <button className="mc-primary" ref={add} disabled={busy||loading||loadError}
          onClick={e=>open({kind:"editor",row:null},e.currentTarget)}><Plus size={18}/>{tr("Add Member")}</button>
      </div>
    </AdminPageHeading>
    {notice&&<p role="status" className="mr-notice">{tr(notice)}</p>}{error&&<p role="alert" className="mr-error">{tr(error)}</p>}
    {lineupError && !surface && <p role="alert" className="mr-error">{tr(lineupError)}</p>}
    <div className="mr-section-nav">
    <div role="tablist" aria-label={tr("สถานะรายชื่อ KSW")} className="mr-tabs">{memberStatusTabs.map((t,i)=><button key={t.value} role="tab" id={"member-tab-"+t.value} aria-controls="member-list-panel" aria-selected={t.value===statusTab} tabIndex={t.value===statusTab?0:-1} onClick={()=>tab(t.value)}
      onKeyDown={e=>{const ix=e.key==="Home"?0:e.key==="End"?1:["ArrowRight","ArrowLeft"].includes(e.key)?1-i:null;if(ix===null)return;e.preventDefault();const next=memberStatusTabs[ix].value;tab(next);document.getElementById("member-tab-"+next)?.focus();}}>
      {tr(t.label)} <b>{loading||loadError?"–":listView.counts[t.value]}</b></button>)}</div>
    </div>
    <section role="tabpanel" id="member-list-panel" aria-labelledby={"member-tab-"+statusTab}>
      <div className="mr-tools"><label className="mr-search"><Search size={18}/><input type="search" aria-label={tr("mr.search")} placeholder={tr("mr.search")} value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></label>
        <details className="mr-filters" ref={filterPanelRef}><summary><SlidersHorizontal size={17}/>{tr("mr.filters")}{(lineup!=="all"||filters.membershipType!=="all"||filters.clubRole!=="all"||sortBy!=="youngest")&&<span> •</span>}</summary>
          <div><label>{tr("ประเภทสมาชิก")}<select value={filters.membershipType} onChange={e=>{setFilters({...filters,membershipType:e.target.value as MemberFilters["membershipType"]});setPage(1);}}><option value="all">{tr("ทุกประเภท")}</option>{membershipTypes.map(o=><option key={o.value} value={o.value}>{tr(o.label)}</option>)}</select></label>
          <label>{tr("บทบาทในสโมสร")}<select value={filters.clubRole} onChange={e=>{setFilters({...filters,clubRole:e.target.value as MemberFilters["clubRole"]});setPage(1);}}><option value="all">{tr("ทุกบทบาท")}</option>{clubRoles.map(o=><option key={o.value} value={o.value}>{tr(o.label)}</option>)}</select></label>
          <label>{tr(statusTab==="active"?"mr.pool":"mr.poolStored")}<select value={lineup} onChange={e=>{setLineup(e.target.value);setPage(1);}}><option value="all">{tr("mr.all")}</option><option value="yes">{tr("mr.inPool")}</option><option value="no">{tr("mr.outPool")}</option></select></label>
          <label>{tr("Sort By")}<select value={sortBy} onChange={e=>{setSortBy(e.target.value as SortOption);setPage(1);}}>{sortOptions.map(o=><option key={o.value} value={o.value}>{tr("mr.sort."+o.value)}</option>)}</select></label></div>
        </details>
        <button className="mr-reset" title={tr("mr.reset")} aria-label={tr("mr.reset")} disabled={!filtered&&sortBy==="youngest"} onClick={reset}><RotateCcw size={17}/></button></div>
      {ratingError&&<p className="mr-error" role="alert">{tr(ratingError)} <button onClick={()=>void refresh()} disabled={busy}>{tr("โหลด Rating ใหม่")}</button></p>}
      {loadError?<p role="alert" className="mr-error">{tr("mr.loadError")} <button disabled={busy} onClick={()=>void refresh()}>{tr("Retry")}</button></p>
      :loading?<p role="status">{tr("Loading members...")}</p>:<>
        <p className="mr-count" aria-live="polite">{tr(filtered?(statusTab==="active"?"แสดง {shown} จาก {total} คน":"แสดง {shown} จาก {total} รายการ"):(statusTab==="active"?"สมาชิกปัจจุบัน {count} คน":"รายชื่อที่ไม่ใช้งาน {count} รายการ"),{shown:sorted.length,total:listView.baseCount,count:listView.baseCount})}</p>
        {page.rows.length?<><div aria-hidden="true" className="mr-columns">{columns.map(c=><span key={c}>{tr(c)}</span>)}</div>
          <ul className="mr-list">{page.rows.map(member=><li className="mr-row" key={member.id}>
            <div className="mr-person"><MemberAvatar member={member}/><button className="mr-name" disabled={busy} onClick={e=>open({kind:"profile",row:member},e.currentTarget)}><strong>{getMemberDisplayName(member)}</strong><small>{fullName(member)}</small></button></div>
            <div className="mr-class"><MemberChip tone={member.membership_type}/><MemberChip tone={member.club_role}/></div>
            <MemberAges asOf={asOf} year={member.birth_year_be} month={member.birth_month} day={member.birth_day} compact/>
            <span className="mr-stat"><small>{tr("Shirt No.")} </small>{shirtNumberDisplay(member.shirt_number)}</span>
            <div className="mr-pool">{member.is_active
              ? <LineupSwitch member={member} control={lineupControl}/>
              : <MemberChip tone="inactive"/>}</div>
            <div className="mr-actions">
              <button title={tr("mr.view")} aria-label={tr("mr.view")} disabled={busy} onClick={e=>open({kind:"profile",row:member},e.currentTarget)}><Eye size={16}/><span>{tr("mr.view")}</span></button>
              <button title={tr("mr.rating")} aria-label={tr("mr.rating")} disabled={busy||ratingLoading||!!ratingError} onClick={e=>open({kind:"rating",row:member},e.currentTarget)}><ChartNoAxesColumn size={17}/><span>{tr("mr.rating")}</span></button>
              <button title={tr(member.is_active?"Deactivate":"Reactivate")} aria-label={tr(member.is_active?"Deactivate":"Reactivate")} disabled={busy} onClick={()=>void changeMemberStatus(member)}>{member.is_active?<UserMinus size={17}/>:<UserCheck size={17}/>}</button>
            </div></li>)}</ul>
          <nav className="mr-pager" aria-label={tr("mr.pages")}><span>{tr("mr.range",{start:page.start,end:page.end,total:sorted.length})}</span><button disabled={page.page<=1} aria-label={tr("mr.prev")} onClick={()=>setPage(page.page-1)}><ChevronLeft/></button><b>{page.page} / {page.pages}</b><button disabled={page.page>=page.pages} aria-label={tr("mr.next")} onClick={()=>setPage(page.page+1)}><ChevronRight/></button></nav></>:<p className="mr-empty">{tr(statusTab==="active"?"ไม่พบสมาชิกปัจจุบันตามตัวกรองที่เลือก":"ไม่พบรายชื่อที่ไม่ใช้งานตามตัวกรองที่เลือก")}</p>}</>}
    </section>
    {surface?.kind==="export"&&<ExportDialog tab={memberStatusTabs.find(t=>t.value===statusTab)!.label}
      asOf={asOf} rows={sorted} allRows={selectRows(members,true)} selectRows={selectRows} onClose={close}
      onInvalid={()=>{close();setLoadError(true);setError("mr.exportInvalid");}}/>}
    {surface?.kind==="profile"&&<MemberProfile asOf={asOf} member={surface.row} onClose={close} resume={surface.resume} notice={notice} onEdit={resume=>{setNotice("");setSurface({kind:"editor",row:surface.row,resume});}} ratingDisabled={ratingLoading||!!ratingError} onRating={resume=>setSurface({kind:"rating",row:surface.row,resume})}/>}
    {surface?.kind==="editor"&&<MemberEditor asOf={asOf} lineupControl={lineupControl} lineupError={lineupError} member={surface.row} onClose={back} onSaved={saved} onRemoved={()=>setMembers(rows=>rows.map(m=>m.id===surface.row?.id?{...m,photo_url:null}:m))}/>}
    {surface?.kind==="rating"&&<AdminMemberRatingModal member={surface.row} initialRating={ratings[surface.row.id]??null} onClose={back} onSaved={rating=>setRatings(r=>{const next={...r};if(rating) next[surface.row.id]=rating;else delete next[surface.row.id];return next;})}/>}
  </main>;
}
