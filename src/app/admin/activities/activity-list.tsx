import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Search, X } from "lucide-react";
import { ActivityCardContent, activityCard } from "@/components/activity-card";
import type { Activity } from "@/lib/activities";
import { activityIndex, categories, matchingTitles, type Category } from "@/lib/activity-index";

const CardContent = memo(ActivityCardContent);

type Filters = { category: Category; query: string };
const defaults: Filters = { category: "upcoming", query: "" };

// Only the selected ID belongs in the URL. Leave search text and the return
// position on the list's own history entry, never in the request or a link.
export function rememberList(focus: string) {
  history.replaceState({activityList: {
    ...history.state?.activityList, focus, scroll: window.scrollY,
  }}, "");
}

export function ActivityList({events, en, open}: {
  events: Activity[]; en: boolean; open: (id: string) => void;
}) {
  const [filters, setFilters] = useState(defaults);
  const search = useRef<HTMLInputElement>(null);
  const lists = useMemo(() => activityIndex(events), [events]);
  const {category, query} = filters;
  const results = matchingTitles(lists[category], query);
  const labels = en ? ["Upcoming", "Drafts", "History"] : ["เร็ว ๆ นี้", "ฉบับร่าง", "ย้อนหลัง"];
  const placeholder = en ? "Search by title" : "ค้นหาชื่อกิจกรรม";

  useLayoutEffect(() => {
    const saved = history.state?.activityList;
    if (!saved) return;
    let frame = requestAnimationFrame(() => {
      if (categories.includes(saved.category) && typeof saved.query === "string") {
        setFilters({category: saved.category, query: saved.query});
      }
      frame = requestAnimationFrame(() => {
        const target = document.getElementById("activity-" + saved.focus);
        if (saved.focus) (target ?? search.current)?.focus({preventScroll: true});
        if (saved.focus) window.scrollTo({top: target ? saved.scroll : 0, behavior: "instant"});
      });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function filter(next: Filters) {
    setFilters(next);
    history.replaceState({activityList: next}, "");
  }

  return <>
    <div role="group" aria-label={en ? "Activity category" : "หมวดกิจกรรม"}
      className="grid grid-cols-3 gap-1 rounded-lg bg-slate-200/75 p-1">
      {categories.map((key, i) => <button key={key} type="button" aria-pressed={category === key}
        onClick={() => filter({category: key, query})}
        className={"flex min-h-11 flex-wrap items-center justify-center gap-x-1 rounded-md px-1 py-1 text-xs font-semibold sm:gap-x-2 sm:text-sm " +
          (category === key ? "bg-[#102c46] text-white shadow-sm" : "text-slate-700 hover:bg-white")}>
        {labels[i]} <span className={"tabular-nums " + (category === key ? "text-[#f6d58d]" : "text-slate-600")}>{lists[key].length}</span>
      </button>)}
    </div>
    <div className="my-3 flex items-center rounded-md border border-slate-300 bg-white pl-3 focus-within:border-[#926a21]">
      <Search className="shrink-0 text-slate-500" size={17} aria-hidden/>
      <input ref={search} value={query} onChange={e => filter({category, query: e.target.value})}
        placeholder={placeholder} aria-label={placeholder} className="min-h-11 min-w-0 flex-1 px-2 text-base outline-none"/>
      {query && <button type="button" className="grid size-11 place-items-center"
        aria-label={en ? "Clear search" : "ล้างคำค้นหา"} onClick={() => {filter({category, query: ""}); search.current?.focus();}}>
        <X size={17}/>
      </button>}
    </div>
    {!results.length ? <p role="status" className="grid justify-items-center gap-3 py-12 text-sm text-slate-600">
      <CalendarDays size={28} aria-hidden/>
      {query.trim() ? (en ? "No matching titles in this category" : "ไม่พบชื่อกิจกรรมที่ค้นหาในหมวดนี้") :
        !events.length ? (en ? "No activities yet" : "ยังไม่มีกิจกรรม") :
          (en ? "No activities in this category" : "ยังไม่มีกิจกรรมในหมวดนี้")}
    </p> : <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {results.map(event => <button type="button" key={event.id} id={"activity-" + event.id}
        className={activityCard + " scroll-mt-24"} onClick={() => open(event.id)}>
        <CardContent event={event} admin en={en}/>
      </button>)}
    </div>}
  </>;
}
