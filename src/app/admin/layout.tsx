import { activitiesEnabled } from "@/lib/activity-server";
import { AdminShell } from "@/components/admin-shell";
import "./admin.css";
import { AdminActionFeedbackProvider } from "@/components/admin-action-feedback";

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <AdminShell activities={activitiesEnabled()}><AdminActionFeedbackProvider>{children}</AdminActionFeedbackProvider></AdminShell>;
}
import { getCopy } from "@/i18n/admin-server";

export async function generateMetadata() {
  return { title: (await getCopy())("KSW Admin") };
}
