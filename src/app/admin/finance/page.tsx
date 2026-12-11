import { getCopy } from "@/i18n/admin-server";
import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { bangkokDate, type CashRow } from "@/lib/club-cashbook";
import { Cashbook } from "./workspace";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const tr = await getCopy();
  await requireAdminSession();
  const result = await getSupabaseAdmin()?.rpc("club_cashbook_history");
  return <main className="min-h-screen bg-slate-50 text-[#061426]">
    <header className="border-b-2 border-[#caa24c] bg-[#102c46] text-white">
      <div className="mx-auto max-w-6xl px-4 py-5 sm:px-8"><Link className="inline-flex items-center gap-2 text-sm font-medium text-amber-200 hover:underline" href="/admin"><ArrowLeft size={15} aria-hidden/>{tr("KSW Admin")}</Link>
        <h1 className="mt-2 flex items-center gap-3 text-2xl font-bold"><BookOpen size={24} aria-hidden className="shrink-0 text-[#f4d58a]"/>{tr("สมุดรับ–จ่ายเงินชมรม")}</h1></div>
    </header>
    {Array.isArray(result?.data) && !result.error
      ? <Cashbook history={result.data as CashRow[]} today={bangkokDate()}/>
      : <p role="alert" className="mx-auto max-w-6xl p-6">{tr("โหลดสมุดรับ–จ่ายเงินชมรมไม่ได้ กรุณาลองโหลดหน้าใหม่")}</p>}
  </main>;
}
