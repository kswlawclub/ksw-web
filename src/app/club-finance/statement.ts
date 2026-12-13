import "server-only";
import { getAdminSession } from "@/lib/admin-server-auth";
import { currentMemberAccess } from "@/lib/member-access";
import { redirect } from "next/navigation";
import { bangkokDate, cashStatement, money, type CashRow } from "@/lib/club-cashbook";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { memberCategory } from "@/lib/finance-register";

export async function readPreview(requested: string | string[] | undefined) {
  if (!(await getAdminSession()) && !(await currentMemberAccess())?.finance) redirect("/member");
  try {
    const result = await getSupabaseAdmin()?.rpc("club_cashbook_history");
    if (result?.error || !Array.isArray(result?.data)) return null;
    const history: CashRow[] = result.data;
    const today = bangkokDate();
    const period = requested === "all" ? "" : typeof requested === "string" &&
      /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(requested) ? requested : today.slice(0,7);
    const all = cashStatement(history, "");
    const statement = period ? cashStatement(history, period) : all;
    // A full business-date period carries earlier effective entries forward and
    // includes today's movements, after cashStatement has resolved revisions.
    const current = cashStatement(history, today);
    // Only effective dates go into the picker, never superseded or cancelled history.
    const dates = [today, ...(all.seed ? [all.seed.business_date] : []), ...all.rows.map(r=>r.entry.business_date)];
    const choices = (length: number) => [...new Set([...dates,period].filter(d=>d.length>=length).map(d=>d.slice(0,length)))].sort().reverse();
    return {
      current: { date: today, balance: current.initialized ? money(current.closing) : null },
      period: period || "all", years: choices(4), months: choices(7),
      initialized: statement.initialized, hasOpening: !!all.seed,
      closing: money(statement.closing), opening: money(statement.opening),
      income: money(statement.income), expense: money(statement.expense),
      rows: statement.rows.map(({entry,balance})=>({
        date: entry.business_date, description: entry.description,
        category: memberCategory(entry.kind, entry.category),
        income: entry.kind === "income", amount: money(entry.amount_satang), balance: money(balance),
      })),
    };
  } catch {
    return null;
  }
}
