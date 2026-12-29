import { ChevronDown } from "lucide-react";
import type { translator } from "@/i18n/locale";
import type { countAgeBands } from "./studio-rules";
import css from "./cup.module.css";

export function AgeSummary({ t, counts }: {
  t: ReturnType<typeof translator>;
  counts: ReturnType<typeof countAgeBands>;
}) {
  return <section id="cup-quotas" className={css.quotas} aria-label={t("Age counts")}>
    <details>
      <summary>
        <strong>{t("Lawyers Cup 28 · General")}</strong>
        <span>{t("Rules")} <ChevronDown aria-hidden="true" size={15} /></span>
      </summary>
      <ul>
        <li>{t("Older players may cover younger bands. Moving down lasts for the match.")}</li>
        <li>{t("Assigned under 40 cannot return after leaving. Assigned 40+ can rotate.")}</li>
        <li>{t("A goalkeeper may return only as goalkeeper.")}</li>
      </ul>
    </details>
    <div aria-live="polite" aria-atomic="true">
      <ol className={css.grid}>
        {counts.totals.map(row => <li key={row.id} data-band={row.id}>
          <span>{row.label}<span className="sr-only"> · {t(row.color)}</span></span>
          <strong>{row.count}</strong>
          <small>{t(row.minimum ? "Min {n}" : "Max {n}", { n: row.limit })}</small>
        </li>)}
      </ol>
      {counts.unknown > 0 && <p>{t("Unknown age {n}", { n: counts.unknown })}</p>}
    </div>
    <p>{t("Colors and counts use actual ages. Excludes band changes and GK (any age).")}</p>
  </section>;
}
