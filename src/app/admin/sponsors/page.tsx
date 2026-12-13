"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Check, ExternalLink, Handshake, Pencil, Plus } from "lucide-react";
import { AdminPageHeading } from "@/components/admin-page-heading";
import { useCopy } from "@/i18n/admin-client";
import { getSupabase } from "@/lib/supabase";
import { updateSponsor } from "./actions";
import { SponsorEditor } from "./sponsor-editor";
import { sortSponsors, tierOf, tiers, togglePayload, websiteHref, type Sponsor } from "./sponsor-model";
import "./sponsors.css";

async function fetchSponsors() {
  const db = getSupabase();
  if (!db) throw new Error("Supabase unavailable");
  const result = await db.from("sponsors")
    .select("id, name, logo_url, website_url, tier, sort_order, is_active, created_at")
    .order("sort_order", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (result.error) throw result.error;
  return sortSponsors((result.data ?? []) as Sponsor[]);
}

export default function AdminSponsorsPage() {
  const tr = useCopy();
  const [rows, setRows] = useState<Sponsor[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [editor, setEditor] = useState<Sponsor | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const readId = useRef(0);
  const read = useCallback((signal?: AbortSignal) => {
    const id = ++readId.current;
    const current = () => !signal?.aborted && id === readId.current;
    return fetchSponsors().then(data => {
      if (current()) {
        setRows(data);
        setLoadError(false);
      }
    }, () => { if (current()) setLoadError(true); })
      .finally(() => { if (current()) setLoading(false); });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void read(controller.signal);
    return () => controller.abort();
  }, [read]);

  function open(row: Sponsor | "new", trigger: HTMLElement) {
    opener.current = trigger;
    setError(""); setNotice(""); setEditor(row);
  }
  function close(message?: string) {
    setEditor(null);
    const trigger = opener.current;
    const restoreFocus = () => requestAnimationFrame(() =>
      (trigger?.isConnected ? trigger : addButton.current)?.focus());
    if (!message) { restoreFocus(); return; }
    setNotice(message);
    lock.current = true; setBusy(true);
    void read().finally(() => {
      lock.current = false; setBusy(false); restoreFocus();
    });
  }
  async function toggle(row: Sponsor) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const result = await updateSponsor(row.id, togglePayload(row));
      if (!result.ok) throw new Error();
      setNotice("Sponsor updated.");
      await read();
    } catch { setError("Could not save sponsor."); }
    finally { lock.current = false; setBusy(false); }
  }

  return <main className="mc-page sp-page">
    <AdminPageHeading title={tr("mc.sponsors")}>
      <button ref={addButton} className="mc-primary" onClick={e => open("new", e.currentTarget)} disabled={busy}><Plus size={18}/>{tr("Add Sponsor")}</button>
    </AdminPageHeading>
    {notice && <p className="sp-feedback" role="status"><Check size={16}/>{tr(notice)}</p>}
    {error && <p className="sp-error" role="alert">{tr(error)}</p>}
    {loadError ? <div className="sp-empty" role="alert">{tr("Could not load sponsors.")} <button onClick={() => { setLoading(true); setLoadError(false); void read(); }}>{tr("Retry")}</button></div>
    : loading ? <p className="sp-empty" role="status">{tr("Loading sponsors...")}</p>
    : <section aria-labelledby="sp-list-title">
      <header className="sp-register-head"><h2 id="sp-list-title">{tr("Sponsor List")}</h2><span>{rows.length}</span></header>
      {!rows.length ? <p className="sp-empty">{tr("No sponsors found.")}</p> : <>
        <div className="sp-columns" aria-hidden="true">{["Name","Tier","Display Order","sp.status","Actions"].map(k=><span key={k}>{tr(k)}</span>)}</div>
        <ul className="sp-list">{rows.map(row => {
          const tier = tierOf(row.tier), site = row.website_url && websiteHref(row.website_url);
          return <li className="sp-row" key={row.id}>
            <div className="sp-brand"><span className="sp-logo">{row.logo_url
              ? <Image unoptimized src={row.logo_url} alt="" width={52} height={44}/>
              : <Handshake size={23} aria-label={tr("NO LOGO")}/>}</span>
              <div><h3>{row.name}</h3>{site
                ? <a className="sp-site" href={site} target="_blank" rel="noopener noreferrer" title={row.website_url!}><span>{row.website_url!.replace(/^https?:\/\//i,"")}</span><ExternalLink size={12}/></a>
                : row.website_url && <small>{row.website_url}</small>}</div>
            </div>
            <span className="sp-tier" data-tier={tier}>{tiers[tier]}</span>
            <span className="sp-order"><span>{tr("Display Order")} </span>{row.sort_order ?? "–"}</span>
            <button type="button" role="switch" aria-checked={row.is_active} aria-label={tr("sp.activeFor",{name:row.name})}
              className="sp-switch" onClick={()=>void toggle(row)} disabled={busy}>
              <i aria-hidden="true"/>{tr(row.is_active ? "Active" : "Inactive")}
            </button>
            <button className="sp-edit" type="button" onClick={e=>open(row,e.currentTarget)} disabled={busy}>
              <Pencil size={15}/>{tr("Edit")}<span className="sr-only"> {row.name}</span>
            </button>
          </li>;
        })}</ul>
      </>}
    </section>}
    {editor && <SponsorEditor row={editor==="new"?null:editor} onClose={close}/>}
  </main>;
}
