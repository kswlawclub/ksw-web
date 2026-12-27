import { notFound } from "next/navigation";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { activitiesEnabled, adminActivities } from "@/lib/activity-server";
import { ActivityCenter } from "./activity-center";

export const dynamic = "force-dynamic";
export const metadata = { title:"Activity Center | KSW",robots:{index:false,follow:false} };

export default async function AdminActivitiesPage() {
  await requireAdminSession();
  if (!activitiesEnabled()) notFound();
  return <ActivityCenter initial={await adminActivities()} />;
}
