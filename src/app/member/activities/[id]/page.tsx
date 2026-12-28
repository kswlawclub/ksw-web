import { firstAccessProof } from "@/lib/member-first-access";
import { FirstAccess } from "../../first-access";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { activitiesEnabled, activityDigest, answerStamp, memberActivity } from "@/lib/activity-server";
import { hubUnavailable, parseMemberTarget } from "@/lib/member-target";
import { HubRefresh } from "../../hub/hub-refresh";
import { ActivityPanel } from "./activity-panel";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "กิจกรรมชมรม | KSW L.C.", robots: { index:false, follow:false }, referrer:"no-referrer",
  openGraph: {title:"กิจกรรมชมรม | KSW L.C.",images:["https://kswlawyersclub.com/share/ksw-home-v1.jpg"]},
};

export default async function ActivityPage({params}:{params:Promise<{id:string}>}) {
  const {id} = await params;
  if (!activitiesEnabled() || !parseMemberTarget({kind:"activity",id})) notFound();
  if ((await headers()).has("next-router-prefetch")) return null;
  const digest = await activityDigest();
  if (!digest) redirect(hubUnavailable);
  const event = await memberActivity(id,digest);
  if (!event) notFound();
  const stamp = answerStamp(digest,id,event.mine?.version??0,event.version);
  return <>
    <HubRefresh/>
    <ActivityPanel key={stamp+event.as_of} initial={event} stamp={stamp}/>
    <FirstAccess proof={await firstAccessProof({ activity: id })}/>
  </>;
}
