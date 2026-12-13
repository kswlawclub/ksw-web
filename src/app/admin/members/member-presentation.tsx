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

export function LoginEmail({detail}:{detail?:PrivateMemberDetail}) {
  const tr=useCopy();
  return <><span>{detail?.login.status==="linked"?detail.login.email:tr(detail ? "mr."+detail.login.status : "mr.loading")}</span>
    {" · "}<Link className="mr-access-link" href="/admin/members/access">{tr("mr.access")}</Link></>;
}

type Tone = MembershipType | ClubRole | "active" | "inactive" | "on" | "off";
export function MemberChip({tone}:{tone:Tone}) {
  const tr=useCopy();
  const key=tone==="on"?"Available":tone==="off"?"Hidden":tone==="active"?"Active":tone==="inactive"?"Inactive":
    tone==="ordinary"||tone==="extraordinary"?membershipTypeLabel(tone):clubRoleLabel(tone);
  if(tone==="member") return null;
  return <span className="mr-chip" data-tone={tone}>{tr(key)}</span>;
}

export function MemberAges({year,month,day,asOf,compact=false}:{
  year:string|number|null;month:string|number|null;day:string|number|null;asOf:Date;compact?:boolean;
}) {
  const tr=useCopy(), {birthday,annual,nextAnnual,nextYear}=memberAges(year,month,day,asOf);
  return <dl className={"mr-age-pair"+(compact?" mr-compact":"")}>
    <div><dt>{tr("mr.birthdayAge")}</dt><dd>{birthday?tr(compact?"mr.ym":"mr.ymd",birthday):"–"}</dd></div>
    <div><dt>{tr("mr.yearAge")}</dt><dd>{annual!==null?tr("mr.years",{years:annual}):"–"}</dd></div>
    <div><dt>{tr("mr.nextYearAge",{year:tr.locale==="th"?nextYear+543:nextYear})}</dt><dd>{nextAnnual!==null?tr("mr.years",{years:nextAnnual}):"–"}</dd></div>
  </dl>;
}
