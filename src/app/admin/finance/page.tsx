import Link from "next/link";
import { requireAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { bangkokDate, type CashRow } from "@/lib/club-cashbook";
import { Cashbook } from "./workspace";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  await requireAdminSession();
  const result = await getSupabaseAdmin()?.rpc("club_cashbook_history");
  return <main className="min-h-screen bg-slate-50 text-[#061426]">
    <header className="bg-[#061426] px-4 py-6 text-white">
      <div className="mx-auto max-w-6xl"><Link className="text-sm text-amber-200 underline" href="/admin">KSW Admin</Link>
        <h1 className="mt-3 text-2xl font-bold">สมุดรับ–จ่ายเงินชมรม</h1></div>
    </header>
    {Array.isArray(result?.data) && !result.error
      ? <Cashbook history={result.data as CashRow[]} today={bangkokDate()}/>
      : <p role="alert" className="mx-auto max-w-6xl p-6">โหลดสมุดรับ–จ่ายเงินชมรมไม่ได้ กรุณาลองโหลดหน้าใหม่</p>}
  </main>;
}
