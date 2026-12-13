import { useLayoutEffect, useRef, type ReactNode } from "react";
import Image from "next/image";
import { ChartNoAxesColumn, Pencil, UserRound, X } from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { getMemberDisplayName, type ClubMember } from "@/lib/club-members";
import { fullName, shirtNumberDisplay } from "./member-register";

import { LoginEmail, MemberAges, MemberChip, useMemberDetail } from "./member-presentation";

export function MemberAvatar({member}: {member: ClubMember}) {
  return <span className="mr-avatar">{member.photo_url ? <Image unoptimized alt="" src={member.photo_url} width={72} height={72}/> : <UserRound aria-hidden="true"/>}</span>;
}

export type ProfilePosition = {action:"edit"|"rating"; top:number};

export function MemberProfile({member:m, onClose, onEdit, onRating, ratingDisabled, resume, notice, asOf}: {
  member: ClubMember; onClose:()=>void; onEdit:(position:ProfilePosition)=>void; onRating:(position:ProfilePosition)=>void; ratingDisabled:boolean;
  resume?:ProfilePosition; notice:string; asOf:Date;
}) {
  const tr=useCopy(), dialog=useRef<HTMLDialogElement>(null);
  const body=useRef<HTMLDivElement>(null);
  const clamped=useRef<number|null>(null);
  useLayoutEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    if(resume && body.current){
      body.current.scrollTop=resume.top;
      clamped.current=body.current.scrollTop;
      node.querySelector<HTMLButtonElement>(`[data-action="${resume.action}"]`)?.focus({preventScroll:true});
    }
    return ()=>node.close();
  },[resume]);
  const detail=useMemberDetail(m.id);
  useLayoutEffect(()=>{
    // Private details can expand the body after the first scroll restoration.
    const el=body.current;
    if(detail && el && resume && clamped.current!==null){
      if(Math.abs(el.scrollTop-clamped.current)<2)el.scrollTop=resume.top;
      clamped.current=null;
    }
  },[detail,resume]);
  const field=(key:"contact_email"|"jersey_name")=>detail?.fields ? detail.fields[key] : tr(detail?"mr.unavailable":"mr.loading");
  const group=(key:string, fields:[string,ReactNode][]) => <section><h3>{tr(key)}</h3><dl>{fields.map(([label,value])=>
    <div key={label}><dt>{tr(label)}</dt><dd>{value||"–"}</dd></div>)}</dl></section>;
  return <dialog className="mr-dialog mr-profile" ref={dialog} aria-labelledby="mr-profile-title" onCancel={e=>{e.preventDefault();onClose();}}>
    <div className="mr-panel"><header className="mr-dialog-head"><h2 id="mr-profile-title">{tr("mr.profile")}</h2><button aria-label={tr("Close")} onClick={onClose}><X/></button></header>
      <div className="mr-body" ref={body}>{notice&&<p role="status" className="mr-notice">{tr(notice)}</p>}<div className="mr-identity"><MemberAvatar member={m}/><div><h3>{getMemberDisplayName(m)}</h3><p>{fullName(m)}</p></div></div>
        {group("mr.general",[["First Name",m.first_name],["Last Name",m.last_name],["Nickname",m.nickname],["Public Display",getMemberDisplayName(m)],["ประเภทสมาชิก",<MemberChip key="type" tone={m.membership_type}/>],...(m.club_role==="member"?[]:[["บทบาทในสโมสร",<MemberChip key="role" tone={m.club_role}/>] as [string,ReactNode]]),["Phone",m.phone],["mr.contactEmail",field("contact_email")],["mr.loginEmail",<LoginEmail key="login" detail={detail}/>],["License No.",m.lawyer_license_no]])}
        {group("mr.football",[["Birth Date (B.E.)",[m.birth_day,m.birth_month,m.birth_year_be].some(Boolean)?[m.birth_day,m.birth_month,m.birth_year_be].map(v=>v==null?"–":String(v).padStart(2,"0")).join("/"):null],["Shirt No.",shirtNumberDisplay(m.shirt_number)],["mr.jersey",field("jersey_name")]])}
        <MemberAges asOf={asOf} year={m.birth_year_be} month={m.birth_month} day={m.birth_day}/>
        {group("mr.status",[["mr.status",<MemberChip key="active" tone={m.is_active?"active":"inactive"}/>],["Lineup",<MemberChip key="lineup" tone={m.lineup_enabled?"on":"off"}/>],["mr.created",m.created_at ? new Date(m.created_at).toLocaleDateString(tr.locale):null]])}
      </div><footer><div><button data-action="rating" disabled={ratingDisabled} onClick={()=>onRating({action:"rating",top:body.current?.scrollTop??0})}><ChartNoAxesColumn size={16}/>{tr("mr.rating")}</button><button data-action="edit" className="mc-primary" onClick={()=>onEdit({action:"edit",top:body.current?.scrollTop??0})}><Pencil size={16}/>{tr("Edit")}</button></div></footer></div>
  </dialog>;
}
