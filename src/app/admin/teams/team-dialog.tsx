"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Ellipsis, Pencil, Save, Trash2, Upload, X } from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { createTeam, deleteTeamById, updateTeam, uploadTeamLogo } from "./actions";
import { allowedLogoTypes, logoError, prepareLogo } from "./team-logo";
import { TeamLogo, TeamProfile } from "./team-card";
import type { RegistryTeam, TeamClass } from "./team-register-model";

export function TeamDialog({team,close,saved,deleted}:{team:RegistryTeam|null;close:()=>void;
  saved:(row:RegistryTeam)=>Promise<void>;deleted:()=>Promise<void>}) {
  const tr=useCopy(), dialog=useRef<HTMLDialogElement>(null), body=useRef<HTMLDivElement>(null);
  const editButton=useRef<HTMLButtonElement>(null),nameInput=useRef<HTMLInputElement>(null);
  const [editing,edit]=useState(!team),[busy,setBusy]=useState(false),lock=useRef(false);
  const [error,fail]=useState(""),[file,setFile]=useState<File|null>(null),[preview,setPreview]=useState("");
  const uploaded=useRef<{file:File;url:string}|null>(null), requestId=useRef("");
  const seed=()=>({name:team?.name??"",short:team?.short_name??"",logo:team?.logo_url??"",
    kind:team?.classification??"",ksw:!!team?.is_ksw,active:team?!!team.is_active:true});
  const [draft,setDraft]=useState(seed);
  const dirty=!!file||JSON.stringify(draft)!==JSON.stringify(seed());
  function patch<K extends keyof typeof draft>(key:K,value:typeof draft[K]){
    setDraft(d=>({...d,[key]:value}));fail("");
  }
  useLayoutEffect(()=>{
    const el=dialog.current!,v=window.visualViewport;
    const resize=()=>{el.style.setProperty("--tc-height",(v?.height??innerHeight)+"px");el.style.setProperty("--tc-top",(v?.offsetTop??0)+"px");};
    resize();v?.addEventListener("resize",resize);v?.addEventListener("scroll",resize);el.showModal();
    return ()=>{el.close();v?.removeEventListener("resize",resize);v?.removeEventListener("scroll",resize);};
  },[]);
  useEffect(()=>{
    if(!file)return;
    const src=URL.createObjectURL(file);
    const id=requestAnimationFrame(()=>setPreview(src));
    return ()=>{cancelAnimationFrame(id);URL.revokeObjectURL(src);};
  },[file]);
  function endEdit(){
    edit(false);setFile(null);setPreview("");uploaded.current=null;fail("");
    requestAnimationFrame(()=>editButton.current?.focus({preventScroll:true}));
  }
  function cancel(){
    if(lock.current || (editing && dirty && !window.confirm(tr("tc.discard"))))return;
    if(editing && team)endEdit();else close();
  }
  function beginEdit(){
    setDraft(seed());fail("");edit(true);
    requestAnimationFrame(()=>{if(body.current)body.current.scrollTop=0;nameInput.current?.focus({preventScroll:true});});
  }
  async function submit(event:FormEvent){
    event.preventDefault();if(lock.current)return;
    if(!team&&!draft.kind){fail("tc.choose");return;}
    lock.current=true;setBusy(true);fail("");
    try{
      let url=draft.logo.trim()||null;
      if(file){
        if(uploaded.current?.file===file)url=uploaded.current.url;
        else{
          const data=new FormData();data.set("file",await prepareLogo(file));data.set("shortName",draft.short.trim());data.set("teamId",team?.id??"");
          const res=await uploadTeamLogo(data);if(!res.ok||!res.publicUrl){fail(res.error||"Logo upload failed.");return;}
          url=res.publicUrl;uploaded.current={file,url};
        }
      }
      const kind=draft.kind as TeamClass|"";
      const payload={name:draft.name.trim(),short_name:draft.short.trim(),logo_url:url,is_ksw:draft.ksw,is_active:draft.active,
        ...(kind && kind!==team?.classification?{classification:kind}:{})};
      const id=team?.id || (requestId.current ||= crypto.randomUUID());
      const res=team?await updateTeam(id,payload):await createTeam(payload,id);
      if(!res.ok){fail("tc.savefail");return;}
      await saved({...payload,id,classification:kind||null,created_at:team?.created_at??null});
      if(team)endEdit();
    }catch(e){fail(e instanceof Error && /^(Logo could not be compressed|Logo is still larger)/.test(e.message)?e.message:"tc.savefail");}
    finally{lock.current=false;setBusy(false);}
  }
  async function remove(){
    if(!team || lock.current || !window.confirm(tr("ลบ {name} หรือไม่?",{name:team.name})))return;
    lock.current=true;setBusy(true);fail("");
    try{
      const res=await deleteTeamById(team.id);
      if(!res.ok){const msg=res.error??"";
        fail(msg.startsWith("This team is used in ")?"tc.played":msg.includes("linked to one or more competitions")?"tc.linked":msg||"tc.delFail");return;}
      await deleted();
    }catch{fail("tc.delFail");}finally{lock.current=false;setBusy(false);}
  }
  return <dialog className="tc-dialog" aria-labelledby="tc-dialog-title" ref={dialog} onCancel={e=>{e.preventDefault();cancel();}}>
    <div className="tc-panel"><header><h2 id="tc-dialog-title">{tr(editing?(team?"Edit Team":"Add Team"):"tc.profile")}</h2>
      <button type="button" aria-label={tr("Close")} disabled={busy} onClick={cancel}><X size={19}/></button></header>
    <div className="tc-body" ref={body}>{error&&<p role="alert" className="tc-alert">{tr(error)}</p>}
    {editing?<form id="tc-editor" onSubmit={submit}><fieldset disabled={busy}>
      <div className="tc-fields"><label>{tr("tc.name")}<input name="name" ref={nameInput} required value={draft.name} onChange={e=>patch("name",e.target.value)}/></label>
      <label>{tr("Short Name")}<input name="short_name" required value={draft.short} onChange={e=>patch("short",e.target.value)}/></label></div>
      <label>{tr("tc.kind")}<select name="classification" required={!team||!!team.classification} value={draft.kind} onChange={e=>patch("kind",e.target.value as TeamClass|"")}>
        <option value="" disabled={!team||!!team.classification}>{tr(team?"tc.unknown":"tc.choose")}</option><option value="real">{tr("tc.real")}</option><option value="test">{tr("tc.test")}</option></select></label>
      <label>{tr("Logo URL")}<input name="logo_url" value={draft.logo} onChange={e=>{patch("logo",e.target.value);setFile(null);setPreview("");uploaded.current=null;}}/></label>
      <div className="tc-upload"><TeamLogo url={file?preview:draft.logo}/><label><Upload size={16}/>{tr("tc.choosefile")}
        <input type="file" aria-label={tr("Upload Logo")} accept={allowedLogoTypes.join(",")} onChange={e=>{const f=e.target.files?.[0];if(!f)return;
          e.target.value="";const msg=logoError(f);if(msg){fail(msg);return;}fail("");setPreview("");setFile(f);uploaded.current=null;}}/></label>
        <small>{file?.name||"PNG · JPG · WebP · SVG"}</small></div>
      <div className="tc-checks"><label><input type="checkbox" checked={draft.ksw} onChange={e=>patch("ksw",e.target.checked)}/>{tr("tc.ksw")}</label>
      <label><input type="checkbox" checked={draft.active} onChange={e=>patch("active",e.target.checked)}/>{tr("tc.active")}</label></div>
    </fieldset></form>:team&&<TeamProfile team={team}/>}</div>
    <footer>{editing?<><button type="button" disabled={busy} onClick={cancel}>{tr("Cancel")}</button><button key="submit" className="mc-primary" type="submit" form="tc-editor" disabled={busy}><Save size={16}/>{tr(busy?"Saving...":"Save")}</button></>
      :<><details className="tc-more"><summary aria-label={tr("tc.more")}><Ellipsis size={19}/>{tr("tc.more")}</summary><button type="button" disabled={busy} onClick={()=>void remove()}><Trash2 size={15}/>{tr("Delete")}</button></details>
      <button key="edit" type="button" className="mc-primary" ref={editButton} disabled={busy} onClick={e=>{e.preventDefault();beginEdit();}}><Pencil size={16}/>{tr("Edit")}</button></>}</footer>
    </div></dialog>;
}
