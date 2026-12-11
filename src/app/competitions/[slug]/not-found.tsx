import Link from "next/link";
import { getCopy } from "@/i18n/public-server";

export default async function CompetitionNotFound() {
  const tr = await getCopy();
  return <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-16 text-[#102c46]">
    <p className="text-sm font-semibold text-[#805c1d]">404</p>
    <h1 className="mt-2 text-2xl font-bold">{tr("ไม่พบรายการแข่งขัน")}</h1>
    <Link href="/competitions" className="mt-4 inline-flex min-h-11 items-center underline">{tr("กลับไปที่บันทึกการแข่งขัน")}</Link>
  </main>;
}
