import type { CashKind } from "./club-cashbook";

export const categoriesByKind: Record<CashKind, readonly string[]> = {
  opening: ["ยอดตั้งต้น"],
  income: ["เงินสนับสนุนทั่วไป", "เงินสนับสนุนจากผู้สนับสนุน (Sponsor)", "เงินสมทบกิจกรรมชมรม", "เงินรางวัลการแข่งขัน", "รายรับอื่น ๆ"],
  expense: ["ค่าเช่าสนามกีฬา", "ค่าลงทะเบียนการแข่งขัน", "ค่าอุปกรณ์กีฬาและเครื่องแต่งกาย", "ค่าอาหารและเครื่องดื่ม", "ค่าเดินทาง", "ค่าใช้จ่ายในการจัดกิจกรรมชมรม", "รายจ่ายอื่น ๆ"],
};

export function memberCategory(kind: CashKind, category: string) {
  return kind !== "opening" && categoriesByKind[kind].includes(category) ? category : "หมวดอื่น (รายการเดิม)";
}

export type RegisterRow = {
  date: string; description: string; category: string; income: boolean; amount: string; balance: string;
};
export type Filters = { type: string; category: string; search: string };
export const emptyFilters: Filters = { type: "", category: "", search: "" };
export const pageSize = 25;

export function pageBounds(count: number, requested: number) {
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const page = Math.max(1, Math.min(pages, requested));
  const offset = (page - 1) * pageSize;
  return { page, pages, offset, end: Math.min(count, offset + pageSize) };
}

export function filterRegister<T extends RegisterRow>(rows: readonly T[], filter: Filters) {
  const typed = filter.type ? rows.filter(r => r.income === (filter.type === "income")) : rows;
  const categories = [...new Set(typed.map(r => r.category))].sort();
  const category = categories.includes(filter.category) ? filter.category : "";
  const query = filter.search.trim().toLowerCase();
  const active = Boolean(filter.type || category || query);
  const matched = typed.filter(r => (!category || r.category === category) &&
    (!query || r.description.toLowerCase().includes(query)));
  let income = BigInt(0), expense = BigInt(0);
  if (active) for (const row of matched) {
    // amount is money()'s fixed two-decimal string. Never pass through floating point.
    const satang = BigInt(row.amount.replace(/[,.]/g, ""));
    if (row.income) income += satang;
    else expense += satang;
  }
  return { matched, categories, category, active, income, expense };
}
