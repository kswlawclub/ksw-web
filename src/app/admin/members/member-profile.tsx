import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { ChartNoAxesColumn, Pencil, UserRound, X } from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { getMemberDisplayName, type ClubMember } from "@/lib/club-members";
import { fullName, shirtNumberDisplay } from "./member-register";

import { LoginEmail, MemberAges, MemberChip, useMemberDetail } from "./member-presentation";

export function MemberAvatar({member,onPhotoError}: {member: ClubMember;onPhotoError?:()=>void}) {
  return <span className="mr-avatar">{member.photo_url ? <Image unoptimized alt="" src={member.photo_url} width={72} height={72} onError={onPhotoError}/> : <UserRound aria-hidden="true"/>}</span>;
}

function Detail({label,children}:{label:string;children:ReactNode}) {
  return <div><dt>{label}</dt><dd>{children || "–"}</dd></div>;
}

export type ProfilePosition = {action:"edit"|"rating"; top:number};

export function MemberProfile({member:m, onClose, onEdit, onRating, ratingDisabled, resume, notice, asOf}: {
  member: ClubMember; onClose:()=>void; onEdit:(position:ProfilePosition)=>void; onRating:(position:ProfilePosition)=>void; ratingDisabled:boolean;
  resume?:ProfilePosition; notice:string; asOf:Date;
}) {
  const tr=useCopy(), dialog=useRef<HTMLDialogElement>(null);
  const body=useRef<HTMLDivElement>(null);
  const clamped=useRef<number|null>(null);
  const [failedPhoto,setFailedPhoto]=useState<string|null>(null);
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
  const name=getMemberDisplayName(m),legalName=fullName(m);
  const birth=[m.birth_day,m.birth_month,m.birth_year_be];
  return <dialog className="mr-dialog mr-profile" ref={dialog} aria-labelledby="mr-profile-title" onCancel={e=>{e.preventDefault();onClose();}}>
    <div className="mr-panel"><header className="mr-dialog-head"><h2 id="mr-profile-title">{tr("mr.profile")}</h2><button aria-label={tr("Close")} onClick={onClose}><X/></button></header>
      <div className="mr-body" ref={body}>
        {notice&&<p role="status" className="mr-notice">{tr(notice)}</p>}
        <div className="mr-profile-identity">
          <MemberAvatar member={m.photo_url===failedPhoto?{...m,photo_url:null}:m} onPhotoError={()=>setFailedPhoto(m.photo_url)}/>
          <div><h3>{name}</h3>{legalName!==name&&<p>{legalName}</p>}
            <div className="mr-profile-badges"><MemberChip tone={m.membership_type}/><MemberChip tone={m.club_role}/></div>
          </div>
          <dl className="mr-profile-shirt"><Detail label={tr("Shirt No.")}>{shirtNumberDisplay(m.shirt_number)}</Detail></dl>
        </div>
        <MemberAges compact precision="days" asOf={asOf} year={m.birth_year_be} month={m.birth_month} day={m.birth_day}/>
        <dl className="mr-profile-details">
          <Detail label={tr("Nickname")}>{m.nickname && m.nickname===name?tr("mr.sameName"):m.nickname}</Detail>
          <Detail label={tr("Birth Date (B.E.)")}>{birth.some(Boolean)?birth.map(v=>v==null?"–":String(v).padStart(2,"0")).join("/"):null}</Detail>
          <Detail label={tr("mr.jersey")}>{field("jersey_name")}</Detail>
          <Detail label={tr("License No.")}>{m.lawyer_license_no}</Detail>
          <Detail label={tr("Phone")}>{m.phone}</Detail>
          <Detail label={tr("mr.created")}>{m.created_at?new Date(m.created_at).toLocaleDateString(tr.locale):null}</Detail>
          <Detail label={tr("mr.contactEmail")}>{field("contact_email")}</Detail>
          <Detail label={tr("mr.loginEmail")}><LoginEmail detail={detail} separateLink/></Detail>
        </dl>
        <dl className="mr-profile-status">
          <Detail label={tr("mr.status")}><MemberChip tone={m.is_active?"active":"inactive"}/></Detail>
          <Detail label={tr(m.is_active?"mr.pool":"mr.poolStored")}><MemberChip tone={m.lineup_enabled?"on":"off"}/></Detail>
        </dl>
      </div><footer><div><button data-action="rating" disabled={ratingDisabled} onClick={()=>onRating({action:"rating",top:body.current?.scrollTop??0})}><ChartNoAxesColumn size={16}/>{tr("mr.rating")}</button><button data-action="edit" className="mc-primary" onClick={()=>onEdit({action:"edit",top:body.current?.scrollTop??0})}><Pencil size={16}/>{tr("Edit")}</button></div></footer></div>
  </dialog>;
}
