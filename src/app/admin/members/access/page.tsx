import { AdminPageHeading } from "@/components/admin-page-heading";
import { getCopy } from "@/i18n/admin-server";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { memberAccessEnabled } from "@/lib/member-access";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { intakeEnabled, intakeStatus } from "@/lib/email-intake-server";
import type { IntakeRequest } from "@/lib/email-intake";
import { AccessEditor } from "./access-editor";
import type { Grant } from "./sign-in";
import { readReceipts, registryRows, type GrantMetadata } from "./sign-in-server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return { title: (await getCopy())("สิทธิ์เข้าใช้งานสมาชิก"), robots: { index: false, follow: false } };
}

export default async function AccessPage() {
  const tr = await getCopy();
  await requireAdminSession();
  if (!memberAccessEnabled()) return <main className="mx-auto p-8">{tr("ยังไม่เปิดระบบสิทธิ์เข้าใช้งานสมาชิก")}</main>;
  const db = getSupabaseAdmin();
  const [members, grants, metadata, receipts, gate, requests] = await Promise.all([
    db?.from("club_members").select("id,nickname,is_active,membership_type").order("nickname"),
    db?.rpc("club_access_admin_list").returns<Grant[]>(),
    db?.from("club_access_grants").select("id,revision,user_id,history_complete")
      .is("retired_at", null).returns<GrantMetadata[]>(),
    readReceipts(db),
    intakeStatus(),
    intakeEnabled() ? db?.rpc("club_intake_inbox").returns<IntakeRequest[]>() : null,
  ]);
  return <main className="mx-auto grid w-full min-w-0 max-w-4xl gap-5 px-4 py-8 text-slate-900 sm:px-6">
    <AdminPageHeading title={tr("mc.access")}/>
    {intakeEnabled() && (!gate || !Array.isArray(requests?.data) || requests.error) && <p role="alert">{tr("intake.unavailable")}</p>}
    {!db || !members?.data || members.error || grants?.error || !Array.isArray(grants?.data)
      ? <p role="alert">{tr("โหลดทะเบียนสิทธิ์ไม่ได้")}</p>
      : <AccessEditor intake={gate && Array.isArray(requests?.data) && !requests.error ? { ...gate, requests: requests.data } : undefined}
          members={members.data} rows={await registryRows(db, grants.data, members.data,
            metadata?.error || !Array.isArray(metadata?.data) ? [] : metadata.data, receipts)}
          asOf={new Date().toISOString()} />}
  </main>;
}
