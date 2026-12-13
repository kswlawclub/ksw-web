"use client";

import { useState } from "react";
import { Shield } from "lucide-react";
import Image from "next/image";
import { useCopy } from "@/i18n/admin-client";
import type { RegistryTeam } from "./team-register-model";

export function TeamLogo({url}:{url:string|null}){
  const [broken,setBroken]=useState("");
  return <span className="tc-logo">{url && broken!==url
    ? <Image unoptimized width={48} height={48} src={url} alt="" onError={()=>setBroken(url)}/>
    : <Shield size={22} aria-hidden="true"/>}</span>;
}

export function Tag({value}:{value:string}){
  const tr=useCopy();
  return <span className="tc-tag" data-value={value}>{tr("tc."+value)}</span>;
}
export function teamDate(value:string|null,locale:string){
  if(!value)return "–";
  const date=new Date(value);return Number.isNaN(date.getTime())?"–":new Intl.DateTimeFormat(locale,{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"}).format(date);
}
export function TeamProfile({team:t}:{team:RegistryTeam}){
  const tr=useCopy();
  return <><div className="tc-identity"><TeamLogo url={t.logo_url}/><div><h3>{t.name}</h3><small>{t.short_name}</small></div></div>
    <dl className="tc-facts"><div><dt>{tr("tc.kind")}</dt><dd><Tag value={t.classification??"unknown"}/></dd></div>
    <div><dt>{tr("tc.affiliation")}</dt><dd>{tr(t.is_ksw?"tc.ksw":"tc.general")}</dd></div>
    <div><dt>{tr("tc.status")}</dt><dd><Tag value={t.is_active?"active":"inactive"}/></dd></div>
    <div><dt>{tr("tc.created")}</dt><dd>{teamDate(t.created_at,tr.locale)}</dd></div></dl></>;
}
