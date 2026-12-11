"use client";

import { useCopy } from "@/i18n/admin-client";
import { FormEvent, type ReactNode, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardList,
  Layers3,
  ListOrdered,
  Pencil,
  ShieldCheck,
  Swords,
  Trash2,
  UserRoundPlus,
  UsersRound,
} from "lucide-react";
import { TeamLogo } from "@/components/team-logo";
import {
  assignCompetitionTeamToGroup,
  createCompetitionGroups,
  createCompetitionGroup,
  deleteCompetitionGroup,
  generateCupGroupFixtures,
  updateCompetitionGroup,
  updateCompetitionGroupQualifiers,
  type CupGroupFixturePreviewPair,
} from "@/app/admin/competitions/[id]/group-actions";
import { nextAvailableCompetitionGroupNames } from "@/lib/competition-group-names";
import {
  calculateCupGroupStandings,
  type CupGroupRow,
  type CupGroupStanding,
} from "@/lib/cup-group-standings";
import { compareTeamsByName } from "@/lib/team-sort";

export type AdminCompetitionGroup = {
  id: string;
  label: string;
  name: string;
  qualifiers_count: number;
  sort_order: number;
};

export type AdminCompetitionGroupTeam = {
  competition_team_id: string;
  display_order: number;
  group_id: string | null;
  is_active: boolean;
  is_ksw: boolean;
  logo_url: string | null;
  name: string;
  short_name: string | null;
  team_id: string;
};

type GroupForm = {
  id: string;
  label: string;
  name: string;
  sortOrder: string;
};

const emptyForm: GroupForm = {
  id: "",
  label: "",
  name: "",
  sortOrder: "0",
};

function teamInitials(team: AdminCompetitionGroupTeam) {
  return (team.short_name || team.name || "FC").slice(0, 3).toUpperCase();
}

function groupDisplayName(group: AdminCompetitionGroup) {
  return group.label || `Group ${group.name}`;
}

function unassignedFirst(groups: AdminCompetitionGroup[]) {
  return [...groups].sort((a, b) => {
    const orderDiff = a.sort_order - b.sort_order;
    if (orderDiff) return orderDiff;
    return groupDisplayName(a).localeCompare(groupDisplayName(b));
  });
}

function WorkflowStep({
  completedPresentation = false,
  label,
  status,
}: {
  completedPresentation?: boolean;
  label: string;
  status: "available" | "coming" | "done";
}) {
  const tr = useCopy();
  const className =
    status === "done"
      ? "border-emerald-700/20 bg-emerald-50 text-emerald-800"
      : status === "available"
        ? "border-[#d8ad45]/35 bg-[#fff7e6] text-[#8a6418]"
        : "border-slate-200 bg-slate-50 text-slate-500";

  return (
    <li className={`flex min-w-0 items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-xs font-black ${className}`}>
      <span className="min-w-0">{label}</span>
      <span className="inline-flex shrink-0 items-center rounded-full bg-white/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.12em]">
        {completedPresentation ? <span className="inline-flex items-center gap-1"><Check aria-hidden="true" className="size-3 shrink-0" />{tr("COMPLETED")}</span> : status === "coming" ? tr("Coming next") : tr("Available")}
      </span>
    </li>
  );
}

export function AdminCompetitionGroupsManager({
  competitionStatus,
  competitionId,
  groups,
  matches,
  onMatchesChange,
  renderGroupProgram,
  schemaReady,
  teams,
}: {
  competitionStatus?: string | null;
  competitionId: string;
  groups: AdminCompetitionGroup[];
  matches: CupGroupRow[];
  onMatchesChange?: (matches: CupGroupRow[]) => void;
  renderGroupProgram?: (group: AdminCompetitionGroup, teams: AdminCompetitionGroupTeam[]) => ReactNode;
  schemaReady: boolean;
  teams: AdminCompetitionGroupTeam[];
}) {
  const tr = useCopy();
  const router = useRouter();
  const [form, setForm] = useState<GroupForm>(emptyForm);
  const [groupCount, setGroupCount] = useState("0");
  const [createdGroups, setCreatedGroups] = useState<AdminCompetitionGroup[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [assigningId, setAssigningId] = useState("");
  const [fixtureActionGroupId, setFixtureActionGroupId] = useState("");
  const [fixturePreviewByGroup, setFixturePreviewByGroup] = useState<Record<string, CupGroupFixturePreviewPair[]>>({});
  const [qualifierActionGroupId, setQualifierActionGroupId] = useState("");
  const [groupOverrides, setGroupOverrides] = useState<Record<string, string | null>>({});
  const localGroups = useMemo(() => {
    const groupIds = new Set(groups.map((group) => group.id));
    return unassignedFirst([...groups, ...createdGroups.filter((group) => !groupIds.has(group.id))]);
  }, [createdGroups, groups]);
  const sortedGroups = useMemo(() => unassignedFirst(localGroups), [localGroups]);
  const groupStandings = useMemo(
    () => calculateCupGroupStandings({ groups: localGroups, matches, teams }),
    [localGroups, matches, teams],
  );
  const standingsByGroup = useMemo(
    () => new Map(groupStandings.map((standing) => [standing.group_id, standing])),
    [groupStandings],
  );
  const effectiveTeams = useMemo(
    () => teams.map((team) => ({
      ...team,
      group_id: Object.prototype.hasOwnProperty.call(groupOverrides, team.competition_team_id)
        ? groupOverrides[team.competition_team_id]
        : team.group_id,
    })),
    [groupOverrides, teams],
  );
  const teamsByGroup = useMemo(() => {
    const grouped = new Map<string, AdminCompetitionGroupTeam[]>();
    effectiveTeams.forEach((team) => {
      const key = team.group_id || "";
      grouped.set(key, [...(grouped.get(key) ?? []), team]);
    });
    grouped.forEach((items, key) => {
      grouped.set(
        key,
        [...items].sort((a, b) => {
          const orderDiff = a.display_order - b.display_order;
          if (orderDiff) return orderDiff;
          return compareTeamsByName(
            { id: a.team_id, name: a.name },
            { id: b.team_id, name: b.name },
          );
        }),
      );
    });
    return grouped;
  }, [effectiveTeams]);
  const assignedCount = effectiveTeams.filter((team) => team.group_id).length;
  const unassignedTeams = [...(teamsByGroup.get("") ?? [])].sort((a, b) =>
    compareTeamsByName(
      { id: a.team_id, name: a.name },
      { id: b.team_id, name: b.name },
    ),
  );
  const [showAllUnassignedTeams, setShowAllUnassignedTeams] = useState(false);
  const visibleUnassignedTeams = showAllUnassignedTeams ? unassignedTeams : unassignedTeams.slice(0, 16);
  const requestedGroupCount = Number(groupCount);
  const isCompetitionCompleted = competitionStatus === "completed";
  const groupsToAdd = Number.isInteger(requestedGroupCount) && requestedGroupCount > localGroups.length
    ? nextAvailableCompetitionGroupNames(localGroups.map((group) => group.name), requestedGroupCount - localGroups.length)
    : [];

  function editGroup(group: AdminCompetitionGroup) {
    setForm({
      id: group.id,
      label: group.label,
      name: group.name,
      sortOrder: String(group.sort_order),
    });
    setMessage("");
    setError("");
  }

  function resetForm() {
    setForm(emptyForm);
    setError("");
  }

  async function saveGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");

    const payload = {
      competitionId,
      label: form.label,
      name: form.name,
      sortOrder: form.sortOrder,
    };
    const result = form.id
      ? await updateCompetitionGroup(competitionId, form.id, payload)
      : await createCompetitionGroup(payload);

    setSaving(false);

    if (!result.ok) {
      setError(result.error ?? "Could not save group.");
      return;
    }

    setMessage(form.id ? "Group updated." : "Group created.");
    setForm(emptyForm);
    router.refresh();
  }

  async function createGroups(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    const result = await createCompetitionGroups(competitionId, groupCount);
    setSaving(false);

    if (!result.ok) {
      setError(result.error ?? "ไม่สามารถสร้างกลุ่มได้");
      return;
    }

    const createdGroups = result.groups ?? [];
    if (createdGroups.length) {
      setCreatedGroups((current) => [...current, ...createdGroups]);
      setMessage(`สร้าง ${createdGroups.length} กลุ่มแล้ว: ${createdGroups.map((group) => group.name).join(", ")}`);
    } else {
      setMessage(`มีครบ ${result.targetCount ?? requestedGroupCount} กลุ่มแล้ว`);
    }
    router.refresh();
  }

  async function removeGroup(group: AdminCompetitionGroup) {
    const confirmed = window.confirm(
      tr("ลบ {group} หรือไม่? ทีมจะยังอยู่ในรายการแข่งขันแต่ยังไม่มีกลุ่ม", {group:groupDisplayName(group)}),
    );

    if (!confirmed) return;

    setMessage("");
    setError("");
    const result = await deleteCompetitionGroup(competitionId, group.id);

    if (!result.ok) {
      setError(result.error ?? "Could not delete group.");
      return;
    }

    setMessage("Group deleted. Assigned teams are now unassigned.");
    setCreatedGroups((current) => current.filter((currentGroup) => currentGroup.id !== group.id));
    if (form.id === group.id) setForm(emptyForm);
    router.refresh();
  }

  async function assignTeam(team: AdminCompetitionGroupTeam, groupId: string) {
    setAssigningId(team.competition_team_id);
    setMessage("");
    setError("");
    const result = await assignCompetitionTeamToGroup({
      competitionId,
      competitionTeamId: team.competition_team_id,
      groupId: groupId || null,
    });

    setAssigningId("");

    if (!result.ok) {
      setError(result.error ?? "Could not update team group.");
      return;
    }

    setGroupOverrides((current) => ({ ...current, [team.competition_team_id]: groupId || null }));
    setMessage(groupId ? "Team moved to group." : "Team moved to unassigned.");
    router.refresh();
  }

  async function generateFixtures(group: AdminCompetitionGroup) {
    setFixtureActionGroupId(group.id);
    setMessage("");
    setError("");
    const result = await generateCupGroupFixtures(competitionId, group.id);
    setFixtureActionGroupId("");

    if (!result.ok) {
      setError(result.error ?? "Could not generate fixtures.");
      return;
    }

    setFixturePreviewByGroup((current) => ({ ...current, [group.id]: result.pairs ?? [] }));
    if (result.matches) {
      onMatchesChange?.([
        ...matches.filter((match) => match.group_id !== group.id),
        ...result.matches,
      ]);
    }
    setMessage(
      `${groupDisplayName(group)} fixtures generated: ${result.createdCount ?? 0} created, ${result.skippedCount ?? 0} skipped.`,
    );
    router.refresh();
  }

  async function updateQualifiers(group: AdminCompetitionGroup, value: string, teamCount: number) {
    const qualifiersCount = Number(value);

    setMessage("");
    setError("");

    if (!Number.isInteger(qualifiersCount) || qualifiersCount < 0) {
      setError("Teams qualifying must be zero or a whole number.");
      return;
    }

    if (qualifiersCount > teamCount) {
      setError("Teams qualifying cannot exceed the teams currently in this group.");
      return;
    }

    setQualifierActionGroupId(group.id);
    const result = await updateCompetitionGroupQualifiers({
      competitionId,
      groupId: group.id,
      qualifiersCount,
    });
    setQualifierActionGroupId("");

    if (!result.ok) {
      setError(result.error ?? "Could not update teams qualifying.");
      return;
    }

    setMessage(`${groupDisplayName(group)} qualification setting updated.`);
    router.refresh();
  }

  function GroupStandingsTable({ standings }: { standings: CupGroupStanding }) {
  const tr = useCopy();
    if (!standings.team_count) {
      return (
        <p className="mt-4 rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-600">
          {tr("ยังไม่มีทีมในกลุ่มนี้")}
        </p>
      );
    }

    return (
      <div className="mt-4 overflow-hidden rounded-md border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-200 bg-[#fffdf8] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.16em] text-[#8a6418]"><ListOrdered aria-hidden="true" className="size-3.5 shrink-0" />{tr("Group Standings")}</p>
            <p className="mt-1 text-xs font-bold text-slate-500">
              {standings.is_complete ? tr("แข่งครบแล้ว") : tr("สถานะชั่วคราว")} · {standings.finished_matches}/{standings.total_required_matches} {tr("results")}
            </p>
          </div>
          {!standings.finished_matches ? (
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-slate-500">
              {tr("No results yet")}
            </span>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-separate border-spacing-0 text-left text-xs">
            <thead className="bg-[#061426] text-white">
              <tr>
                {["#", "Team", "P", "W", "D", "L", "GF", "GA", "GD", "Pts", "Status"].map((label) => (
                  <th className="px-3 py-2 font-black" key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {standings.rows.map((row) => (
                <tr className={row.qualifies ? "bg-[#f0fdf4]" : "bg-white"} key={row.team_id}>
                  <td className="border-b border-slate-100 px-3 py-2.5 font-black">{row.position}</td>
                  <td className="min-w-44 border-b border-slate-100 px-3 py-2.5 font-black text-[#061426]">
                    <span className="break-words">{row.team_name}</span>
                    {row.tie_unresolved ? (
                      <span className="mt-1 block text-[10px] font-bold text-[#8a6418]">{tr("อันดับยังเสมอกัน")}</span>
                    ) : null}
                  </td>
                  {[row.played, row.won, row.drawn, row.lost, row.goals_for, row.goals_against, row.goal_difference, row.points].map((value, index) => (
                    <td className="border-b border-slate-100 px-3 py-2.5 font-bold" key={index}>{value}</td>
                  ))}
                  <td className="border-b border-slate-100 px-3 py-2.5">
                    {row.qualifies ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-black text-emerald-700">
                        <ShieldCheck aria-hidden="true" className="size-3 shrink-0" />{tr("ผ่านเข้ารอบ")}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  function TeamAssignmentRow({ team }: { team: AdminCompetitionGroupTeam }) {
  const tr = useCopy();
    return (
      <div className="grid min-w-0 gap-2 rounded-md border border-slate-200 bg-[#fffdf8] p-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <TeamLogo
            className="!size-8 shrink-0 bg-[#061426]"
            initials={teamInitials(team)}
            logoUrl={team.logo_url ?? ""}
            teamName={team.name}
          />
          <p className="min-w-0 flex-1 break-words text-sm font-black leading-5 text-[#061426]">{team.name}</p>
          {team.is_ksw ? <span className="shrink-0 rounded-full bg-[#fff7e6] px-2 py-1 text-[10px] font-black text-[#8a6418]">KSW</span> : null}
        </div>
        <label className="grid min-w-0 gap-1 text-[11px] font-black text-slate-600">
          <span className="sr-only">{tr("เลือกกลุ่มสำหรับ")} {team.name}</span>
          <select
            aria-label={`เลือกกลุ่มสำหรับ ${team.name}`}
            className="min-h-10 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-[#061426] outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={assigningId === team.competition_team_id || !schemaReady}
            onChange={(event) => void assignTeam(team, event.target.value)}
            value={team.group_id ?? ""}
          >
            <option value="">{tr("ยังไม่จัดกลุ่ม")}</option>
            {sortedGroups.map((group) => (
              <option key={group.id} value={group.id}>
                {groupDisplayName(group)}
              </option>
            ))}
          </select>
        </label>
      </div>
    );
  }

  function UnassignedTeamCard({ team }: { team: AdminCompetitionGroupTeam }) {
  const tr = useCopy();
    return (
      <div className="grid min-w-0 gap-2 rounded-md border border-slate-200 bg-[#fffdf8] p-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <TeamLogo
            className="!size-8 shrink-0 bg-[#061426]"
            initials={teamInitials(team)}
            logoUrl={team.logo_url ?? ""}
            teamName={team.name}
          />
          <p className="min-w-0 flex-1 break-words text-sm font-black leading-5 text-[#061426]">{team.name}</p>
          {team.is_ksw ? <span className="shrink-0 rounded-full bg-[#fff7e6] px-2 py-1 text-[10px] font-black text-[#8a6418]">KSW</span> : null}
        </div>
        <label className="grid min-w-0 gap-1 text-[11px] font-black text-slate-600">
          {tr("จัดเข้ากลุ่ม")}
          <select
            className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-[#061426] outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={assigningId === team.competition_team_id || !schemaReady}
            onChange={(event) => void assignTeam(team, event.target.value)}
            value={team.group_id ?? ""}
          >
            <option value="">{tr("ยังไม่จัดกลุ่ม")}</option>
            {sortedGroups.map((group) => <option key={group.id} value={group.id}>{groupDisplayName(group)}</option>)}
          </select>
        </label>
      </div>
    );
  }

  return (
    <section className="mx-auto w-full max-w-7xl scroll-mt-28 px-4 pb-10 sm:px-6 lg:px-10" id="groups-summary">
      <article className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 shadow-sm shadow-slate-900/5 sm:p-5">
        <div className="mb-3 h-0.5 w-12 rounded-full bg-[#d8ad45]" />
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.18em] text-[#8a6418]"><Layers3 aria-hidden="true" className="size-4 shrink-0" />{tr("Cup Workspace")}</p>
            <h2 className="mt-2 inline-flex items-center gap-2 text-2xl font-black"><ClipboardList aria-hidden="true" className="size-5 shrink-0 text-[#061426]" />{tr("Group Stage")}</h2>
            <p className="mt-1 text-sm font-semibold text-slate-600">
              {tr("Create cup groups and assign participating teams before building group-stage fixtures.")}
            </p>
            <a className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-black text-[#061426] hover:border-[#d8ad45]" href="#cup-workspace-nav">{tr("กลับเมนูลัด")}<ChevronRight aria-hidden="true" className="size-4 shrink-0" /></a>
          </div>
          <div className="grid w-full grid-cols-3 gap-2 text-center lg:w-auto lg:min-w-[300px]">
            <div className="rounded-md border border-slate-200 bg-[#fffdf8] px-3 py-2.5">
              <p className="text-[10px] font-black uppercase tracking-[0.12em] text-slate-500">{tr("Groups")}</p>
              <p className="text-xl font-black">{localGroups.length}</p>
            </div>
            <div className="rounded-md border border-slate-200 bg-[#fffdf8] px-3 py-2.5">
              <p className="text-[10px] font-black uppercase tracking-[0.12em] text-slate-500">{tr("Assigned")}</p>
              <p className="text-xl font-black">{assignedCount}</p>
            </div>
            <div className="rounded-md border border-slate-200 bg-[#fffdf8] px-3 py-2.5">
              <p className="text-[10px] font-black uppercase tracking-[0.12em] text-slate-500">{tr("Unassigned")}</p>
              <p className="text-xl font-black">{unassignedTeams.length}</p>
            </div>
          </div>
        </div>

        {!schemaReady ? (
          <p className="mt-5 rounded-lg border border-[#9b1c1f]/25 bg-[#9b1c1f]/10 px-4 py-3 text-sm font-bold text-[#9b1c1f]">
            {tr("Group data could not be loaded. Apply the M13C migration before managing cup groups.")}
          </p>
        ) : null}

        <ol className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <WorkflowStep completedPresentation={isCompetitionCompleted} label={tr("1. เพิ่มทีม")} status={isCompetitionCompleted ? "done" : teams.length ? "done" : "available"} />
          <WorkflowStep completedPresentation={isCompetitionCompleted} label={tr("2. สร้างกลุ่ม")} status={isCompetitionCompleted ? "done" : localGroups.length ? "done" : "available"} />
          <WorkflowStep completedPresentation={isCompetitionCompleted} label={tr("3. จัดทีมลงกลุ่ม")} status={isCompetitionCompleted ? "done" : assignedCount ? "done" : "available"} />
          <WorkflowStep completedPresentation={isCompetitionCompleted} label={tr("4. สร้างการแข่งขันรอบแบ่งกลุ่ม")} status={isCompetitionCompleted ? "done" : assignedCount ? "available" : "coming"} />
          <WorkflowStep completedPresentation={isCompetitionCompleted} label={tr("5. ตารางคะแนนและทีมเข้ารอบ")} status={isCompetitionCompleted ? "done" : "coming"} />
          <WorkflowStep completedPresentation={isCompetitionCompleted} label={tr("6. Knockout bracket")} status={isCompetitionCompleted ? "done" : "coming"} />
        </ol>

        {form.id ? <form className="mt-5 grid gap-3 rounded-md border border-[#d8ad45]/30 bg-[#fffaf0] p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_140px_auto] lg:items-end" onSubmit={saveGroup}>
          <label className="grid min-w-0 gap-2 text-sm font-black">
            {tr("Group Name")}
            <input
              className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
              disabled={!schemaReady}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="A"
              required
              value={form.name}
            />
          </label>
          <label className="grid min-w-0 gap-2 text-sm font-black">
            {tr("Display Label")}
            <input
              className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
              disabled={!schemaReady}
              onChange={(event) => setForm((current) => ({ ...current, label: event.target.value }))}
              placeholder={tr("Group A")}
              value={form.label}
            />
          </label>
          <label className="grid min-w-0 gap-2 text-sm font-black">
            {tr("Sort Order")}
            <input
              className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
              disabled={!schemaReady}
              onChange={(event) => setForm((current) => ({ ...current, sortOrder: event.target.value }))}
              step="1"
              type="number"
              value={form.sortOrder}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] hover:bg-[#091f39] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={saving || !schemaReady}
              type="submit"
            >
              <Pencil aria-hidden="true" className="size-4 shrink-0" />{saving ? tr("Saving...") : form.id ? tr("Update Group") : tr("Add Group")}
            </button>
            {form.id ? (
              <button className="min-h-11 rounded-md border border-slate-200 px-4 py-2 text-sm font-black" onClick={resetForm} type="button">
                {tr("Cancel")}
              </button>
            ) : null}
          </div>
        </form> : <form className="mt-5 grid min-w-0 gap-3 rounded-md border border-[#d8ad45]/30 bg-[#fffaf0] p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end" onSubmit={createGroups}>
          <label className="grid min-w-0 gap-2 text-sm font-black">{tr("จำนวนกลุ่ม")}
            <input className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20" disabled={!schemaReady || saving} max="64" min="1" onChange={(event) => setGroupCount(event.target.value)} placeholder="8" required step="1" type="number" value={groupCount} />
          </label>
          <button className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md bg-[#061426] px-4 py-2 text-sm font-black text-[#f4d58a] hover:bg-[#091f39] disabled:cursor-not-allowed disabled:opacity-60" disabled={saving || !schemaReady} type="submit"><Layers3 aria-hidden="true" className="size-4 shrink-0" />{saving ? tr("กำลังสร้าง...") : tr("สร้างกลุ่ม")}</button>
          <p className="text-sm font-bold text-slate-600 sm:col-span-2">{tr("มีอยู่แล้ว")} {localGroups.length} {tr("กลุ่ม")}{groupsToAdd.length ? ` · จะเพิ่ม ${groupsToAdd.length} กลุ่ม: Group ${groupsToAdd[0]} ถึง Group ${groupsToAdd[groupsToAdd.length - 1]}` : requestedGroupCount === localGroups.length && requestedGroupCount > 0 ? ` · มีครบ ${requestedGroupCount} กลุ่มแล้ว` : requestedGroupCount > 0 && requestedGroupCount < localGroups.length ? ` · มีกลุ่มมากกว่าจำนวนที่ระบุ ระบบจะไม่ลบกลุ่มอัตโนมัติ` : ""}</p>
        </form>}

        {error ? (
          <p className="mt-4 rounded-md border border-[#9b1c1f]/25 bg-[#9b1c1f]/10 px-3 py-2 text-sm font-bold text-[#9b1c1f]">
            {tr(error)}
          </p>
        ) : null}
        {message ? (
          <p className="mt-4 rounded-md border border-emerald-700/20 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">
            {tr(message)}
          </p>
        ) : null}

        {!teams.length ? (
          <p className="mt-5 rounded-lg border border-[#d8ad45]/35 bg-[#fff7e6] px-4 py-3 text-sm font-bold text-[#8a6418]">
            {tr("This cup has no teams yet. Add participants from Manage Teams before assigning groups.")}
          </p>
        ) : null}

        <div className="mt-5 grid gap-3">
          {sortedGroups.length ? (
            sortedGroups.map((group) => {
              const groupTeams = teamsByGroup.get(group.id) ?? [];
              const previewPairs = fixturePreviewByGroup[group.id] ?? [];
              const missingPreviewCount = previewPairs.filter((pair) => !pair.exists).length;
              const standings = standingsByGroup.get(group.id);
              return (
                <article className="min-w-0 rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm shadow-slate-900/5 sm:p-4" key={group.id}>
                  <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-black uppercase tracking-[0.16em] text-[#8a6418]">
                        {group.name}
                      </p>
                      <h3 className="mt-1 break-words text-xl font-black">{groupDisplayName(group)}</h3>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500">
                        <UsersRound aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                        {groupTeams.length} {tr("ทีม · ผ่านเข้ารอบ")} {group.qualifiers_count} {tr("ทีม")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-slate-200 px-3 py-2 text-xs font-black text-[#061426] hover:border-[#d8ad45]"
                        onClick={() => editGroup(group)}
                        type="button"
                      >
                        <Pencil aria-hidden="true" className="size-3.5 shrink-0" />{tr("Edit")}
                      </button>
                      <button
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#9b1c1f]/30 px-3 py-2 text-xs font-black text-[#9b1c1f] hover:bg-[#9b1c1f]/10"
                        onClick={() => void removeGroup(group)}
                        type="button"
                      >
                        <Trash2 aria-hidden="true" className="size-3.5 shrink-0" />{tr("Delete")}
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 grid gap-3 rounded-md border border-slate-200 bg-[#fffdf8] p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:items-end">
                    <label className="grid min-w-0 gap-2 text-xs font-black text-slate-600">
                      <span className="inline-flex items-center gap-1.5"><ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-emerald-700" />{tr("Teams qualifying")}</span>
                      <input
                        className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-[#061426] outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={!schemaReady || qualifierActionGroupId === group.id}
                        max={groupTeams.length}
                        min="0"
                        onBlur={(event) => void updateQualifiers(group, event.target.value, groupTeams.length)}
                        step="1"
                        type="number"
                        defaultValue={group.qualifiers_count}
                      />
                    </label>
                    <p className="text-xs font-bold leading-5 text-slate-500">
                      {tr("Maximum")} {groupTeams.length} {tr("team")}{groupTeams.length === 1 ? "" : "s"} {tr("in this group.")}
                    </p>
                  </div>
                  {standings ? <GroupStandingsTable standings={standings} /> : null}
                  <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                    {groupTeams.length ? (
                      groupTeams.map((team) => <TeamAssignmentRow key={team.competition_team_id} team={team} />)
                    ) : (
                      <p className="rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-600 xl:col-span-4">
                        {tr("This group is empty.")}
                      </p>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#d8ad45]/45 px-3 py-2 text-xs font-black text-[#061426] hover:bg-[#fff7e6] disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={!schemaReady || fixtureActionGroupId === group.id || groupTeams.length < 2}
                      onClick={() => void generateFixtures(group)}
                      type="button"
                    >
                      <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-[#8a6418]" />{fixtureActionGroupId === group.id ? tr("กำลังสร้าง...") : tr("สร้างโปรแกรมการแข่งขัน")}
                    </button>
                  </div>
                  {groupTeams.length < 2 ? (
                    <p className="mt-3 rounded-md border border-[#d8ad45]/35 bg-[#fff7e6] px-3 py-2 text-xs font-bold text-[#8a6418]">
                      {tr("ต้องมีอย่างน้อย 2 ทีมในกลุ่มก่อนสร้างคู่แข่งขัน")}
                    </p>
                  ) : null}
                  {previewPairs.length ? (
                    <div className="mt-3 rounded-md border border-[#d8ad45]/30 bg-[#fffaf0] p-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.16em] text-[#8a6418]">
                            <Swords aria-hidden="true" className="size-3.5 shrink-0" />{tr("Fixture Preview")}
                          </p>
                          <p className="mt-1 text-sm font-bold text-slate-600">
                            {previewPairs.length} {tr("fixtures ·")} {missingPreviewCount} {tr("to create")}
                          </p>
                        </div>
                        <button
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-[#061426] px-4 py-2 text-xs font-black text-[#f4d58a] hover:bg-[#091f39] disabled:cursor-not-allowed disabled:opacity-60"
                          disabled={fixtureActionGroupId === group.id || missingPreviewCount === 0}
                          onClick={() => void generateFixtures(group)}
                          type="button"
                        >
                          <Swords aria-hidden="true" className="size-4 shrink-0" />{missingPreviewCount === 0 ? tr("All Created") : tr("Confirm Generate")}
                        </button>
                      </div>
                      <div className="mt-3 grid gap-2">
                        {previewPairs.map((pair) => (
                          <div
                            className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-md border border-white bg-white px-3 py-2 text-sm font-bold text-[#061426]"
                            key={`${pair.homeTeamId}-${pair.awayTeamId}`}
                          >
                            <span className="min-w-0 break-words">{pair.homeTeamName} {tr("vs")} {pair.awayTeamName}</span>
                            <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] ${
                              pair.exists ? "bg-slate-100 text-slate-500" : "bg-[#d8ad45]/15 text-[#8a6418]"
                            }`}>
                              {pair.exists ? "Existing" : tr("New")}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {renderGroupProgram ? renderGroupProgram(group, groupTeams) : null}
                </article>
              );
            })
          ) : (
            <p className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600">
              {tr("No groups yet. Create Group A, Group B, or another group to start the cup group stage.")}
            </p>
          )}
        </div>

        <section className="mt-5 rounded-lg border border-slate-200 bg-[#fffdf8] p-3.5 sm:p-4">
          <h3 className="inline-flex items-center gap-2 text-xl font-black"><UserRoundPlus aria-hidden="true" className="size-5 shrink-0 text-[#8a6418]" />{tr("ทีมที่ยังไม่จัดกลุ่ม")}</h3>
          <div className="mt-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-600">
            {tr("ทีมที่ยังไม่จัดกลุ่ม")} <strong className="ml-2 text-[#061426]">{unassignedTeams.length}</strong>
          </div>
          <div className="mt-4 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {unassignedTeams.length ? (
              visibleUnassignedTeams.map((team) => <UnassignedTeamCard key={team.competition_team_id} team={team} />)
            ) : (
              <p className="rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-600 xl:col-span-4">
                {tr("ทุกทีมถูกจัดกลุ่มแล้ว")}
              </p>
            )}
          </div>
          {unassignedTeams.length > 16 ? (
            <button className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-md border border-slate-200 px-4 py-2 text-sm font-black text-[#061426] hover:border-[#d8ad45]" onClick={() => setShowAllUnassignedTeams((current) => !current)} type="button">
              <UsersRound aria-hidden="true" className="size-4 shrink-0" />
              {showAllUnassignedTeams ? tr("แสดงน้อยลง") : "แสดงทั้งหมด / Show all"}
            </button>
          ) : null}
        </section>
      </article>
    </section>
  );
}
