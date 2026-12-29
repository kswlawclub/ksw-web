import { useState, type ReactNode, type RefObject } from "react";
import type { translator } from "@/i18n/locale";
import { assignedBand, bands, canCover, checkQuotas, profiles, updateBoard,
  type Band, type Board, type BoardAction, type Quotas, type RosterBands } from "./studio-rules";
import css from "./cup.module.css";

type Text = ReturnType<typeof translator>;
type Copy = { t: Text };
export function bandName(t: Text, id: Band | null) {
  if (!id) return t("Unresolved");
  const band = bands[id - 1];
  return "B" + id + " · " + band.label + " · " + t(band.color);
}

function warning(t: Text, row: Quotas["totals"][number]) {
  return t(row.minimum ? "Short {n}" : "Over {n}", { n: row.violation });
}

function stateText(t: Text, result: Quotas, preview = false) {
  if (result.met) return t("XI meets age quotas only");
  return [
    !result.keeper && t("GK missing"),
    result.missing > 0 && t("{n} outfield missing", { n: result.missing }),
    result.unknown > 0 && t("Unknown age {n}", { n: result.unknown }),
    ...(preview ? result.totals.filter(row => row.violation).map(row =>
      "B" + row.id + " " + warning(t, row)) : []),
  ].filter(Boolean).join(" · ");
}

export function QuotaSummary({ t, result, onRules, trigger }: Copy & {
  result: Quotas; onRules: () => void; trigger: RefObject<HTMLButtonElement | null>;
}) {
  const state = stateText(t, result);
  return <section className={css.quotas} aria-label={t("Age quotas")} id="cup-quotas">
    <div className={css.heading}>
      <div><strong>{t("Lawyers Cup 28 · General")}</strong>
        <p>{t("BE {year} · Pre-match plan", { year: profiles.cup28.year })}</p></div>
      <button type="button" ref={trigger} aria-haspopup="dialog" onClick={onRules}>{t("Rules")}</button>
    </div>
    <div role="status" aria-atomic="true">
      <ol className={css.grid}>
        {result.totals.map(row => <li key={row.id} data-band={row.id} data-alert={row.violation || undefined}>
          <span><b>B{row.id}</b> {row.label}</span>
          <small>{t(row.color)}</small>
          <strong>{row.count} / {t(row.minimum ? "Min {n}" : "Max {n}", { n: row.limit })}</strong>
          {row.violation > 0 && <em>{warning(t, row)}</em>}
        </li>)}
      </ol>
      {state && <p className={css.status} data-met={result.met}>{state}</p>}
    </div>
  </section>;
}

export function RuleKey({ t }: Copy) {
  return <div className={css.rules}>
    <p>{t("Age is 2570 minus BE birth year. Choose the natural band or a younger one.")}</p>
    <p>{t("One GK of any age, excluded from the ten outfield places.")}</p>
    <table>
      <thead><tr><th>{t("Assigned band")}</th><th>{t("Wristband")}</th><th>{t("After leaving")}</th></tr></thead>
      <tbody>
        {bands.map(row => <tr key={row.id}>
          <th scope="row">B{row.id} · {row.label}</th>
          <td data-band={row.id}>{t(row.color)}</td>
          <td>{t(row.rolling ? "Rolling subs" : "No reentry")}</td>
        </tr>)}
        <tr><th scope="row">GK</th><td>—</td><td>{t("GK return only")}</td></tr>
      </tbody>
    </table>
    <p>{t("The assigned band sets the return rule. An older substitute taking a younger band during play stays in it for the match. The natural band returns next match.")}</p>
    <p>{t("Switching modes keeps outfield choices. Moving to GK or leaving the XI clears that choice. Reload starts a new plan.")}</p>
    <p>{t("This plan cannot verify match history, reentry, referee clearance, licensing or professional and representative player limits.")}</p>
  </div>;
}

export type Filter = "all" | "keeper" | Band;
export function ReplacementFilter({ t, target, keeper, value, onChange }: Copy & {
  target: Band | null; keeper: boolean; value: Filter; onChange: (value: Filter) => void;
}) {
  return <label className={css.filter}>
    <span>{t("Available replacements")}{keeper ? " · GK" : target && " · B" + target}</span>
    <select value={value} onChange={event => {
      const choice = event.target.value;
      onChange(choice === "all" || choice === "keeper" ? choice : Number(choice) as Band);
    }}>
      <option value="all">{t("All players")}</option>
      {keeper ? <option value="keeper">{t("Available only")}</option> :
        bands.map(b => <option key={b.id} value={b.id}>
          {t("Cover {band}", { band: "B" + b.id + " · " + b.label })}
        </option>)}
    </select>
  </label>;
}

export function CupOption({ t, board, roster, slot, from, id, name, filter, onApply, children }: Copy & {
  board: Board; roster: RosterBands; slot: number; from: number; id: string;
  name: string; filter: Filter; onApply: (action: BoardAction) => void; children: ReactNode;
}) {
  const keeper = slot === 0;
  const natural = roster.get(id) ?? null;
  const current = from === slot;
  const transfer = from !== -1 && !current;
  const replacing = Boolean(board.current.selectedPlayers[slot]);
  const assigned = assignedBand(board, roster, id);
  const initial = typeof filter === "number" ? filter : current ? assigned : natural;
  const [choice, setChoice] = useState(initial);
  // Swaps carry the existing outfield band. A departing GK starts at natural age.
  const target = keeper ? null : transfer && from > 0 ? assigned : choice;
  const action: BoardAction = transfer ? { type: "swap", id, slot, from }
    : { type: "place", slot, id, natural, band: target };
  const preview = checkQuotas(updateBoard(board, action), roster);
  const allowed = bands.filter(row => canCover(natural, row.id));
  const coverage = natural === 1 ? "B1" : "B1–B" + natural;
  const row = target && bands[target - 1];
  return <div role="group" aria-label={name} className={css.option} data-current={current || undefined}>
    {children}
    <p>{natural ? t("Natural band") + " · B" + natural + " " + bands[natural - 1].label : t("Age unknown")}
      {!keeper && natural && " · " + t("Can cover") + " " + coverage}</p>
    <div className={css.action}>
      {keeper ? <strong>GK · {t("Any age")}</strong> : !target ? <strong>{t("Unresolved")}</strong> :
        transfer || typeof filter === "number" ? <strong data-band={target}>{bandName(t, target)}</strong> :
        <select value={target} aria-label={t("Assign band for {name}", { name })}
          onChange={event => setChoice(Number(event.target.value) as Band)} data-band={target}>
          {allowed.map(b => <option key={b.id} value={b.id}>{bandName(t, b.id)}</option>)}
        </select>}
      {!transfer && <button type="button" disabled={current && assigned === target}
        onClick={() => onApply(action)}>{t(current ? "Apply" : replacing ? "Replace" : "Pick")}</button>}
    </div>
    <p>{keeper ? t("GK return only") : row ? t(row.rolling ? "Rolling subs" : "No reentry") : t("Age unknown")}</p>
    <p className={css.preview} aria-live="polite" data-met={preview.met}>{t("Preview")} · {stateText(t, preview, true)}</p>
  </div>;
}
