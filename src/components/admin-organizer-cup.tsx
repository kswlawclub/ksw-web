"use client";

import { cupOptions, displayGroups } from "@/lib/cup-display-order";
import { changeCupView, CupSwitch, GroupSwitch, useCupLocation } from "./admin-cup-navigation";
import { GroupStandingsTable, type AdminCompetitionGroup, type AdminCompetitionGroupTeam } from "./admin-competition-groups-manager";
import type { CupPanel } from "@/lib/admin-cup-view";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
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
          {tr(t.decision === "lots" ? "cw.lots" : t.decision === "organizer" ? "cw.organizer" : "คำตัดสินผู้จัด")} · {t.label}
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

function Score({ state, slot, teamNames, submit }: {
  state: CupState;
  slot: Fixture;
  teamNames: [string | undefined, string | undefined];
  submit: Submit;
}) {
  const tr = useCopy();
  const m = slot.match!;
  const [values, setValues] = useState(
    [m.home_score, m.away_score, m.penalty_home_score, m.penalty_away_score].map((n) =>
      n == null ? "" : String(n),
    ),
  );
  const [decision, setDecision] = useState<Change | null>(null);
  const pk = slot.kind !== "group" && values[0] !== "" && values[1] !== "" && Number(values[0]) === Number(values[1]);
  const cmd: Change = {
    type: "score",
    score: {
      ref: slot.ref,
      home: Number(values[0]),
      away: Number(values[1]),
      ...(pk ? { ph: Number(values[2]), pa: Number(values[3]) } : {}),
    },
  };
  const scoreInput = (index: number) => (
    <input
      type="number"
      inputMode="numeric"
      aria-label={`${tr(index < 2 ? "สกอร์" : "จุดโทษ")} · ${teamNames[index % 2] ?? ""}`}
      className={field + " h-11 text-center !text-lg tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"}
      min="0"
      max="999"
      value={values[index]}
      onChange={(e) => {
        setDecision(null);
        setValues(values.map((prev, j) => (index === j ? e.target.value : prev)));
      }}
    />
  );
  return (
    <div className="grid gap-2 border-t border-slate-200 py-3">
      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
        {teamNames.map((team, side) => (
          <label key={side} className="flex min-w-0 flex-col justify-end gap-1.5 text-center text-sm font-bold leading-snug text-[#09213b] [overflow-wrap:anywhere] sm:text-base">
            {team}
            {scoreInput(side)}
          </label>
        ))}
        {pk && (
          <>
            <span className="col-span-2 flex items-center gap-3 text-xs font-bold text-[#875d0c] before:h-px before:flex-1 before:bg-amber-200 after:h-px after:flex-1 after:bg-amber-200">
              {tr("จุดโทษ")}
            </span>
            {scoreInput(2)}
            {scoreInput(3)}
          </>
        )}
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

const emptyFilters={search:"",date:"",venue:"",stage:"",status:""};

type WorkspaceProps = {
  state: CupState; panel: CupPanel; selected: string;
  groups: AdminCompetitionGroup[]; teams: AdminCompetitionGroupTeam[];
};

function Schedule({ state, submit, panel, selected, groups, teams }: WorkspaceProps & { submit: Submit }) {
  const tr = useCopy();
  const { params } = useCupLocation();
  const filters = {
    search:params.get("search") ?? "", date:params.get("date") ?? "",
    venue:params.get("venue") ?? "", stage:params.get("stage") ?? "", status:params.get("status") ?? "",
  };
  const dirty = useRef(false);
  const canLeave = () => !dirty.current || window.confirm(tr("cw.changes"));
  // A new revision invalidates a decision, not the user's place in the schedule.
  const [revision,setRevision] = useState(state.revision);
  const focusRef = useRef<number | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [decision, setDecision] = useState<Change | null>(null);
  const [edited, setEdited] = useState<number>();
  const [amending, setAmending] = useState(false);
  if (revision !== state.revision) {
    setRevision(state.revision);
    setAmending(false);
    setDecision(null);
    setEdited(undefined);
  }
  useEffect(()=>{
    dirty.current=false;
    const ref=focusRef.current;
    if(ref==null)return;
    focusRef.current=null;
    const row=list.current?.querySelector<HTMLButtonElement>('[data-ref="'+ref+'"]');
    const target=row ?? list.current?.querySelector<HTMLButtonElement>("button:enabled") ?? search.current;
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:"nearest"});
  },[revision]);
  const progress = cupProgress(state.slots);
  const names = new Map(state.teams.map((t) => [t.team_id, t.name]));
  const q = useMemo(() => qualification(state), [state]);
  const groupLabel=(slot:Fixture)=>{
    const name=state.groups.find(g=>g.id===slot.groupId)?.name;
    return name && /^[A-Z]$/.test(name) ? tr("cc.group",{name}) : name;
  };
  const stage=(slot:Fixture)=>slot.kind==="group" ? groupLabel(slot) ?? tr("รอบแบ่งกลุ่ม")
    : slot.kind==="bronze"?tr("ชิงอันดับ 3"):knockoutRoundText(slot.node?.roundLabel ?? "Final",tr);
  const update=(patch:Partial<typeof emptyFilters>) => changeCupView(patch);
  const knockout = panel === "knockout";
  const matches = knockout || panel === "program";
  const roundKey = (s: Fixture) => s.kind === "bronze" ? "bronze" : String(s.node?.roundIndex ?? s.kind);
  const knockoutSlots = state.slots.filter(s=>s.kind !== "group");
  const { days, venues, stages, rounds } = cupOptions(state.groups, state.slots.map(s => ({
    day: s.start.slice(0,10), venue: s.venue, group: s.groupId, round: s.node?.roundIndex,
    kind: s.kind, stage: stage(s),
  })));
  const requested = params.get("round") ?? "";
  const next = knockoutSlots.find(s=>s.match && !played(s)) ?? knockoutSlots.find(s=>!played(s)) ?? knockoutSlots.at(-1);
  const selectedRound = rounds.some(r => r.value === requested) ? requested : next ? roundKey(next) : "";
  const table = (state.snapshot.length ? officialStandings(state,q) : q.standings).find(g=>g.group_id === selected);
  const final = state.slots.find(s=>s.kind==="final")?.match;
  const runner = final && progress.champion ? (final.home_team_id === progress.champion ? final.away_team_id : final.home_team_id) : null;
  const podium: [string, string | null | undefined][] = [
    ["Champion",progress.champion],["cw.place2",runner],
  ];
  if (state.slots.some(s=>s.kind==="bronze")) podium.push(["cw.place3",progress.third]);
  const visible=state.slots.filter(s=>{
    if (knockout) return s.kind !== "group" && roundKey(s) === selectedRound;
    const match=s.match;
    const teamNames=match?[names.get(match.home_team_id),names.get(match.away_team_id)]:[];
    const query=filters.search.trim().toLowerCase();
    return (!filters.date || s.start.slice(0,10)===filters.date)
      && (!filters.venue || s.venue===filters.venue)
      && (!filters.stage || filters.stage===stage(s) || (filters.stage==="group" && s.kind==="group") || (filters.stage==="knockout" && s.kind!=="group"))
      && (!filters.status || (filters.status==="played"?played(s):filters.status==="wait"?!match:filters.status==="ready"?!!match&&!played(s):!played(s)))
      && (!query || ["#"+s.ref,s.home,s.away,...teamNames,s.venue,stage(s)].join(" ").toLowerCase().includes(query));
  });
  const pendingName=(ref:string)=>{
    const seed=ref.match(/^@([A-Z])(\d+)$/);
    if(seed)return tr("cc.sourceSeed",{group:seed[1],rank:seed[2]});
    return /^[WL]\d+$/.test(ref)?tr(ref.startsWith("W")?"cc.sourceWin":"cc.sourceLose",{n:ref.slice(1)}):ref;
  };
  const visibleRefs = new Set(visible.map(s=>s.ref));
  const reviewing = panel === "qualification" || panel === "champion";
  const decide = (type: "approve" | "complete") => {
    if (!canLeave()) return;
    dirty.current = false;
    setEdited(undefined);
    setDecision({type});
  };
  return (
    <>
      <div hidden={panel !== "group-stage" && panel !== "qualification"}>
        <h2>{tr(panel === "qualification" ? "cc.shortlist" : "cc.standings")}</h2>
        <GroupSwitch groups={displayGroups(groups)} teams={teams} results={q.standings} selected={selected}/>
        {table && <GroupStandingsTable standings={table} approved={new Set(state.snapshot.map(e=>e.teamId))}/>}
        {panel === "qualification" && <p className="cw-note">{tr(state.snapshot.length ? "อนุมัติแล้ว" : q.ready ? "cw.review" : "รอผลการแข่งขัน")}</p>}
      </div>
      <div hidden={panel !== "champion"} id="cup-champion">
        <h2>{tr("cw.summary")}</h2>
        <div className="cw-stats">{podium.map(([label,id]) => (
          <div key={label}><small>{tr(label)}</small><strong>{id ? names.get(id) : tr("รอผล")}</strong></div>
        ))}</div>
      </div>
      {(matches || panel === "champion") && <div className="cw-stats">
        <div><small>{tr("cw.planned")}</small><strong>{progress.total}</strong></div>
        <div><small>{tr("cw.bound")}</small><strong>{state.slots.filter(s=>s.match).length}</strong></div>
        <div><small>{tr("cc.played")}</small><strong>{progress.finished}</strong></div>
      </div>}
      {reviewing && q.ready && !amending && !decision && !state.completed && (
        <div className="mt-3">
          {panel === "qualification" && <button type="button" className={button} onClick={() => decide("approve")}>
            {tr(state.snapshot.length ? "ทบทวนอันดับเข้ารอบ" : "ตรวจผู้ผ่านเข้ารอบ")}
          </button>}
          {panel === "champion" && progress.canComplete && (
            <button type="button" className={button} onClick={() => decide("complete")}>{tr("ปิดรายการ")}</button>
          )}
        </div>
      )}
      <div hidden={panel !== (decision?.type === "complete" ? "champion" : "qualification")}>
        {decision && <Decision state={state} change={decision} submit={submit} cancel={() => setDecision(null)} />}
      </div>
      <div hidden={!matches}>
      <div hidden={knockout}>
        {amending && <AmendSchedule state={state} submit={submit} cancel={() => setAmending(false)} />}
        <div hidden={amending}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-black">
          <Trophy size={18} aria-hidden />
          {tr("โปรแกรมผู้จัด")}
        </h2>
        {!state.completed && !decision && state.slots.some(canReschedule) && (
          <button type="button" className="flex min-h-11 items-center gap-2 text-sm font-bold text-[#79560e]" onClick={() => {
              if (!canLeave()) return;
              dirty.current=false;
              setEdited(undefined);
              setAmending(true);
            }}>
            <CalendarClock size={17} aria-hidden />{tr("เลื่อนกำหนดการแข่งขัน")}
          </button>
        )}
        {state.completed && <strong>{tr("จบการแข่งขัน")}</strong>}
      </div>
      <div className="cc-fixture-filter">
      <input
        ref={search}
        type="search"
        aria-label={tr("เลขคู่ ทีม หรือสนาม")}
        placeholder={tr("เลขคู่ ทีม หรือสนาม")}
        className={field}
        value={filters.search}
        onChange={(e) => update({search:e.target.value})}
      />
      <select aria-label={tr("cc.dateLabel")} className={field} value={filters.date} onChange={e=>update({date:e.target.value})}>
        <option value="">{tr("cc.allDates")}</option>
        {days.map(d=><option key={d} value={d}>{d.slice(8)}/{d.slice(5,7)}/{d.slice(0,4)}</option>)}
      </select>
      <select aria-label={tr("Venue")} className={field} value={filters.venue} onChange={e=>update({venue:e.target.value})}>
        <option value="">{tr("cc.allFields")}</option>
        {venues.map(v=><option key={v}>{v}</option>)}
      </select>
      <select aria-label={tr("cc.stage")} className={field} value={filters.stage} onChange={e=>update({stage:e.target.value})}>
        <option value="">{tr("cc.allStages")}</option>
        {state.slots.some(s=>s.kind==="group") && <option value="group">{tr("รอบแบ่งกลุ่ม")}</option>}
        {state.slots.some(s=>s.kind!=="group") && <option value="knockout">{tr("cc.knockout")}</option>}
        {stages.map(v=><option key={v}>{v}</option>)}
      </select>
      <select aria-label={tr("Status")} className={field} value={filters.status} onChange={e=>update({status:e.target.value})}>
        <option value="">{tr("cc.allResults")}</option>
        {["ready","unplayed","wait","played"].map(k=><option value={k} key={k}>{tr("cc."+k)}</option>)}
      </select>
      </div>
      <div className="cc-total"><span aria-live="polite">{visible.length ? tr("cc.total",{n:visible.length}) : tr("cc.empty")}</span>
        <button type="button" onClick={()=>update(emptyFilters)}>{tr("tc.reset")}</button>
      </div>
        </div>
      </div>
      {knockout && <CupSwitch field="round" label={tr("cc.stage")} selected={selectedRound}
        options={rounds}/>}
      <div hidden={amending && !knockout}>
      <ul className="cc-fixtures" ref={list}>
        {state.slots.filter(s => visibleRefs.has(s.ref) || s.ref === edited).map((s) => {
          const m = s.match;
          const expanded = edited === s.ref;
          const home = m ? names.get(m.home_team_id) : pendingName(s.home),
            away = m ? names.get(m.away_team_id) : pendingName(s.away);
          return (
            <li hidden={!visibleRefs.has(s.ref)} key={s.ref} onChange={()=>{dirty.current=true;}} data-state={played(s)?"played":m?"ready":"wait"}>

              <button
                type="button"
                data-ref={s.ref}
                disabled={!m || !!decision || amending}
                aria-expanded={expanded}
                onClick={() => {
                  if (!canLeave()) return;
                  dirty.current=false;
                  setEdited(expanded ? undefined : s.ref);
                }}
                className={"grid w-full min-w-0 items-center gap-1 rounded-md py-3 text-left text-sm enabled:hover:bg-slate-50 " +
                  (expanded ? "grid-cols-[minmax(0,1fr)_auto]" : "sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]")}
              >
                <span className="text-xs font-semibold text-slate-600">
                  <b className="text-[#875d0c]">#{s.ref}</b> · {s.start.slice(8, 10)}/{s.start.slice(5, 7)}{" "}
                  {s.start.slice(11, 16)}–{s.end.slice(11, 16)} · {s.venue} ·{" "}
                  {stage(s)}
                  {knockout && m && <small className="block">{pendingName(s.home)} · {pendingName(s.away)}</small>}
                </span>
                <span className="flex min-w-0 items-center gap-2 font-bold [overflow-wrap:anywhere]">
                  <span className={expanded ? "sr-only" : "min-w-0 flex-1"}>{home}</span>
                  <span className={expanded && !played(s) ? "sr-only" : "text-center tabular-nums"}>
                    {played(s) ? m!.home_score + " : " + m!.away_score : m ? "VS" : tr("รอผล")}
                    {m?.penalty_home_score != null ? (
                      <small className="block">
                        ({m.penalty_home_score}:{m.penalty_away_score})
                      </small>
                    ) : null}
                  </span>
                  <span className={expanded ? "sr-only" : "min-w-0 flex-1 text-right"}>{away}</span>
                  {m && <ChevronDown size={16} className={expanded ? "rotate-180" : undefined} aria-hidden />}
                </span>
              </button>
              {expanded && m && (
                <Score
                  slot={s}
                  state={state}
                  teamNames={[home, away]}
                  submit={(command) => { focusRef.current = s.ref; submit(command); }}
                />
              )}
            </li>
          );
        })}
      </ul>
      </div>
      </div>
    </>
  );
}

export function OrganizerWorkspace(props: WorkspaceProps) {
  const { state } = props;
  const tr = useCopy();
  const [busy, start] = useTransition();
  const saving=useRef(false);
  const [message, setMessage] = useState("");
  const submit: Submit = (cmd) => {
    if (saving.current) return;
    saving.current=true;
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
      } finally {
        saving.current=false;
      }
    });
  };
  return (
    <section className="cc-organizer">
      <fieldset
        disabled={busy}
        aria-busy={busy}
        className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 shadow-sm [overflow-wrap:anywhere]"
      >
        {state.revision ? (
          <Schedule key={state.id} {...props} submit={submit} />
        ) : (
          <OpenPlan key={JSON.stringify([state.groups,state.teams])} state={state} submit={submit} />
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
