import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/admin-server-auth";

// Preserve old bookmarks behind both the Admin proxy and the server guard.
export default async function LegacyRegisterPage() {
  await requireAdminSession();
  redirect("/admin/members");
}
