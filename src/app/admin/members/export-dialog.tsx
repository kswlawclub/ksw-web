import { useLayoutEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { listRegisterMembers, type RegisterMember } from "./lineup-actions";
import { registerDay } from "./member-register";
import { bangkokYearBE, referenceYears } from "@/app/lineup-builder/tactical-age";
import { readExportDetails } from "./export-actions";
import { columns, presets, privateFields, registerCsv, standard, type Column, type ExportDetail } from "./register-export";

type Props = {
  tab: string;
  asOf: Date;
  rows: RegisterMember[];
  allRows: RegisterMember[];
  selectRows: (members: RegisterMember[], both: boolean) => RegisterMember[];
  onClose: () => void;
  onInvalid: () => void;
};

export function ExportDialog({tab, asOf, rows, allRows, selectRows, onClose, onInvalid}: Props) {
  const tr = useCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  const [both,setBoth] = useState(false);
  const [selected,setSelected] = useState<Column[]>(standard);
  const [pending,setPending] = useState(false);
  const preview = both ? allRows : rows;
  const [chosenYear, setChosenYear] = useState<number | null>(null);
  const currentBE = bangkokYearBE(asOf);
  const years = referenceYears(currentBE);
  const referenceBE = chosenYear !== null && years.includes(chosenYear) ? chosenYear : currentBE;
  const showYear = selected.includes("referenceAge");

  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  async function download() {
    if (pending || !selected.length || !preview.length) return;
    setPending(true);
    try {
      // Re-enter the same guarded Server Action, including #181 resolution.
      const result = await listRegisterMembers();
      if (!dialog.current?.open) return;
      const now = new Date();
      if (!result.ok || registerDay(now) !== registerDay(asOf)) return onInvalid();
      const fresh = selectRows(result.members, both);
      if (JSON.stringify(fresh) !== JSON.stringify(preview)) return onInvalid();
      const fields = privateFields(selected);
      let details: ExportDetail[] = [];
      if (fields.length) {
        const expected = fresh.map(({id, updated_at, lineup_enabled, lineup_revision}) =>
          ({id, updated_at, lineup_enabled, lineup_revision}));
        const extra = await readExportDetails(expected, fields);
        if (!dialog.current?.open) return;
        if (!extra.ok || registerDay(new Date()) !== registerDay(asOf)) return onInvalid();
        details = extra.details;
      }
      const csv = registerCsv(fresh, selected, now, tr, referenceBE, details);
      const url = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8"}));
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = "ksw-members-registration-" + registerDay(now) + ".csv";
        document.body.appendChild(link);
        link.click();
        link.remove();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      onClose();
    } catch {
      if (dialog.current?.open) onInvalid();
    }
  }

  return <dialog className="mr-dialog mr-export" ref={dialog} aria-labelledby="mr-export-title"
    onCancel={e=>{e.preventDefault();onClose();}}>
    <div className="mr-panel">
      <header className="mr-dialog-head">
        <h2 id="mr-export-title">{tr("mr.export")}</h2>
        <button aria-label={tr("Close")} onClick={onClose}><X size={20}/></button>
      </header>
      <div className="mr-body">
        <fieldset disabled={pending}>
          <legend>{tr("mr.scope")}</legend>
          <div className="mr-scope">
            {([false,true] as const).map(all=><label key={String(all)}>
              <input name="scope" type="radio" checked={all===both} onChange={()=>setBoth(all)}/>
              <span>{tr(all?"mr.both":tab)}</span>
              <strong>{(all?allRows:rows).length}</strong>
            </label>)}
          </div>
          <p>{tr("mr.matching")}</p>
        </fieldset>
        <fieldset disabled={pending}>
          <legend>{tr("mr.fields")}</legend>
          <div className="mr-presets">
            {presets.map(({label, fields})=><button key={label}
              aria-pressed={selected.length === fields.length && fields.every(key=>selected.includes(key))}
              onClick={()=>setSelected(fields)}>{tr(label)}</button>)}
          </div>
          {showYear && <label className="mr-reference">{tr("mr.referenceYear")}
            <select value={referenceBE} onChange={e=>setChosenYear(Number(e.target.value))}>
              {years.map(year=><option key={year} value={year}>{year}</option>)}
            </select>
          </label>}
          <div className="mr-bulk">
            <button onClick={()=>setSelected(columns.map(([key])=>key))}>{tr("mr.selectAll")}</button>
            <button onClick={()=>setSelected([])}>{tr("Clear All")}</button>
          </div>
          <div className="mr-choices">
            {columns.map(([key,label])=><label key={key}>
              <input type="checkbox" value={key} checked={selected.includes(key)}
                onChange={e=>setSelected(e.target.checked?[...selected,key]:selected.filter(c=>c!==key))}/>
              {tr(label)}
            </label>)}
          </div>
        </fieldset>
      </div>
      <footer>
        {selected.includes("contactEmail") && <p className="mr-contact-note" role="status">{tr("mr.contactNotice")}</p>}
        <div>
          <p aria-live="polite">{tr("mr.exportSummary",{rows:preview.length,selected:selected.length,total:columns.length})}
            {showYear && <strong>{tr("mr.selectedYear",{year:referenceBE})}</strong>}
          </p>
          <button className="mc-primary" disabled={pending || !selected.length || !preview.length} onClick={download}>
            <Download size={16}/>{tr(pending?"mr.checking":"mr.download")}
          </button>
        </div>
      </footer>
    </div>
  </dialog>;
}
