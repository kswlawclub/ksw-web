import { Check, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useCopy } from "@/i18n/public-client";
import type { OpponentTeam } from "./lineup-builder-client";
import studio from "./studio.module.css";

export function OpponentPicker({ teams, selectedId, onSelect, onClose }: {
  teams: OpponentTeam[];
  selectedId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const tr = useCopy();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const highlighted = useRef<HTMLLIElement>(null);
  const [search, setSearch] = useState("");
  const [index, setIndex] = useState(() => teams.findIndex(team => team.id === selectedId) + 1);
  const query = search.trim().toLowerCase();
  const options = query
    ? teams.filter(team => team.name.toLowerCase().includes(query) || team.short_name?.toLowerCase().includes(query))
    : [{ id: "", name: tr("No Opponent"), short_name: null }, ...teams];

  // On phones the keyboard can cover the layout viewport without changing dvh.
  useEffect(() => {
    const dialog = input.current?.closest("dialog");
    const viewport = window.visualViewport;
    if (!dialog || !viewport) return;
    const fit = () => {
      dialog.style.setProperty("--picker-top", `${viewport.offsetTop}px`);
      dialog.style.setProperty("--picker-height", `${viewport.height}px`);
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, []);

  useEffect(() => {
    // StudioSheet calls showModal after its children mount.
    const frame = requestAnimationFrame(() => highlighted.current?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [index, search]);

  function updateSearch(value: string) {
    setSearch(value);
    setIndex(0);
  }

  return (
    <>
      <div className={studio.sheetHeading}>
        <h2>{tr("Opponent")}</h2>
        <button type="button" className={studio.close} aria-label={tr("Close panel")} onClick={onClose}><X size={18} /></button>
      </div>
      <div className={studio.search}>
        <Search size={18} aria-hidden="true" />
        <input ref={input} role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded="true"
          aria-label={tr("ค้นหาชื่อทีมหรือชื่อย่อ")} placeholder={tr("ค้นหาชื่อทีมหรือชื่อย่อ")}
          aria-controls={listId} aria-activedescendant={options[index] ? `${listId}-${index}` : undefined}
          value={search} onChange={event => updateSearch(event.target.value)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || !options.length) return;
            if (event.key === "Enter") {
              event.preventDefault();
              onSelect(options[index].id);
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              setIndex((index + step + options.length) % options.length);
            }
          }} />
        {search && <button type="button" aria-label={tr("ล้างคำค้นทีม")} onClick={() => {
          updateSearch("");
          input.current?.focus();
        }}><X size={18} /></button>}
      </div>
      <ul className={studio.opponentList} id={listId} role="listbox" aria-label={tr("Opponent")}>
        {options.map((team, i) => (
          <li id={`${listId}-${i}`} key={team.id} role="option" aria-selected={team.id === selectedId}
            ref={i === index ? highlighted : null} data-highlight={i === index || undefined}
            onMouseDown={event => event.preventDefault()} onClick={() => onSelect(team.id)}>
            <span>{team.name}</span>
            {team.short_name && <small>{team.short_name}</small>}
            {team.id === selectedId && <Check size={18} aria-hidden="true" />}
          </li>
        ))}
      </ul>
      {!options.length && <p role="status">{tr("ไม่พบทีมที่ตรงกับคำค้น")}</p>}
    </>
  );
}
