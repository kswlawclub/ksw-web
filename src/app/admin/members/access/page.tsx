import { AdminPageHeading } from "@/components/admin-page-heading";
import { getCopy } from "@/i18n/admin-server";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { memberAccessEnabled } from "@/lib/member-access";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { intakeEnabled, intakeStatus } from "@/lib/email-intake-server";
import type { IntakeRequest } from "@/lib/email-intake";
import { AccessEditor, type Grant } from "./access-editor";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return { title: (await getCopy())("สิทธิ์เข้าใช้งานสมาชิก"), robots: { index: false, follow: false } };
}

type Db = NonNullable<ReturnType<typeof getSupabaseAdmin>>;
type GrantMetadata = { id: string; revision: string; user_id: string | null };

async function withCancelCandidates(db: Db, rows: Grant[], metadata: GrantMetadata[]) {
  const byId = new Map(metadata.map(g => [g.id, g]));
  const candidates = new Set<string>();
  // Metadata is only a presentation hint. The retirement RPC rechecks history under lock.
  for (let offset = 0; offset < rows.length; offset += 4) {
    await Promise.all(rows.slice(offset, offset + 4).map(async row => {
      const g = byId.get(row.id);
      if (!g || g.revision !== row.revision) return;
      if (row.status === "unbound" && g.user_id === null && !row.login_enabled && !row.finance_read) {
        candidates.add(row.id);
      } else if (row.status === "eligible" && g.user_id) {
        try {
          const { data, error } = await db.auth.admin.getUserById(g.user_id);
          const u = data?.user;
          if (!error && u?.id === g.user_id && u.email?.trim().toLowerCase() === row.email &&
            u.email_confirmed_at && !u.last_sign_in_at && !u.deleted_at && !u.new_email &&
            !u.is_anonymous && !u.is_sso_user && (!u.banned_until || Date.parse(u.banned_until) <= Date.now()) &&
            u.app_metadata?.ksw_enrollment_id === row.id) candidates.add(row.id);
        } catch { /* Without provider evidence, omit the cancellation control. */ }
      }
    }));
  }
  return rows.map(row => ({ ...row, cancelCandidate: candidates.has(row.id) }));
}

export default async function AccessPage() {
  const tr = await getCopy();
  await requireAdminSession();
  if (!memberAccessEnabled()) return <main className="mx-auto p-8">{tr("ยังไม่เปิดระบบสิทธิ์เข้าใช้งานสมาชิก")}</main>;
  const db = getSupabaseAdmin();
  const [members, grants, fresh, gate, requests] = await Promise.all([
    db?.from("club_members").select("id,nickname,is_active,membership_type").order("nickname"),
    db?.rpc("club_access_admin_list").returns<Grant[]>(),
    db?.from("club_access_grants").select("id,revision,user_id").eq("history_complete", true)
      .is("retired_at", null).returns<GrantMetadata[]>(),
    intakeStatus(),
    intakeEnabled() ? db?.rpc("club_intake_inbox").returns<IntakeRequest[]>() : null,
  ]);
  return <main className="mx-auto grid w-full min-w-0 max-w-4xl gap-5 px-4 py-8 text-slate-900 sm:px-6">
    <AdminPageHeading title={tr("mc.access")}/>
    {intakeEnabled() && (!gate || !Array.isArray(requests?.data) || requests.error) && <p role="alert">{tr("intake.unavailable")}</p>}
    {!db || !members?.data || !Array.isArray(grants?.data)
      ? <p role="alert">{tr("โหลดทะเบียนสิทธิ์ไม่ได้")}</p>
      : <AccessEditor intake={gate && Array.isArray(requests?.data) && !requests.error ? { ...gate, requests: requests.data } : undefined}
          members={members.data} rows={await withCancelCandidates(db, grants.data, fresh?.error ? [] : fresh?.data ?? [])} />}
  </main>;
}
