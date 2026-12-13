import { ArrowDownLeft, ArrowUpRight, BookOpen, Landmark, ReceiptText, Wallet } from "lucide-react";

const metrics = {
  opening: { label: "ยอดยกมา", Icon: Landmark, tone: "bg-amber-50 text-amber-800" },
  income: { label: "รายรับ", Icon: ArrowDownLeft, tone: "bg-emerald-50 text-emerald-800" },
  expense: { label: "รายจ่าย", Icon: ArrowUpRight, tone: "bg-rose-50 text-rose-800" },
  closing: { label: "ยอดคงเหลือ", Icon: Wallet, tone: "bg-white/10 text-amber-200" },
};

export function FinanceMetric({kind,value,translate}: {kind:keyof typeof metrics; value:string|null; translate?:(label:string)=>string}) {
  const {label,Icon,tone}=metrics[kind];
  const closing=kind==="closing";
  return <div data-metric={kind} data-wide={Boolean(value && value.length>9)} className={"min-w-0 rounded-md border px-4 py-3 "+(closing?"border-[#102c46] bg-[#102c46] text-white":"border-slate-200 bg-white text-[#102c46]")}>
    <dt className="flex items-center gap-2 text-sm font-medium"><span className={"grid size-7 shrink-0 place-items-center rounded "+tone}><Icon size={16} aria-hidden/></span>{translate ? translate(label) : label}</dt>
    <dd>{value===null?"—":"฿"+value}</dd>
  </div>;
}

export function FinanceEmpty({children,opening=false}:{children:React.ReactNode;opening?:boolean}) {
  const Icon=opening?BookOpen:ReceiptText;
  return <div className="flex items-center gap-3 border-y border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm text-slate-700">
    <Icon aria-hidden size={21} className="shrink-0 text-slate-500"/><p>{children}</p>
  </div>;
}
