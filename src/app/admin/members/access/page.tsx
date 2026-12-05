import { requireAdminSession } from "@/lib/admin-server-auth";
import { memberAccessEnabled } from "@/lib/member-access";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { AccessEditor, type Grant } from "./access-editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "สิทธิ์เข้าใช้งานสมาชิก", robots: { index: false, follow: false } };

export default async function AccessPage() {
  await requireAdminSession();
  if (!memberAccessEnabled()) return <main className="mx-auto p-8" lang="th">ยังไม่เปิดระบบสิทธิ์เข้าใช้งานสมาชิก</main>;
  const db = getSupabaseAdmin();
  const [members, grants] = await Promise.all([
    db?.from("club_members").select("id,nickname,is_active").order("nickname"),
    db?.rpc("club_access_admin_list").returns<Grant[]>(),
  ]);
  return <main lang="th" className="mx-auto grid w-full min-w-0 max-w-4xl gap-5 px-4 py-8 text-slate-900 sm:px-6">
    <h1 className="text-2xl font-bold">{metadata.title}</h1>
    {!members?.data || !Array.isArray(grants?.data)
      ? <p role="alert">โหลดทะเบียนสิทธิ์ไม่ได้</p>
      : <AccessEditor members={members.data} rows={grants.data} />}
  </main>;
}
