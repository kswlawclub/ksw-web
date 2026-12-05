"use client";

import { CalendarDays } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition, type ReactNode } from "react";

export function PeriodReport({period, label, options, metrics, children}: {
  period: string; label: string; options: ReactNode; metrics: ReactNode; children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, select] = useOptimistic(period);

  function changePeriod(value: string) {
    startTransition(() => {
      select(value);
      router.push("/club-finance?" + new URLSearchParams({period: value}), {scroll: false});
    });
  }

  return <>
    <section aria-labelledby="period-summary">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h2 id="period-summary" className="text-xl font-bold">สรุปรายรับ–รายจ่าย</h2>
          <p role="status" className="text-sm text-slate-600">{pending ? "กำลังโหลดงวด…" : label}</p></div>
        <label className="grid min-w-0 max-w-full gap-1 text-xs font-semibold">ช่วงเวลา
          <span className="flex items-center gap-2 rounded-lg border border-slate-400 bg-white px-3">
            <CalendarDays size={16} aria-hidden/>
            <select name="period" value={selected} onChange={e => changePeriod(e.currentTarget.value)}
              className="min-h-11 min-w-0 bg-transparent text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102c46]">
              {options}
            </select>
          </span>
        </label>
      </div>
      <div className={pending ? "invisible" : undefined}>{metrics}</div>
    </section>
    <div className={pending ? "invisible" : undefined}>{children}</div>
  </>;
}
