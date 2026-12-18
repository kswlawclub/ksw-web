import { knockoutRoundText } from "@/i18n/knockout-round";
import type { translator } from "@/i18n/locale";
import { organizerSummary, played, type CupState } from "@/lib/standard-cup-operations";
import { groupCode } from "@/lib/standard-cup-schedule";

export function OrganizerSchedule({ state, tr }: { state: CupState; tr: ReturnType<typeof translator> }) {
  const names = new Map(state.teams.map((t) => [t.team_id, t.name]));
  const summary = organizerSummary(state);
  function label(key: string) {
    if (key.startsWith("@")) {
      const group = state.groups.find((_, i) => groupCode(i) === key[1]);
      return tr("อันดับ {rank} กลุ่ม {group}", { rank: key.slice(2), group: group?.name ?? key[1] });
    }
    return tr(key.startsWith("L") ? "ผู้แพ้คู่ {ref}" : "ผู้ชนะคู่ {ref}", { ref: key.slice(1) });
  }
  const days = new Map<string, CupState["slots"]>();
  for (const slot of [...state.slots].sort((a, b) => a.start.localeCompare(b.start))) {
    const day = slot.start.slice(0, 10);
    if (!days.has(day)) days.set(day, []);
    days.get(day)!.push(slot);
  }
  return (
    <section
      id={state.completed ? "match-archive" : "fixtures"}
      className="mx-auto w-full max-w-7xl px-4 pb-8 sm:px-6 lg:px-10"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{tr(state.completed ? "ประวัติการแข่งขัน" : "โปรแกรมการแข่งขัน")}</h2>
        <strong className="text-sm text-[#71500e]">
          {tr("แข่งแล้ว")} {summary.completedMatchCount}/{summary.matchCount}
        </strong>
      </div>
      {summary.thirdPlace && (
        <p className="mb-3 font-semibold">{tr("อันดับ 3 {team}", { team: summary.thirdPlace })}</p>
      )}
      {[...days].map(([day, fixtures]) => (
        <details open key={day} className="mb-3 rounded-lg border border-slate-200 bg-white">
          <summary className="cursor-pointer px-4 py-3 font-bold">
            {new Date(day + "T12:00:00+07:00").toLocaleDateString(tr.locale, {
              dateStyle: "long",
              timeZone: "Asia/Bangkok",
            })}
          </summary>
          <ol className="divide-y divide-slate-100">
            {fixtures.map((s) => {
              const m = s.match;
              const group = state.groups.find((g) => g.id === s.groupId);
              return (
                <li
                  key={s.ref}
                  className="grid min-w-0 items-center gap-2 px-4 py-3 text-sm [overflow-wrap:anywhere] sm:grid-cols-[2fr_3fr]"
                >
                  <span className="text-xs text-slate-600">
                    <strong>#{s.ref}</strong> · {s.start.slice(11, 16)}–{s.end.slice(11, 16)} · {s.venue} ·{" "}
                    {group
                      ? group.name
                      : s.kind === "bronze"
                        ? tr("ชิงอันดับ 3")
                        : knockoutRoundText(s.node!.roundLabel, tr)}
                  </span>
                  <div className="flex items-center gap-2 font-semibold">
                    <span className="min-w-0 flex-1">{m ? names.get(m.home_team_id) : label(s.home)}</span>
                    <strong className="text-center text-[#805c12]">
                      {played(s) ? m!.home_score + " : " + m!.away_score : m ? "VS" : tr("รอผล")}
                      {m?.penalty_home_score != null && (
                        <small className="block">
                          {tr("จุดโทษ")} {m.penalty_home_score}:{m.penalty_away_score}
                        </small>
                      )}
                    </strong>
                    <span className="min-w-0 flex-1 text-right">
                      {m ? names.get(m.away_team_id) : label(s.away)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </details>
      ))}
    </section>
  );
}
