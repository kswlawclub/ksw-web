"use client";

import { useMemo, useState, useTransition } from "react";
import { CalendarClock, ChevronDown, Trophy, X } from "lucide-react";
import { knockoutRoundText } from "@/i18n/knockout-round";
import { useCopy } from "@/i18n/admin-client";
import { saveOrganizerCup } from "@/app/admin/competitions/[id]/organizer-actions";
import { CupError, drawMap, groupCode, type ScheduleEdit } from "@/lib/standard-cup-schedule";
import {
  canReschedule,
  confirmedChange,
  cupProgress,
  played,
  officialStandings,
  proposeChange,
  prepareOpening,
  qualification,
  type Change,
  type CupState,
  type Fixture,
} from "@/lib/standard-cup-operations";

function messageText(tr: ReturnType<typeof useCopy>, key: string) {
  const parts = /^(.*? )(\d+(?:, \d+)*)$/.exec(key);
  return parts ? tr(parts[1]) + parts[2] : tr(key);
}
const field =
  "min-w-0 min-h-11 w-full rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-amber-600";
const button =
  "min-h-11 rounded-md bg-[#09213b] px-4 py-2 text-sm font-bold text-[#f5d994] disabled:opacity-50 hover:bg-[#153958] focus-visible:outline-2 focus-visible:outline-amber-600";
type Command = Parameters<typeof saveOrganizerCup>[2];
type Submit = (command: Command) => void;

function OpenPlan({ state, submit }: { state: CupState; submit: Submit }) {
  const tr = useCopy();
  const draw = drawMap(state);
  const [order, setOrder] = useState(draw.map((t) => t.team_id));
  const [raw, setRaw] = useState("");
  const [bronze, setBronze] = useState(false);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<string[]>([]);
  function inspect() {
    try {
      let id = 0;
      const plan = prepareOpening(state, raw, bronze, order, () => String(++id));
      const names = new Map(draw.map((t) => [t.team_id, t.name]));
      setRows(
        plan.slots.map((s) => {
          const pair = plan.bindings.find((b) => b.ref === s.ref);
          return (
            "#" +
            s.ref +
            " · " +
            s.start.slice(0, 10) +
            " " +
            s.start.slice(11, 16) +
            "–" +
            s.end.slice(11, 16) +
            " · " +
            s.venue +
            " · " +
            (pair ? names.get(pair.home) + " / " + names.get(pair.away) : s.home + " / " + s.away)
          );
        }),
      );
      setPreview(true);
      setError("");
    } catch (e) {
      setError(e instanceof CupError ? e.message : "ตรวจตารางแข่งขัน");
    }
  }
  return (
    <details onChange={() => setPreview(false)}>
      <summary className="cursor-pointer py-2 text-base font-bold">{tr("โปรแกรมผู้จัด")} · Standard Cup</summary>
      <div className="grid gap-3 text-sm">
        {state.groups.map((g, i) => (
          <details key={g.id}>
            <summary className="cursor-pointer py-2 font-bold">
              {groupCode(i)} · {g.name} · {tr("ลำดับจับสลาก")}
            </summary>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {draw.map(
                (t, index) =>
                  t.group_id === g.id && (
                    <label key={t.team_id} className="flex min-w-0 items-center gap-2">
                      {t.code}
                      <select
                        className={field}
                        value={order[index]}
                        onChange={(e) => {
                          const next = order.slice();
                          next[next.indexOf(e.target.value)] = next[index];
                          next[index] = e.target.value;
                          setOrder(next);
                        }}
                      >
                        {draw
                          .filter((o) => o.group_id === g.id)
                          .map((o) => (
                            <option key={o.team_id} value={o.team_id}>
                              {o.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  ),
              )}
            </div>
          </details>
        ))}
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={bronze} onChange={(e) => setBronze(e.target.checked)} />
          {tr("ชิงอันดับ 3")}
        </label>
        <label>
          {tr("เลขคู่ วันที่ เริ่ม จบ เจ้าบ้าน ทีมเยือน สนาม (เวลาไทย)")}
          <textarea
            className={field + " mt-2 py-2 font-mono"}
            rows={6}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="1 2027-01-01 09:00 09:50 A1 A2 Field 1"
          />
        </label>
        <p className="text-slate-600">
          {tr("A1 ลำดับจับสลาก · @A1 อันดับกลุ่ม · W1 ผู้ชนะคู่ 1 · L1 ผู้แพ้คู่ 1")}
        </p>
        {error ? (
          <p role="alert" className="text-red-800">
            {messageText(tr, error)}
          </p>
        ) : null}
        {preview ? (
          <>
            <ul className="max-h-60 divide-y overflow-y-auto">
              {rows.map((row) => (
                <li className="py-2" key={row}>
                  {row}
                </li>
              ))}
            </ul>
            <p>{tr("เมื่อยืนยันแล้วจะล็อกทีมและสาย เลื่อนกำหนดได้เฉพาะคู่ที่ยังไม่แข่ง")}</p>
            <button
              type="button"
              className={button}
              onClick={() =>
                submit({
                  type: "open",
                  schedule: raw,
                  bronze,
                  order,
                  groups: JSON.stringify(state.groups),
                  confirm: true,
                })
              }
            >
              {tr("ยืนยันโปรแกรม")} · {rows.length}
            </button>
          </>
        ) : (
          <button type="button" onClick={inspect} className={button}>
            {tr("ตรวจตารางแข่งขัน")}
          </button>
        )}
      </div>
    </details>
  );
}

function Decision({
  state,
  change,
  submit,
  cancel,
}: {
  state: CupState;
  change: Change;
  submit: Submit;
  cancel: () => void;
}) {
  const tr = useCopy();
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const proposal = { ...change, choices, reason, confirm: true };
  let p;
  try {
    p = proposeChange(state, proposal);
  } catch (e) {
    return (
      <div role="alert" className="text-red-800">
        {tr(e instanceof CupError ? e.message : "ตรวจข้อมูล")}{" "}
        <button type="button" className={button} onClick={cancel}>
          {tr("กลับ")}
        </button>
      </div>
    );
  }
  const needsReason = p.correction || p.ties.length > 0 || (p.needsApproval && !!state.snapshot.length);
  return (
    <div className="grid gap-3 rounded-md bg-amber-50 p-3 text-sm">
      {p.ties.map((t) => (
        <label key={t.key}>
          {tr("คำตัดสินผู้จัด")} · {t.label}
          <select
            className={field}
            value={choices[t.key] ?? ""}
            onChange={(e) => setChoices({ ...choices, [t.key]: e.target.value })}
          >
            <option value="">{tr("เลือกทีม")}</option>
            {t.options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      ))}
      {p.duplicate && (
        <p role="alert" className="text-red-800">
          {tr("ผู้ผ่านเข้ารอบซ้ำ กรุณาเลือกใหม่")}
        </p>
      )}
      {p.approved && !p.missing && !p.duplicate ? (
        <div className="grid gap-1 sm:grid-cols-2">
          {p.approved.map((a) => (
            <p key={a.teamId}>
              {a.label} · {a.teamName}
            </p>
          ))}
        </div>
      ) : null}
      {!p.missing && (
        <p>
          {tr("คู่ที่ได้รับผลกระทบ")}: {p.affected.map((r) => "#" + r).join(", ") || "–"}
        </p>
      )}
      {p.blocked.length > 0 && (
        <strong role="alert" className="text-red-800">
          {tr("เปลี่ยนทีมไม่ได้ มีผลการแข่งขันแล้ว")}: {p.blocked.join(", ")}
        </strong>
      )}
      {state.completed && <p>{tr("การแก้ผลจะเปิดรายการอีกครั้ง")}</p>}
      {needsReason && (
        <label>
          {tr("เหตุผล / คำตัดสินผู้จัด")}
          <input className={field} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={button}
          disabled={p.duplicate || p.missing || !!p.blocked.length || (needsReason && reason.trim().length < 3)}
          onClick={() => submit(proposal)}
        >
          {tr(p.needsApproval ? "ยืนยันผลและอันดับเข้ารอบ" : p.complete ? "ยืนยันปิดรายการ" : "ยืนยันแก้ผล")}
        </button>
        <button className="min-h-11 px-3 font-bold" type="button" onClick={cancel}>
          {tr("ยกเลิก")}
        </button>
      </div>
    </div>
  );
}

function Score({ state, slot, submit }: { state: CupState; slot: Fixture; submit: Submit }) {
  const tr = useCopy();
  const m = slot.match!;
  const [values, setValues] = useState(
    [m.home_score, m.away_score, m.penalty_home_score, m.penalty_away_score].map((n) =>
      n == null ? "" : String(n),
    ),
  );
  const [decision, setDecision] = useState<Change | null>(null);
  const pk = slot.kind !== "group" && values[0] !== "" && Number(values[0]) === Number(values[1]);
  const cmd: Change = {
    type: "score",
    score: {
      ref: slot.ref,
      home: Number(values[0]),
      away: Number(values[1]),
      ...(pk ? { ph: Number(values[2]), pa: Number(values[3]) } : {}),
    },
  };
  return (
    <div className="grid gap-2 border-t border-slate-200 py-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {values.slice(0, pk ? 4 : 2).map((v, i) => (
          <label key={i} className="text-xs font-bold">
            {tr(i < 2 ? "สกอร์" : "จุดโทษ")} · {tr(i % 2 ? "ทีมเยือน" : "เจ้าบ้าน")}
            <input
              type="number"
              inputMode="numeric"
              className={field}
              min="0"
              max="999"
              value={v}
              onChange={(e) => {
                setDecision(null);
                setValues(values.map((prev, j) => (i === j ? e.target.value : prev)));
              }}
            />
          </label>
        ))}
      </div>
      {decision ? (
        <Decision state={state} change={decision} submit={submit} cancel={() => setDecision(null)} />
      ) : (
        <button
          type="button"
          className={button}
          disabled={values.slice(0, pk ? 4 : 2).some((v) => !v) || (pk && Number(values[2]) === Number(values[3]))}
          onClick={() => (played(slot) ? setDecision(cmd) : submit(cmd))}
        >
          {tr(played(slot) ? "ตรวจผลกระทบ" : "บันทึกผล")}
        </button>
      )}
    </div>
  );
}

function AmendSchedule({ state, submit, cancel }: { state: CupState; submit: Submit; cancel: () => void }) {
  const tr = useCopy();
  const [edits, setEdits] = useState<ScheduleEdit[]>([]);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const available = state.slots.filter((s) => canReschedule(s) && !edits.some((e) => e.ref === s.ref));
  function save() {
    const command = { type: "reschedule", edits, reason, confirm: true } as const;
    try {
      confirmedChange(state, command);
      submit(command);
    } catch (e) {
      setError(e instanceof CupError ? e.message : "ตรวจตารางแข่งขัน");
    }
  }
  return (
    <div className="my-3 grid min-w-0 gap-3 rounded-md bg-slate-50 p-3 text-sm" onChange={() => setError("")}>
      <h3 className="font-bold">{tr("เลื่อนกำหนดการแข่งขัน")} · {tr("เวลาไทย")}</h3>
      {edits.map((edit) => {
        const slot = state.slots.find((s) => s.ref === edit.ref)!;
        const update = (patch: Partial<ScheduleEdit>) =>
          setEdits(edits.map((item) => item === edit ? { ...item, ...patch } : item));
        return (
          <div className="min-w-0 border-t border-slate-200" key={edit.ref}>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
              <span><b>#{edit.ref}</b> · {slot.start.slice(0, 10)} {slot.start.slice(11, 16)}–{slot.end.slice(11, 16)} · {slot.venue}</span>
              <button type="button" className="grid size-11 shrink-0 place-items-center" title={tr("นำออกจากรายการแก้ไข")}
                aria-label={tr("นำออกจากรายการแก้ไข") + " #" + edit.ref}
                onClick={() => { setEdits(edits.filter((item) => item !== edit)); setError(""); }}>
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-[1.4fr_1fr_1fr_2fr]">
              <label className="col-span-2 min-w-0 md:col-span-1">{tr("วันที่")}
                <input className={field} type="date" value={edit.date} onChange={(e) => update({ date: e.target.value })} />
              </label>
              <label className="min-w-0">{tr("เวลาเริ่ม")}
                <input className={field} type="time" value={edit.from} onChange={(e) => update({ from: e.target.value })} />
              </label>
              <label className="min-w-0">{tr("เวลาจบ")}
                <input className={field} type="time" value={edit.to} onChange={(e) => update({ to: e.target.value })} />
              </label>
              <label className="col-span-2 min-w-0 md:col-span-1">{tr("สนาม")}
                <input className={field} value={edit.venue} maxLength={160} onChange={(e) => update({ venue: e.target.value })} />
              </label>
            </div>
          </div>
        );
      })}
      {available.length > 0 && (
        <select className={field} value="" aria-label={tr("เพิ่มคู่ที่ต้องการเลื่อน")} onChange={(e) => {
          const slot = available.find((s) => s.ref === Number(e.target.value));
          if (slot) setEdits([...edits, {
            ref: slot.ref, date: slot.start.slice(0, 10), from: slot.start.slice(11, 16),
            to: slot.end.slice(11, 16), venue: slot.venue,
          }]);
        }}>
          <option value="">{tr("เพิ่มคู่ที่ต้องการเลื่อน")}</option>
          {available.map((s) => (
            <option value={s.ref} key={s.ref}>#{s.ref} · {s.home} / {s.away} · {s.start.slice(0, 10)} {s.start.slice(11, 16)} · {s.venue}</option>
          ))}
        </select>
      )}
      {edits.length > 0 && (
        <label className="min-w-0">{tr("เหตุผลการเลื่อนนัด")}
          <input className={field} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      {error && <p role="alert" className="font-semibold text-red-800">{messageText(tr, error)}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={!edits.length || reason.trim().length < 3} onClick={save}>
          {tr("ยืนยันกำหนดการใหม่")}
        </button>
        <button type="button" className="min-h-11 px-3 font-bold" onClick={cancel}>{tr("ยกเลิก")}</button>
      </div>
    </div>
  );
}

function Schedule({ state, submit }: { state: CupState; submit: Submit }) {
  const tr = useCopy();
  const [filter, setFilter] = useState("");
  const [decision, setDecision] = useState<Change | null>(null);
  const [edited, setEdited] = useState<number>();
  const [amending, setAmending] = useState(false);
  const progress = cupProgress(state.slots);
  const names = new Map(state.teams.map((t) => [t.team_id, t.name]));
  const q = useMemo(() => qualification(state), [state]);
  if (amending) return <AmendSchedule state={state} submit={submit} cancel={() => setAmending(false)} />;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-black">
          <Trophy size={18} aria-hidden />
          {tr("โปรแกรมผู้จัด")}
        </h2>
        {!state.completed && !decision && state.slots.some(canReschedule) && (
          <button type="button" className="flex min-h-11 items-center gap-2 text-sm font-bold text-[#79560e]" onClick={() => setAmending(true)}>
            <CalendarClock size={17} aria-hidden />{tr("เลื่อนกำหนดการแข่งขัน")}
          </button>
        )}
        <strong>
          {tr(state.completed ? "จบการแข่งขัน" : "แข่งแล้ว")} {progress.finished}/{progress.total}
        </strong>
      </div>
      <details className="my-2">
        <summary className="cursor-pointer py-3 font-bold">{tr("ตารางคะแนนกลุ่ม")}</summary>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {officialStandings(state, q).map((g) => (
            <div key={g.group_id}>
              <strong>
                {g.group_name} · {g.finished_matches}/{g.total_required_matches}
              </strong>
              {g.rows.map((r) => (
                <p className="flex justify-between gap-2 border-b border-slate-100 py-1 text-sm" key={r.team_id}>
                  <span>
                    {r.position}. {r.team_name} {r.tie_unresolved ? "?" : ""}
                  </span>
                  <b>{r.points}</b>
                </p>
              ))}
            </div>
          ))}
        </div>
      </details>
      {q.ready && !decision && !state.completed && (
        <div className="my-3 flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => setDecision({ type: "approve" })}>
            {tr(state.snapshot.length ? "ทบทวนอันดับเข้ารอบ" : "ตรวจผู้ผ่านเข้ารอบ")}
          </button>
          {progress.canComplete && (
            <button type="button" className={button} onClick={() => setDecision({ type: "complete" })}>
              {tr("ปิดรายการ")}
            </button>
          )}
        </div>
      )}
      {decision && <Decision state={state} change={decision} submit={submit} cancel={() => setDecision(null)} />}
      <input
        type="search"
        aria-label={tr("เลขคู่ ทีม หรือสนาม")}
        placeholder={tr("เลขคู่ ทีม หรือสนาม")}
        className={field + " my-3"}
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <ul className="divide-y divide-slate-200">
        {state.slots.map((s) => {
          const m = s.match;
          const home = m ? names.get(m.home_team_id) : s.home,
            away = m ? names.get(m.away_team_id) : s.away;
          if (
            filter &&
            !["#" + s.ref, home, away, s.venue].join(" ").toLowerCase().includes(filter.trim().toLowerCase())
          )
            return null;
          return (
            <li key={s.ref}>
              <button
                type="button"
                disabled={!m}
                aria-expanded={edited === s.ref}
                onClick={() => setEdited(edited === s.ref ? undefined : s.ref)}
                className="grid w-full min-w-0 items-center gap-1 rounded-md py-3 text-left text-sm enabled:hover:bg-slate-50 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
              >
                <span className="text-xs font-semibold text-slate-600">
                  <b className="text-[#875d0c]">#{s.ref}</b> · {s.start.slice(8, 10)}/{s.start.slice(5, 7)}{" "}
                  {s.start.slice(11, 16)}–{s.end.slice(11, 16)} · {s.venue} ·{" "}
                  {s.kind === "bronze"
                    ? tr("ชิงอันดับ 3")
                    : knockoutRoundText(s.node?.roundLabel ?? "Group Stage", tr)}
                </span>
                <span className="flex items-center gap-2 font-bold">
                  <span className="min-w-0 flex-1">{home}</span>
                  <span className="text-center tabular-nums">
                    {played(s) ? m!.home_score + " : " + m!.away_score : m ? "VS" : tr("รอผล")}
                    {m?.penalty_home_score != null ? (
                      <small className="block">
                        ({m.penalty_home_score}:{m.penalty_away_score})
                      </small>
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1 text-right">{away}</span>
                  {m && <ChevronDown size={16} aria-hidden />}
                </span>
              </button>
              {edited === s.ref && m && <Score slot={s} state={state} submit={submit} />}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function OrganizerWorkspace({ state }: { state: CupState }) {
  const tr = useCopy();
  const [busy, start] = useTransition();
  const [message, setMessage] = useState("");
  const submit: Submit = (cmd) => {
    if (busy) return;
    setMessage("");
    start(async () => {
      try {
        const response = await saveOrganizerCup(state.id, state.revision, cmd);
        if (response.error) {
          setMessage(response.error);
          return;
        }
        setMessage("บันทึกแล้ว");
      } catch {
        setMessage("ตรวจข้อมูลล่าสุดก่อนลองใหม่");
      }
    });
  };
  return (
    <section className="mx-auto w-full max-w-7xl px-4 pb-5 pt-4 sm:px-6 lg:px-10">
      <fieldset
        disabled={busy}
        aria-busy={busy}
        className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 shadow-sm [overflow-wrap:anywhere]"
      >
        {state.revision ? (
          <Schedule key={state.revision} state={state} submit={submit} />
        ) : (
          <OpenPlan state={state} submit={submit} />
        )}
      </fieldset>
      {(busy || message) && (
        <p role="status" className="sticky bottom-3 rounded-md bg-[#09213b] p-3 text-sm font-bold text-white">
          {messageText(tr, busy ? "กำลังบันทึก..." : message)}
        </p>
      )}
    </section>
  );
}
