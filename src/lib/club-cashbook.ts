export type CashKind = "opening" | "income" | "expense";
export type CashRow = {
  entry_id: string; revision: number; request_id: string;
  operation: "post" | "correct" | "cancel"; kind: CashKind;
  business_date: string; amount_satang: number; category: string; description: string;
  private_note: string; reason: string; recorded_at: string; actor: string; evidence_revision: number | null;
};

export function satang(value: string) {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) throw Error("จำนวนเงินต้องเป็นบาทและมีทศนิยมได้สองตำแหน่ง");
  const [baht, fraction = ""] = value.split(".");
  return Number(baht) * 100 + Number(fraction.padEnd(2, "0"));
}

export function money(value: bigint | number) {
  const n = BigInt(value);
  const abs = n < 0 ? -n : n;
  return (n < 0 ? "-" : "") + (abs / BigInt(100)).toLocaleString("en-US") + "." + String(abs % BigInt(100)).padStart(2, "0");
}

export function bangkokDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function validDate(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

export function cashStatement(history: CashRow[], period: string) {
  const latest = new Map<string, CashRow>();
  for (const row of history) {
    if ((latest.get(row.entry_id)?.revision ?? 0) < row.revision) latest.set(row.entry_id, row);
  }
  const entries = [...latest.values()].filter(row => row.operation !== "cancel")
    .sort((a,b) => a.business_date.localeCompare(b.business_date) || a.entry_id.localeCompare(b.entry_id));
  let opening = BigInt(0), income = BigInt(0), expense = BigInt(0);
  const rows: { entry: CashRow; balance: bigint }[] = [];
  const seed = entries.find(e => e.kind === "opening");
  const initialized = !!seed && seed.business_date.slice(0,period.length) <= period;
  if (!initialized) return {opening, income, expense, closing: opening, rows, seed, initialized};
  opening = BigInt(seed.amount_satang);
  for (const entry of entries) {
    if (entry.kind === "opening") continue;
    const amount = BigInt(entry.amount_satang);
    if (entry.business_date.slice(0,period.length) < period) {
      opening += entry.kind === "income" ? amount : -amount;
    } else if (entry.business_date.startsWith(period)) {
      if (entry.kind === "income") income += amount;
      else expense += amount;
      rows.push({ entry, balance: opening + income - expense });
    }
  }
  return {opening, income, expense, closing: opening + income - expense, rows, seed, initialized};
}
