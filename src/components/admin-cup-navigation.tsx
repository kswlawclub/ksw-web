"use client";

import { displayGroups } from "@/lib/cup-display-order";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Boxes, CalendarDays, CheckCircle2, ChevronDown, Circle, CircleDot, LockKeyhole, ShieldCheck, Swords, Trophy, UsersRound } from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { panelForAnchor, panels, selectTeams, type CupPanel, type panelStates } from "@/lib/admin-cup-view";
import { TeamLogo } from "./team-logo";
import type { AdminCompetitionGroup, AdminCompetitionGroupTeam } from "./admin-competition-groups-manager";
import type { AdminCompetitionMatchTeam } from "./admin-competition-match-manager";

const labels = {
  teams: "cw.teams", "group-stage": "cw.groups", program: "cc.matchday",
  qualification: "cc.shortlist", knockout: "cc.knockout", champion: "cw.summary",
};
const icons = { teams: UsersRound, "group-stage": Boxes, program: CalendarDays,
  qualification: ShieldCheck, knockout: Swords, champion: Trophy };
const marks = { complete: CheckCircle2, current: CircleDot, upcoming: Circle, locked: LockKeyhole };

function subscribe(refresh: () => void) {
  const events = ["hashchange", "popstate", "cup-view"];
  events.forEach((name) => window.addEventListener(name, refresh));
  return () => events.forEach((name) => window.removeEventListener(name, refresh));
}

// Keep display filters in the fragment, out of server requests and sporting inputs.
export function useCupLocation() {
  const hash = useSyncExternalStore(subscribe, () => location.hash, () => "");
  const [anchor, query] = hash.slice(1).split("?");
  return { anchor, params: new URLSearchParams(query) };
}

export function changeCupView(patch: Record<string, string>, panel?: CupPanel) {
  const [anchor, query] = location.hash.slice(1).split("?");
  const params = new URLSearchParams(query);
  for (const [name, value] of Object.entries(patch)) {
    if (value) params.set(name, value);
    else params.delete(name);
  }
  // After following a legacy deep link, explicit choices supersede its implicit scope.
  const destination = panel ?? panelForAnchor(anchor);
  const target = destination ? "cup-" + destination : anchor;
  if (anchor === "cup-knockout-d2" && !patch.division) params.set("division","division_2");
  const hash = "#" + target + (params.size ? "?" + params : "");
  if (hash === location.hash) return;
  if (panel) history.pushState(null, "", hash);
  else history.replaceState(null, "", hash);
  window.dispatchEvent(new Event("cup-view"));
}

export function useCupPanel(states: ReturnType<typeof panelStates>) {
  const { anchor } = useCupLocation();
  const current = panels.find((key) => states[key] === "current") ?? "champion";
  // Revalidation can strip a fragment. Keep the last view even when the sport
  // workflow advances, e.g. approving seeds unlocks the first knockout round.
  const [lastView, setLastView] = useState(current);
  const panel = panelForAnchor(anchor) ?? lastView;
  if (panel !== lastView) setLastView(panel);
  useEffect(() => {
    if (!panelForAnchor(location.hash.slice(1).split("?")[0])) {
      history.replaceState(null, "", "#cup-" + panel);
      window.dispatchEvent(new Event("cup-view"));
    }
  }, [panel, anchor]);
  return panel;
}

export function CupNavigation({ panel, states }: { panel: CupPanel; states: ReturnType<typeof panelStates> }) {
  const tr = useCopy();
  const current = panels.find((key) => states[key] === "current");
  const Icon = icons[panel];
  return <nav className="cw-nav" id="cup-workspace-nav" aria-label={tr("cc.manage")}>
    <div className="cw-picker">
      <Icon size={20} aria-hidden />
      <div><small>{current ? tr("cc.next") + " · " + tr(labels[current]) : tr("cw.complete")}</small>
        <strong>{tr(labels[panel])}</strong></div>
      <ChevronDown size={18} aria-hidden />
      <select aria-label={tr("cc.manage")} value={panel} onChange={e => changeCupView({}, e.target.value as CupPanel)}>
        {panels.map((key) => <option key={key} value={key}>{tr(labels[key])} · {tr("cw." + states[key])}</option>)}
      </select>
    </div>
    {panels.map((key) => {
      const Symbol = icons[key], Mark = marks[states[key]];
      return <button type="button" key={key} data-panel={key} data-state={states[key]}
        aria-current={key === panel ? "page" : undefined} onClick={() => changeCupView({}, key)}>
        <Symbol size={18} aria-hidden/><strong>{tr(labels[key])}</strong>
        <small><Mark size={13} aria-hidden/>{tr("cw." + states[key])}</small>
      </button>;
    })}
  </nav>;
}

export function CupSwitch({ field, label, options, selected }: {
  field: string; label: string; options: { value: string; text: string }[]; selected: string;
}) {
  if (!options.length) return null;
  return <div role="group" aria-label={label} className="cw-switch" data-field={field}>
    {options.map(({value,text}) => <button key={value} type="button" aria-pressed={selected === value}
      onClick={() => changeCupView({[field]:value})}>{text}</button>)}
  </div>;
}

export function GroupSwitch({ groups, teams, results, selected }: {
  groups: AdminCompetitionGroup[]; teams: AdminCompetitionGroupTeam[]; selected: string;
  results: {group_id: string; finished_matches: number; total_required_matches: number}[];
}) {
  const tr = useCopy();
  return <>
    <CupSwitch field="group" label={tr("cw.groups")} selected={selected}
      options={groups.map(g => ({ value:g.id, text:g.name }))}/>
    {groups.filter(g => g.id === selected).map(g => {
      const table = results.find(r => r.group_id === g.id);
      return <div key={g.id} className="cw-detail">
        <strong>{g.label || g.name}</strong>
        <span>{tr("cc.teams",{n:teams.filter(t => t.group_id === g.id).length})}</span>
        {table && <span>{tr("cc.score",{n:table.finished_matches,total:table.total_required_matches})}</span>}
      </div>;
    })}
  </>;
}

export function CupTeams({ competitionId, teams, groups, entries, codes, locked }: {
  competitionId: string; teams: AdminCompetitionMatchTeam[]; groups: AdminCompetitionGroup[];
  entries: AdminCompetitionGroupTeam[]; codes: Map<string,string>; locked: boolean;
}) {
  const tr = useCopy();
  const { params } = useCupLocation();
  const assignments = new Map(entries.map(t => [t.team_id, t.group_id]));
  const names = new Map(groups.map(g => [g.id, g.label || g.name]));
  const search = params.get("team") ?? "", filter = params.get("pool") ?? "";
  const group = filter === "none" || names.has(filter) ? filter : "";
  const ksw = params.get("ksw") === "1", sort = params.get("sort") === "name" ? "name" : "group";
  const visible = selectTeams(teams, assignments, [...names.keys()], { search, group, ksw, sort });
  return <section id="cup-teams" className="cw-sheet">
    <div className="cw-heading"><h2>{tr("ทีมที่เข้าแข่งขัน")}</h2>
      {!locked && <Link href={`/admin/teams?competition=${encodeURIComponent(competitionId)}`}>{tr("จัดการทีม")}</Link>}
    </div>
    <div className="cw-search">
      <input type="search" placeholder={tr("cw.search")} aria-label={tr("cw.search")} value={search} onChange={e => changeCupView({team:e.target.value})}/>
      <select value={group} aria-label={tr("cw.groups")} onChange={e => changeCupView({pool:e.target.value})}>
        <option value="">{tr("cw.all")}</option><option value="none">{tr("cw.none")}</option>
        {(locked ? displayGroups(groups) : groups).map(g => <option key={g.id} value={g.id}>{g.label || g.name}</option>)}
      </select>
      <select value={sort} aria-label={tr("cc.sort")} onChange={e => changeCupView({sort:e.target.value})}>
        <option value="group">{tr("cw.byGroup")}</option><option value="name">{tr("cw.byName")}</option>
      </select>
      <label><input type="checkbox" checked={ksw} onChange={e => changeCupView({ksw:e.target.checked?"1":""})}/> KSW</label>
    </div>
    <div className="cc-total"><span role="status">{visible.length ? tr("cw.found",{n:visible.length,total:teams.length}) : tr("cw.noTeams")}</span>
      <button type="button" onClick={() => changeCupView({team:"",pool:"",ksw:"",sort:""})}>{tr("tc.reset")}</button></div>
    <ul className="cw-teams">{visible.map(t => <li key={t.id}>
      <TeamLogo className="!size-8 shrink-0 !bg-[#102941] whitespace-nowrap" initials={(t.short_name || t.name).slice(0,3)} logoUrl={t.logo_url ?? ""} teamName={t.name}/>
      <div><strong>{t.name}</strong>{t.short_name && t.short_name !== t.name && <small>{t.short_name}</small>}</div>
      {t.is_ksw && <b>KSW</b>}
      <span>{codes.get(t.id) ?? names.get(assignments.get(t.id) ?? "") ?? tr("cw.none")}</span>
    </li>)}</ul>
  </section>;
}

// Lazy first visit; switching panels doesn't tear down partially edited forms.
export function RetainedPanel({ active, children }: { active: boolean; children: React.ReactNode }) {
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  return active || visited ? <div hidden={!active}>{children}</div> : null;
}
