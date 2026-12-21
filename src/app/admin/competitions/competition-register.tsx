"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Eye,
  EyeOff,
  Filter,
  Pencil,
  Search,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { COMPETITION_TYPES, getCompetitionTypeLabel } from "@/lib/competition-format";
import { seasonStatusLabels } from "@/lib/admin-competition-labels";
import { classifyCompetition, readRegister } from "./register-actions";
import { dateRange, defaults, pageSize, type Competition, type Filters } from "./register-model";

type Props = {
  version: number;
  created: Pick<Competition, "id" | "name"> | null;
  dismiss: () => void;
  refresh: () => void;
  onEdit: (row: Competition) => void;
  onPublish: (row: Competition, published: boolean) => Promise<void>;
  onDelete: (row: Competition) => Promise<void>;
  deleting: string;
};
const returnKey = "ksw:competition-register";
const kinds = ["nonTest", "all", "real", "test", "unknown"];
const sortOrders = ["newest", "date", "name"];

function ClassificationForm({
  item,
  done,
}: {
  item: Pick<Competition, "id" | "name"> & Partial<Pick<Competition, "classification">>;
  done: () => void;
}) {
  const tr = useCopy();
  const [kind, setKind] = useState(item.classification ?? "unknown");
  const posting = useRef(false);
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const busy = state === "busy";
  async function save() {
    if (posting.current || kind === "unknown") return;
    posting.current = true;
    setState("busy");
    const ok = await classifyCompetition(item.id, kind).catch(() => false);
    posting.current = false;
    if (ok) done();
    else setState("error");
  }
  return (
    <div className="cc-classify">
      <label>
        {tr("cc.kind")}
        <select value={kind} disabled={busy} onChange={(e) => setKind(e.target.value as typeof kind)}>
          {kind === "unknown" && (
            <option value="unknown" disabled>
              {tr("cc.unknown")}
            </option>
          )}
          <option value="real">{tr("cc.real")}</option>
          <option value="test">{tr("cc.test")}</option>
        </select>
      </label>
      <button
        className="mc-primary"
        disabled={busy || kind === "unknown" || kind === item.classification}
        onClick={save}
      >
        <Check size={16} aria-hidden />
        {tr(busy ? "Saving..." : "cc.saveKind")}
      </button>
      {state === "error" && (
        <p className="cc-error" role="alert">
          {tr("cc.classError")}
        </p>
      )}
    </div>
  );
}

function CompetitionDetails({
  row,
  close,
  onEdit,
  onPublish,
  onDelete,
  refresh,
}: Props & { row: Competition; close: () => void }) {
  const tr = useCopy();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const details = [
    [tr("Season"), row.season],
    [tr("Slug"), row.slug],
    [tr("competition.dates"), dateRange(row.start_date, row.end_date, tr.locale)],
    [tr("Location"), row.location],
    [tr("Display Order"), row.display_order],
    [
      tr("Created At"),
      new Intl.DateTimeFormat(tr.locale, { dateStyle: "medium", timeZone: "Asia/Bangkok" }).format(
        new Date(row.created_at),
      ),
    ],
  ];
  return (
    <dialog
      className="cc-dialog"
      ref={ref}
      aria-labelledby="cc-name"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <h2 id="cc-name">{row.name}</h2>
        <button aria-label={tr("mc.close")} onClick={close}>
          <X size={19} />
        </button>
      </header>
      <dl>
        {details.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v ?? "—"}</dd>
          </div>
        ))}
      </dl>
      <ClassificationForm
        item={row}
        done={() => {
          close();
          refresh();
        }}
      />
      <div className="cc-actions">
        <button
          onClick={() => {
            close();
            onEdit(row);
          }}
        >
          <Pencil size={17} />
          {tr("Edit")}
        </button>
        <button
          onClick={() => {
            close();
            void onPublish(row, !row.is_published);
          }}
        >
          {row.is_published ? <EyeOff size={17} /> : <Eye size={17} />}
          {tr(row.is_published ? "ซ่อนจากเว็บไซต์" : "เผยแพร่สู่เว็บไซต์")}
        </button>
        <button
          className="text-red-800"
          onClick={() => {
            close();
            void onDelete(row);
          }}
        >
          <Trash2 size={17} />
          {tr("Delete")}
        </button>
      </div>
    </dialog>
  );
}

function formatLabel(c: Competition) {
  if (c.template_key === "ksw_standard") return "Standard Cup";
  if (c.template_key === "council_two_division") return "Council Cup";
  return getCompetitionTypeLabel(c.competition_type);
}

type Result = NonNullable<Awaited<ReturnType<typeof readRegister>>>;
export function CompetitionRegister(props: Props) {
  const tr = useCopy();
  const [filters, setFilters] = useState<Filters>(defaults);
  const [selection, setSelection] = useState<Competition | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState(false);
  const [ready, setReady] = useState(false);
  const restoreY = useRef<number | null>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(returnKey) ?? "null");
      sessionStorage.removeItem(returnKey);
    } catch {
      /* Browser storage is optional. */
    }
    if (saved && Date.now() - saved.at < 3600000) {
      setFilters(saved.filters);
      setExpanded(saved.expanded);
      restoreY.current = saved.y;
    }
    setReady(true);
  }, []);
  const { version } = props;
  useEffect(() => {
    if (!ready) return;
    let canceled = false;
    const timer = setTimeout(
      async () => {
        const data = await readRegister(filters).catch(() => null);
        if (canceled) return;
        if (data && filters.page > 1 && !data.rows.length) {
          setFilters((f) => ({ ...f, page: Math.max(1, Math.ceil(data.total / pageSize)) }));
          return;
        }
        setFailed(!data);
        setResult(data);
      },
      filters.search ? 220 : 0,
    );
    return () => {
      canceled = true;
      clearTimeout(timer);
    };
  }, [filters, version, ready]);
  useEffect(() => {
    if (!result || restoreY.current === null) return;
    const id = requestAnimationFrame(() => {
      window.scrollTo(0, restoreY.current!);
      restoreY.current = null;
    });
    return () => cancelAnimationFrame(id);
  }, [result]);
  function remember() {
    try {
      sessionStorage.setItem(returnKey, JSON.stringify({ filters, expanded, y: window.scrollY, at: Date.now() }));
    } catch {
      /* Private mode */
    }
  }
  function change(patch: Partial<Filters>) {
    setFilters((f) => ({ ...f, page: 1, ...patch }));
    setFailed(false);
    setResult(null);
    setNotice(false);
    if (patch.page) top.current?.scrollIntoView({ block: "start" });
  }
  function saved() {
    setNotice(true);
    props.dismiss();
    props.refresh();
  }
  const pages = Math.max(1, Math.ceil((result?.total ?? 0) / pageSize));
  const count = (["format", "season", "visibility", "kind", "sort"] as const).filter(
    (k) => filters[k] !== defaults[k],
  ).length;
  const select = (key: keyof Omit<Filters, "page" | "search">, label: string, options: string[][]) => (
    <label>
      {tr(label)}
      <select value={filters[key]} onChange={(e) => change({ [key]: e.target.value })}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {tr(text)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      {props.created && (
        <aside className="cc-created" key={props.created.id}>
          <div className="flex items-center justify-between gap-2">
            <strong>{props.created.name}</strong>
            <button aria-label={tr("mc.close")} onClick={props.dismiss}>
              <X size={18} />
            </button>
          </div>
          <ClassificationForm item={props.created} done={saved} />
        </aside>
      )}
      {notice && (
        <p className="p-2 text-emerald-800" role="status">
          {tr("cc.classSaved")}
        </p>
      )}
      <div ref={top} className="cc-list">
        <div className="cc-toolbar">
          <label className="cc-search">
            <Search aria-hidden size={18} />
            <input
              type="search"
              maxLength={160}
              value={filters.search}
              aria-label={tr("mc.search")}
              placeholder={tr("mc.search")}
              onChange={(e) => change({ search: e.target.value })}
            />
          </label>
          <button
            className="cc-filter-btn"
            aria-expanded={expanded}
            aria-controls="cc-filters"
            onClick={() => setExpanded((v) => !v)}
          >
            <Filter size={16} />
            {tr("tc.filters")}
            {count ? " · " + count : ""}
          </button>
          <div className="cc-filters" id="cc-filters" data-open={expanded}>
            {select("format", "Type", [
              ["", "mc.allTypes"],
              ...COMPETITION_TYPES.map((t) => [t, getCompetitionTypeLabel(t)]),
            ])}
            {select("season", "Season Status", [["", "mc.allStatuses"], ...Object.entries(seasonStatusLabels)])}
            {select("visibility", "Public", [
              ["all", "mc.allPublication"],
              ["published", "Published"],
              ["hidden", "Hidden"],
            ])}
            {select(
              "kind",
              "cc.kind",
              kinds.map((k) => [k, "cc." + k]),
            )}
            {select(
              "sort",
              "cc.sort",
              sortOrders.map((k) => [k, "cc." + k]),
            )}
          </div>
        </div>
        <div className="cc-total">
          <span role="status">
            {failed
              ? tr("cc.readError")
              : !result
                ? tr("Loading competitions...")
                : tr("cc.total", { n: result.total })}
          </span>
          {failed && <button onClick={props.refresh}>{tr("cc.retry")}</button>}
          <button onClick={() => change(defaults)}>{tr("tc.reset")}</button>
        </div>
        {result?.rows.map((c) => (
          <article key={c.id} className="cc-row">
            <div className="cc-id">
              <div className="cc-kicker">
                {tr(formatLabel(c))} {c.season && <span>· {c.season}</span>}{" "}
                <small data-kind={c.classification}>{tr("cc." + c.classification)}</small>
              </div>
              <h2>
                <button disabled={!!props.deleting} aria-haspopup="dialog" onClick={() => setSelection(c)}>
                  {c.name}
                </button>
              </h2>
              <div className="cc-dates">
                <CalendarDays size={14} aria-hidden />
                {dateRange(c.start_date, c.end_date, tr.locale) || tr("cc.noDate")}
              </div>
            </div>
            <div className="mc-state">
              <span data-season={c.season_status}>{tr(seasonStatusLabels[c.season_status])}</span>
              <span data-published={!!c.is_published}>{tr(c.is_published ? "Published" : "Hidden")}</span>
            </div>
            <div className="cc-numbers">
              <span>
                <Users size={15} aria-hidden />
                {tr("cc.teams", { n: c.team_count })}
                {c.group_count != null && c.group_count > 0 && " · " + tr("cc.groups", { n: c.group_count })}
              </span>
              <span>
                <Trophy size={15} aria-hidden />
                {c.progress?.total
                  ? tr("cc.score", { n: c.progress.finished, total: c.progress.total })
                  : tr("cc.notSet")}
              </span>
            </div>
            <div className="cc-go">
              <Link className="mc-primary" href={"/admin/competitions/" + c.id} prefetch={false} onClick={remember}>
                {tr("Open Workspace")}
                <ArrowRight size={16} />
              </Link>
              <button
                aria-label={tr("tc.more") + " · " + c.name}
                aria-haspopup="dialog"
                disabled={!!props.deleting}
                onClick={() => setSelection(c)}
              >
                <Ellipsis size={20} />
              </button>
            </div>
          </article>
        ))}
        {result?.total === 0 && <p className="p-5 text-center">{tr("No competitions found.")}</p>}
        {result && pages > 1 && (
          <nav className="cc-pager" aria-label={tr("cc.pages")}>
            <button
              aria-label={tr("tc.prior")}
              disabled={filters.page === 1}
              onClick={() => change({ page: filters.page - 1 })}
            >
              <ChevronLeft />
            </button>
            {tr("tc.page", { page: filters.page, pages })}
            <button
              aria-label={tr("tc.next")}
              disabled={filters.page === pages}
              onClick={() => change({ page: filters.page + 1 })}
            >
              <ChevronRight />
            </button>
          </nav>
        )}
      </div>
      {selection && (
        <CompetitionDetails {...props} row={selection} close={() => setSelection(null)} refresh={saved} />
      )}
    </>
  );
}
