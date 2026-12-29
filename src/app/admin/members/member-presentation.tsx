import {useEffect,useState} from "react";
import Link from "next/link";
import {useCopy} from "@/i18n/admin-client";
import {clubRoleLabel,membershipTypeLabel,type ClubRole,type MembershipType} from "@/lib/club-members";
import {memberAges} from "./member-register";
import {readMemberDetail,type PrivateMemberDetail} from "./member-detail-actions";

export function useMemberDetail(id?:string) {
  const [snapshot,setSnapshot] = useState<{id:string;data:PrivateMemberDetail}>();
  useEffect(()=>{
    if (!id) return;
    let current=true;
    void readMemberDetail(id).then(data=>{if(current)setSnapshot({id,data});},()=>{
      if(current)setSnapshot({id,data:{fields:null,login:{status:"unavailable"}}});
    });
    return ()=>{current=false;};
  },[id]);
  return snapshot && snapshot.id===id ? snapshot.data : undefined;
}

export function LoginEmail({detail,separateLink=false}:{detail?:PrivateMemberDetail;separateLink?:boolean}) {
  const tr=useCopy();
  return <><span>{detail?.login.status==="linked"?detail.login.email:tr(detail ? "mr."+detail.login.status : "mr.loading")}</span>
    {!separateLink&&" · "}<Link className="mr-access-link" href="/admin/members/access">{tr("mr.access")}</Link></>;
}

type Tone = MembershipType | ClubRole | "active" | "inactive" | "on" | "off";
export function MemberChip({tone}:{tone:Tone}) {
  const tr=useCopy();
  const key=tone==="on"?"mr.inPool":tone==="off"?"mr.outPool":tone==="active"?"Active":tone==="inactive"?"Inactive":
    tone==="ordinary"||tone==="extraordinary"?membershipTypeLabel(tone):clubRoleLabel(tone);
  if(tone==="member") return null;
  return <span className="mr-chip" data-tone={tone}>{tr(key)}</span>;
}

function AgeMetric({label,short,value}:{label:string;short?:string;value:string}) {
  return <div title={short ? label : undefined}>
    <dt>{short ? <><span aria-hidden="true">{short}</span><span className="sr-only">{label}</span></> : label}</dt>
    <dd>{value}</dd>
  </div>;
}

export function MemberAges({year,month,day,asOf,compact=false,precision=compact?"months":"days"}:{
  year:string|number|null;month:string|number|null;day:string|number|null;asOf:Date;compact?:boolean;precision?:"months"|"days";
}) {
  const tr=useCopy(), {birthday,annual,nextAnnual,nextYear}=memberAges(year,month,day,asOf);
  const nextLabelYear=nextYear+(tr.locale==="th"?543:0), currentLabelYear=nextLabelYear-1;
  const yearLabel=(year:number)=>tr("mr.nextYearAge",{year});
  return <dl className={"mr-age-pair"+(compact?" mr-compact":"")}>
    <AgeMetric label={tr("mr.birthdayAge")} short={compact?tr("mr.nowShort"):undefined}
      value={birthday?tr(precision==="months"?"mr.ym":compact?"mr.shortYmd":"mr.ymd",birthday):"–"}/>
    <AgeMetric label={compact?yearLabel(currentLabelYear):tr("mr.yearAge")} short={compact?String(currentLabelYear).slice(-2):undefined}
      value={annual!==null?tr("mr.years",{years:annual}):"–"}/>
    <AgeMetric label={yearLabel(nextLabelYear)} short={compact?String(nextLabelYear).slice(-2):undefined}
      value={nextAnnual!==null?tr("mr.years",{years:nextAnnual}):"–"}/>
  </dl>;
}
