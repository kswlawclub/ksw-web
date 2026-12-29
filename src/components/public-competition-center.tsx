"use client";

import {
  ArrowLeft, ArrowRight, CalendarDays, Check, ChevronRight, Copy, GitBranch, LayoutGrid, ListFilter,
  MapPin, Search, Share2, Shield, Star, TableProperties, Trophy, Users, X,
} from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import { competitionShareUrl } from "@/lib/competition-share";
import { useCopy } from "@/i18n/public-client";
import type { CenterData, CenterGroup, CenterSlot, CenterTeam } from "@/lib/public-competition-center";
import { cupOptions } from "@/lib/cup-display-order";
import { TeamLogo } from "./team-logo";
import css from "./public-competition-center.module.css";

const views = ["overview", "program", "standings", "bracket", "team"] as const;
type View = typeof views[number];
function href(view: View, options: Record<string, string> = {}) {
  return "#" + new URLSearchParams({ view, ...options });
}
const teamLink = (team: CenterTeam) => href("team", { team: team.id });
function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener("hashchange", update);
    window.removeEventListener("storage", update);
  };
}
function readPreference(key: string) {
  try { return localStorage.getItem(key) ?? ""; } catch { return ""; }
}
const empty = () => "";
function useCenterState(data: CenterData) {
  const tr = useCopy();
  const key = "ksw:follow:" + data.id;
  const stored = useSyncExternalStore(subscribe, () => readPreference(key), empty);
  const [choice, setChoice] = useState<string>();
  const hash = useSyncExternalStore(subscribe, () => location.hash.slice(1), empty);
  const params = new URLSearchParams(hash);
  const teams = new Map(data.teams.map(t => [t.id, t]));
  const favorite = teams.get(choice ?? stored);
  const selected = params.has("team") ? teams.get(params.get("team")!) : favorite;
  const requested = params.get("view");
  const view = views.find(v => v === requested) ??
    (hash === "fixtures" ? "program" : hash === "group-standings" ? "standings" :
      hash === "full-knockout-bracket" ? "bracket" : selected && params.has("team") ? "team" : "overview");
  const group = data.groups.find(g => g.id === params.get("group")) ??
    data.groups.find(g => g.id === selected?.group) ?? data.groups[0];
  function follow(id: string) {
    setChoice(id);
    try {
      if (id) localStorage.setItem(key, id);
      else localStorage.removeItem(key);
    } catch { /* Preference remains usable in this tab when storage is blocked. */ }
  }
  function navigate(tab: View, extra: Record<string, string> = {}) {
    return href(tab, selected ? { team: selected.id, ...extra } : extra);
  }
  function date(day: string) {
    return new Date(day + "T00:00:00+07:00").toLocaleDateString(tr.locale, {
      timeZone: "Asia/Bangkok", day: "numeric", month: "short",
    });
  }
  return { data, tr, teams, favorite, selected, group, view, params, navigate, follow, date };
}
const Center = createContext<ReturnType<typeof useCenterState> | null>(null);
const useCenter = () => useContext(Center)!;

function Share({ title, team }: { title: string; team?: CenterTeam }) {
  const { tr } = useCenter();
  const { slug } = useParams<{ slug: string }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const link = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  function show() {
    setUrl(competitionShareUrl(slug) + (team ? teamLink(team) : ""));
    setMessage("");
    dialog.current?.showModal();
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage(tr("คัดลอกลิงก์แล้ว"));
    } catch {
      link.current?.select();
      setMessage(tr("เลือกลิงก์แล้ว กรุณาคัดลอกจากช่องด้านบน"));
    }
  }
  const label = team ? tr("แชร์ทีม") : tr("แชร์รายการ");
  return <>
    <button type="button" className={css.icon} onClick={show} aria-label={label} title={label}><Share2 size={18}/></button>
    <dialog className={css.dialog} data-link={url} ref={dialog} aria-label={label}>
      <div className={css.line}><strong>{label}</strong><button type="button" className={css.icon} aria-label={tr("ปิด")} onClick={() => dialog.current?.close()}><X size={19}/></button></div>
      <p>{team?.name ?? title}</p>
      <input ref={link} aria-label={label} readOnly onFocus={e => e.target.select()} value={url}/>
      <div className={css.actions}>
        <button type="button" onClick={copy}><Copy size={16}/>{tr("คัดลอกลิงก์")}</button>
        {url && typeof navigator.share === "function" && <button type="button" onClick={async () => {
          try { await navigator.share({ title: team?.name ?? title, url }); }
          catch (error) { if ((error as Error).name !== "AbortError") link.current?.select(); }
        }}><Share2 size={16}/>{tr("แชร์")}</button>}
      </div>
      <p role="status">{message}</p>
    </dialog>
  </>;
}

function Badge({ team }: { team: CenterTeam }) {
  return <TeamLogo teamName={team.name} logoUrl={team.logo} className={css.badge}
    initials={(team.short || team.name).slice(0, 3).toUpperCase()}/>;
}

function TeamLink({ team }: { team: CenterTeam }) {
  return <a className={css.teamLink} href={teamLink(team)}>
    <Badge team={team}/><span>{team.name}</span>
  </a>;
}

function matches(team: CenterTeam, query: string, groups: CenterGroup[]) {
  const name = groups.find(g => g.id === team.group)?.name ?? "";
  const q = query.trim().toLowerCase();
  return (team.name + " " + team.short).toLowerCase().includes(q) ||
    [name, "Group " + name, "กลุ่ม " + name, name + " 组"].some(label => label.toLowerCase() === q);
}

function Directory() {
  const { tr, data, favorite } = useCenter();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const filtered = data.teams.filter(t => (!group || t.group === group) && matches(t, query, data.groups));
  return <>
    <Heading icon={Users} title={tr("ทีมที่เข้าร่วม")} count={filtered.length}/>
    <div className={css.lookup}>
      <label><Search size={18}/><input type="search" aria-label={tr("ค้นหาทีม")} placeholder={tr("ชื่อทีม ชื่อย่อ หรือกลุ่ม")} value={query} onChange={e => setQuery(e.target.value)}/></label>
      <select aria-label={tr("กลุ่ม")} value={group} onChange={e => setGroup(e.target.value)}>
        <option value="">{tr("ทุกกลุ่ม")}</option>
        {data.groups.map(g => <option key={g.id} value={g.id}>{tr("กลุ่ม {group}", { group: g.name })}</option>)}
      </select>
    </div>
    {filtered.length ? <ul className={css.directory}>{filtered.map(t => (
      <li key={t.id}>
        <a href={teamLink(t)}><Badge team={t}/><strong>{t.name}</strong>
          {t.id === favorite?.id && <Star size={14} fill="currentColor" aria-label={tr("ติดตามแล้ว")}/>}
          <small>{tr("กลุ่ม {group}", {group: data.groups.find(g => g.id === t.group)?.name ?? ""})}</small>
          <ChevronRight size={16}/>
        </a>
      </li>
    ))}</ul> : <Empty reset={() => { setQuery(""); setGroup(""); }}/>}
  </>;
}

function Heading({ icon: Icon, title, count, children }: {
  icon: typeof CalendarDays; title: string; count?: number; children?: React.ReactNode;
}) {
  return <div className={css.heading}><h2><Icon size={20}/>{title}{count != null && <small>{count}</small>}</h2>{children}</div>;
}

function Empty({ reset }: { reset?: () => void }) {
  const { tr } = useCenter();
  return <div className={css.empty}><p>{tr("ไม่พบรายการที่ตรงกัน")}</p>
    {reset && <button onClick={reset}>{tr("ล้างตัวกรอง")}</button>}</div>;
}

function Game({ slot, tree = false }: { slot: CenterSlot; tree?: boolean }) {
  const { tr, teams, selected, date, view } = useCenter();
  const { ids, result } = slot;
  const status = result ? tr("จบเกม") : ids.length ? tr("ตามกำหนด") : tr("รอทีม");
  const penalties = result?.penalties;
  return (
    <article className={tree ? css.tie : css.game} data-ref={slot.ref}
      data-state={result ? "finished" : ids.length ? "scheduled" : "pending"}
      data-club={view === "overview" && !selected && ids.some(id => teams.get(id)?.ksw) || undefined}
      data-follow={selected && ids.includes(selected.id) || undefined}>
      <div className={css.meta}>
        <b>#{slot.ref}</b>
        {!tree && <span>{slot.stage}</span>}
        <time>{date(slot.day)} · {slot.time}{!tree && "–" + slot.end}</time>
        {!tree && <strong>{status}</strong>}
      </div>
      <div className={css.sides}>
        {[0, 1].map(i => {
          const team = teams.get(ids[i]);
          return <div key={i} data-won={!!team && result?.winner === team.id}>
            {team ? <TeamLink team={team}/> : <span>{slot.sources[i]}</span>}
            {tree && result && <b>{team && result.winner === team.id && <Trophy className="inline" size={13} aria-label={tr("ชนะ")}/>} {result.scores[i]} {penalties && <small>({penalties[i]})</small>}</b>}
          </div>;
        })}
        {!tree && <strong className={css.score}>{result ? result.scores.join(" : ") : "VS"}</strong>}
      </div>
      <div className={css.foot}>
        {tree ? <span>{status}{penalties && " · " + tr("จุดโทษ")}</span>
          : <span><MapPin size={13}/>{slot.venue}</span>}
        {penalties && !tree && <b>{tr("จุดโทษ")} {penalties.join(" : ")}</b>}
        {result?.winner && <span className={css.winner}><Trophy size={13}/>{teams.get(result.winner)?.name}</span>}
      </div>
    </article>
  );
}

function Games({ slots }: { slots: CenterSlot[] }) {
  return <ol className={css.list}>{slots.map(slot => <li key={slot.ref}><Game slot={slot}/></li>)}</ol>;
}

function Standings({ group }: { group: CenterGroup }) {
  const { tr, teams, selected } = useCenter();
  return (
    <div className={css.tableWrap}>
      <div className={css.line}>
        <strong>{tr("กลุ่ม {group}", {group: group.name})}</strong>
        <span>{group.status} · {group.count}/{group.total}</span>
      </div>
      <div className={css.tableScroll}>
        <table>
          <thead><tr>
            <th>#</th><th>{tr("ทีม")}</th><th>{tr("แข่ง")}</th>
            <th>{tr("ชนะ")}</th><th>{tr("เสมอ")}</th><th>{tr("แพ้")}</th><th>+/-</th><th>{tr("แต้ม")}</th>
          </tr></thead>
          <tbody>{group.rows.map(row => {
            const team = teams.get(row.id);
            return team && <tr key={row.id} data-follow={selected?.id === row.id}>
              <td>{group.count && row.rank != null ? row.rank : "–"}</td>
              <td><TeamLink team={team}/>
                {row.approved ? <small><Check size={13}/>{tr("ผ่านเข้ารอบ")}</small>
                  : row.decision ? <small>{tr(row.decision === "lots" ? "รอจับสลาก" : "รอคำตัดสินผู้จัด")}</small>
                  : group.count > 0 && row.tied && group.count === group.total && <small>{tr("รอตัดสินอันดับ")}</small>}
              </td>
              <td>{row.played}</td><td>{row.won}</td><td>{row.drawn}</td><td>{row.lost}</td><td>{row.gd}</td>
              <td><strong>{row.points}</strong></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </div>
  );
}

function GroupView() {
  const { data, group, tr, navigate } = useCenter();
  return <>
    <Heading icon={TableProperties} title={tr("ตารางคะแนน")}/>
    <nav className={css.groups} aria-label={tr("กลุ่ม")}>
      {data.groups.map(g => <a key={g.id} aria-current={group.id === g.id} href={navigate("standings", {group:g.id})}>{g.name}</a>)}
    </nav>
    <Standings group={group}/>
    <Heading icon={CalendarDays} title={tr("โปรแกรมและผล")}/>
    <Games slots={data.slots.filter(s => s.group === group.id)}/>
  </>;
}

function TeamView({ team, completed }: { team: CenterTeam; completed: boolean }) {
  const { data, favorite, tr, follow } = useCenter();
  const group = data.groups.find(g => g.id === team.group);
  const slots = data.slots.filter(s => s.ids.includes(team.id));
  const next = !completed && slots.find(s => !s.result && s.start >= data.now);
  const watching = favorite?.id === team.id;
  const remaining = slots.filter(s => s !== next);
  return <>
    <div className={css.profile}>
      <Badge team={team}/>
      <div>
        <small>{group && tr("กลุ่ม {group}", {group:group.name})}{team.ksw && " · KSW L.C."}</small>
        <h2>{team.name}</h2>
      </div>
      <div className={css.actions}>
        <button aria-pressed={watching} onClick={() => follow(watching ? "" : team.id)}>
          <Star size={16} fill={watching ? "currentColor" : "none"}/>{watching ? tr("ติดตามแล้ว") : tr("ติดตามทีม")}
        </button>
        <a href={href("team", { team: "" })}>{tr("เปลี่ยนทีม")}</a>
        <Share title={team.name} team={team}/>
      </div>
    </div>
    <div className={completed ? `${css.columns} ${css.history}` : css.columns}>
      <section>
        {next && <>
          <Heading title={tr("นัดถัดไป")} icon={CalendarDays}/>
          <Game slot={next}/>
        </>}
        {group && <><Heading icon={TableProperties} title={tr("ตารางคะแนน")}/><Standings group={group}/></>}
      </section>
      {(!next || remaining.length > 0) && <section>
        <Heading title={completed ? tr("ผลการแข่งขัน") : tr("โปรแกรมและผล")} icon={CalendarDays} count={remaining.length}/>
        {remaining.length ? <Games slots={remaining}/> : <p className={css.empty}>{tr("ยังไม่มีคู่แข่งขัน")}</p>}
      </section>}
    </div>
  </>;
}

function Overview() {
  const { data, navigate, tr, selected } = useCenter();
  const next = data.slots.filter(s => s.start >= data.now && !s.result).slice(0, 4);
  const latest = data.slots.filter(s => s.result).reverse().slice(0, 4);
  const pending = data.slots.filter(s => !s.result).slice(0, 4);
  const schedule = next.length ? next : pending;
  const more = (filter: Record<string, string>) => <a href={navigate("program", filter)}>{tr("ดูทั้งหมด")}<ArrowRight size={16}/></a>;
  return <div className={css.columns}>
    {!!schedule.length && <section>
      <Heading icon={CalendarDays} title={next.length ? tr("โปรแกรมถัดไป") : tr("รอผลการแข่งขัน")}>{more({day:schedule[0].day})}</Heading>
      <Games slots={schedule}/>
    </section>}
    {!!latest.length && <section>
      <Heading icon={Trophy} title={tr("ผลล่าสุด")}>{more({day:"all", status:"finished"})}</Heading>
      <Games slots={latest}/>
    </section>}
    {(!latest.length || !schedule.length) && <section>
      <Heading icon={TableProperties} title={tr("รอบแบ่งกลุ่ม")}/>
      <div className={css.groupList}>
        {data.groups.map(g => <a key={g.id} href={navigate("standings", {group:g.id})}
          data-follow={selected?.group === g.id || undefined}
          data-club={!selected && data.teams.some(t => t.group === g.id && t.ksw) || undefined}>
          <strong>{tr("กลุ่ม {group}", {group:g.name})}</strong>
          <span>{g.rows.map(row => {
            const team = data.teams.find(t => t.id === row.id);
            return team && <Badge team={team} key={row.id}/>;
          })}</span>
          <small>{g.count}/{g.total}</small><ChevronRight size={16}/>
        </a>)}
      </div>
    </section>}
  </div>;
}

function Program() {
  const { tr, data, teams, date, params } = useCenter();
  const { days, venues, stages } = cupOptions(data.groups, data.slots);
  const initial = { day: data.day ?? "", venue:"", stage:"", status:"", query:"" };
  const requested = params.get("day");
  const requestedStatus = params.get("status") ?? "";
  const [filters, set] = useState({
    ...initial,
    day: requested === "all" ? "" : requested && days.includes(requested) ? requested : initial.day,
    status: ["scheduled", "pending", "finished"].includes(requestedStatus) ? requestedStatus : "",
  });
  const [open, reveal] = useState(!!filters.status);
  const { day, venue, stage, status, query } = filters;
  const visible = data.slots.filter(s => {
    const state = s.result ? "finished" : s.ids.length ? "scheduled" : "pending";
    return (!day || day === s.day) && (!venue || venue === s.venue) && (!stage || stage === s.stage)
      && (!status || status === state) && (!query.trim() || ("#" + s.ref).includes(query.trim())
        || s.ids.some(id => teams.has(id) && matches(teams.get(id)!, query, data.groups)));
  });
  const reset = () => set({...initial, day:""});
  const active = [venue,stage,status].filter(Boolean).length;
  return <section id="fixtures">
    <Heading icon={CalendarDays} title={tr("โปรแกรมและผล")} count={visible.length}>
      <button onClick={reset}>{tr("ล้างตัวกรอง")}</button>
    </Heading>
    <div className={css.filters}>
      <select aria-label={tr("วันที่แข่ง")} value={day} onChange={e => set({...filters, day:e.target.value})}>
        <option value="">{tr("ทุกวัน")}</option>
        {days.map(d => <option key={d} value={d}>{date(d)}</option>)}
      </select>
      <label><Search size={16}/><input type="search" aria-label={tr("เลขคู่หรือชื่อทีม")} placeholder={tr("เลขคู่หรือชื่อทีม")} value={query} onChange={e=>set({...filters,query:e.target.value})}/></label>
      <button className={css.icon} aria-label={tr("ตัวกรอง")} aria-expanded={open} aria-controls="match-filters" onClick={() => reveal(!open)}>
        <ListFilter size={18}/>{!!active && <b>{active}</b>}
      </button>
      <div id="match-filters" data-open={open}>
        <select aria-label={tr("สนาม")} value={venue} onChange={e=>set({...filters,venue:e.target.value})}>
          <option value="">{tr("ทุกสนาม")}</option>{venues.map(v=><option key={v}>{v}</option>)}
        </select>
        <select aria-label={tr("รอบ / กลุ่ม")} value={stage} onChange={e=>set({...filters,stage:e.target.value})}>
          <option value="">{tr("ทุกรอบ / กลุ่ม")}</option>
          {stages.map(r=><option key={r}>{r}</option>)}
        </select>
        <select aria-label={tr("สถานะ")} value={status} onChange={e=>set({...filters,status:e.target.value})}>
          <option value="">{tr("ทุกสถานะ")}</option>
          <option value="scheduled">{tr("ตามกำหนด")}</option><option value="pending">{tr("รอทีม")}</option><option value="finished">{tr("จบเกม")}</option>
        </select>
      </div>
    </div>
    {visible.length ? <Games slots={visible}/> : <Empty reset={reset}/>}
  </section>;
}

function Bracket() {
  const { data, tr, params, navigate } = useCenter();
  const title = data.slots.filter(s => s.round != null);
  const rounds = [...new Set(title.map(s => s.round!))].sort((a,b) => a-b).map(index =>
    title.filter(s => s.round === index).sort((a,b) => a.order-b.order));
  const bronze = data.slots.find(s => s.kind === "bronze");
  const requested = params.get("round");
  const current = rounds.find(r => String(r[0].round) === requested)
    ?? rounds.find(r => r.some(s => !s.result)) ?? rounds.at(-1);
  if (!current) return null;
  const all = requested === "all";
  return <>
    <Heading title={tr("สายการแข่งขัน")} icon={GitBranch}/>
    <nav aria-label={tr("รอบการแข่งขัน")} className={css.rounds}>
      <a href={navigate("bracket",{round:"all"})} aria-current={all}>{tr("สายเต็ม")}</a>
      {rounds.map(r => <a key={r[0].round} href={navigate("bracket", {round:String(r[0].round)})} aria-current={!all && r===current}>
        {r[0].stage}
      </a>)}
    </nav>
    <div className={css.tree} data-all={all} tabIndex={0} role="region" aria-label={tr("สายการแข่งขัน")}>
      {rounds.map(round => <section key={round[0].round} data-current={current===round}>
        <h3>{round[0].stage}</h3>
        <ol>{round.map(s => <li key={s.ref}><Game tree slot={s}/></li>)}</ol>
      </section>)}
    </div>
    {bronze && <div className={css.bronze}>
      <Heading title={bronze.stage} icon={Trophy}/>
      <p>{bronze.sources.join(" · ")}</p><Game slot={bronze}/>
    </div>}
  </>;
}

type Props = {
  data: CenterData;
  title: string;
  range: string;
  venue: string;
  status: string;
  cover: string;
  chronicle?: React.ReactNode;
  children: React.ReactNode;
};

export function PublicCompetitionCenter({ data, title, range, venue, status, cover, chronicle, children }: Props) {
  const context = useCenterState(data);
  const { tr, view, selected, favorite, navigate } = context;
  const club = data.teams.find(t => t.ksw);
  const tabs = [
    [LayoutGrid, tr("ภาพรวม")], [CalendarDays, tr("โปรแกรม")], [TableProperties, tr("ตาราง")],
    [GitBranch, tr("สายแข่ง")], [Users, tr("ทีม")],
  ] as const;
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    function move() {
      // A completed team link swaps the Chronicle and the panel in the same render.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(focusView);
    }
    function focusView() {
      const node = panel.current ?? (location.hash === "#chronicle" ? document.getElementById("chronicle") : null);
      if (node && node.getBoundingClientRect().top < 0) node.scrollIntoView({ block:"start", behavior:"instant" });
      node?.focus({ preventScroll:true });
    }
    window.addEventListener("hashchange", move);
    return () => {
      window.removeEventListener("hashchange", move);
      cancelAnimationFrame(frame);
    };
  }, []);
  // Fragments are client-only. Keep the server-rendered Chronicle for the bare URL and its anchors.
  if (chronicle && view !== "team") return chronicle;
  return <Center.Provider value={context}>
    <main className={css.center}>
      <header className={css.mast}>
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element -- Use the competition's existing image URL.
          <img src={cover} alt=""/>
        )}
        <div className={css.wrap}>
          <div>
            <div className={css.line}>
              <span className={css.eyebrow} lang="en">KSW · Competition Center</span>
              <Share title={title}/>
            </div>
            <h1>{title}</h1>
            <div className={css.details}>
              <strong>{status}</strong>
              {range && <span><CalendarDays size={15}/>{range}</span>}
              {venue && <span><MapPin size={15}/>{venue}</span>}
            </div>
          </div>
          <dl className={css.stats}>
            {[[tr("ทีม"),data.teams.length],[tr("ตามแผน"),data.slots.length],
              [tr("จับคู่แล้ว"),data.slots.filter(s => s.ids.length).length],
              [tr("แข่งแล้ว"),data.slots.filter(s => s.result).length]].map(([label,count]) =>
                <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}
          </dl>
        </div>
      </header>
      <div className={css.wrap}>
        <div className={css.tools}>
          {chronicle
            ? <a href="#chronicle"><ArrowLeft size={18}/>{tr("บทสรุปของฤดูกาล")}</a>
            : <a href={href("team", {team:""})}><Search size={18}/>{tr("ค้นหาทีม")}<ChevronRight size={16}/></a>}
          {club && <a href={teamLink(club)}><Badge team={club}/>KSW</a>}
          {favorite && <a className={css.following} href={teamLink(favorite)}><Star size={15} fill="currentColor"/><span>{favorite.name}</span></a>}
          <span className={css.signature} lang="en">Built by KSW. <em>For Every Team.</em></span>
        </div>
      </div>
      <div ref={panel} tabIndex={-1} className={css.panel}>
        {!chronicle && <nav className={css.nav} aria-label={tr("การแข่งขัน")}>
          <div className={css.wrap}>
            {views.map((v,i) => {
              const [Icon, label] = tabs[i];
              return <a key={v} href={navigate(v)} aria-current={view===v ? "page" : undefined}>
                <Icon size={19}/>{label}
              </a>;
            })}
          </div>
        </nav>}
        <div className={css.wrap}>
          {children}
          {view === "overview" && <Overview/>}
          {view === "team" && (selected ? <TeamView key={selected.id} team={selected} completed={!!chronicle}/> : <Directory/>)}
          {view === "program" && <Program key={context.params.toString()}/>}
          {view === "standings" && <GroupView/>}
          {view === "bracket" && <Bracket/>}
          <aside className={css.note}>
            <Shield size={23}/>
            <div><strong lang="en">Built by KSW. <em>For Every Team.</em></strong>
              <p>{tr("KSW รวบรวมข้อมูลเพื่อทุกทีม ไม่ใช่ช่องทางทางการของผู้จัด โปรดตรวจสอบการเปลี่ยนแปลงกับผู้จัดการแข่งขัน")}</p>
            </div>
          </aside>
        </div>
      </div>
    </main>
  </Center.Provider>;
}
