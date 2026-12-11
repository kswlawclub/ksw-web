import { AdminActionFeedbackProvider } from "@/components/admin-action-feedback";

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <AdminActionFeedbackProvider>{children}</AdminActionFeedbackProvider>;
}
import { getCopy } from "@/i18n/admin-server";

export async function generateMetadata() {
  return { title: (await getCopy())("KSW Admin") };
}
