import { AdminPageHeading } from "@/components/admin-page-heading";
import { getCopy } from "@/i18n/admin-server";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { bangkokDate, type CashRow } from "@/lib/club-cashbook";
import { Cashbook } from "./workspace";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const tr = await getCopy();
  await requireAdminSession();
  const result = await getSupabaseAdmin()?.rpc("club_cashbook_history");
  return <main className="fin-admin min-h-screen bg-slate-50 text-[#061426]">
    <div className="mc-outer"><AdminPageHeading title={tr("สมุดรับ–จ่ายเงินชมรม")}/></div>
    {Array.isArray(result?.data) && !result.error
      ? <Cashbook history={result.data as CashRow[]} today={bangkokDate()}/>
      : <p role="alert" className="mx-auto max-w-6xl p-6">{tr("โหลดสมุดรับ–จ่ายเงินชมรมไม่ได้ กรุณาลองโหลดหน้าใหม่")}</p>}
  </main>;
}
