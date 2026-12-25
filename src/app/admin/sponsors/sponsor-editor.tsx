import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { Handshake, LoaderCircle, Save, Trash2, X } from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { createSponsor, deleteSponsorById, updateSponsor, uploadSponsorLogo } from "./actions";
import { tierOf, tiers, type Sponsor } from "./sponsor-model";
import { fileLabel, LogoError, logoTypes, prepareSponsorLogo } from "./sponsor-logo";

export function SponsorEditor({ row, onClose }: {row: Sponsor | null; onClose: (message?: string)=>void}) {
  const tr = useCopy();
  const initial = {name:row?.name ?? "",tier:tierOf(row?.tier ?? ""),website:row?.website_url ?? "",
    logo:row?.logo_url ?? "",order:row?.sort_order?.toString() ?? "",active:row?.is_active ?? true};
  const [form,setForm] = useState(initial);
  const [choice,setChoice] = useState<{ file: File; source: string | null; preview: string } | null>(null);
  const [selection,setSelection] = useState<"idle" | "processing" | "invalid">("idle");
  const attempt = useRef<AbortController | null>(null);
  const file = choice?.file;
  const objectUrl = useRef("");
  const [error,setError] = useState("");
  const [pending,setPending] = useState(false);
  const lock=useRef(false), dialog=useRef<HTMLDialogElement>(null);
  const nameInput=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    const node=dialog.current!;
    const viewport=window.visualViewport;
    const resize=()=>{
      if(!viewport) return;
      node.style.setProperty("--sp-height",viewport.height+"px");
      node.style.setProperty("--sp-top",viewport.offsetTop+"px");
    };
    resize();
    viewport?.addEventListener("resize",resize);
    viewport?.addEventListener("scroll",resize);
    node.showModal(); nameInput.current?.focus({preventScroll:true});
    return ()=>{
      viewport?.removeEventListener("resize",resize);
      viewport?.removeEventListener("scroll",resize);
      attempt.current?.abort();
      node.close();
      if(objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    };
  },[]);
  function discardSelection() {
    attempt.current?.abort();
    attempt.current = null;
    setSelection("idle");
    setError("");
  }
  async function select(input: File) {
    if (lock.current) return;
    attempt.current?.abort();
    const job = new AbortController();
    attempt.current = job;
    setSelection("processing");
    setError("");
    try {
      const prepared = await prepareSponsorLogo(input, job.signal);
      if (job.signal.aborted) return;
      const preview = URL.createObjectURL(prepared);
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = preview;
      setChoice({file: prepared, source: input === prepared ? null : fileLabel(input), preview});
      attempt.current = null;
      setSelection("idle");
    } catch (failure) {
      if (job.signal.aborted) return;
      // Keep the last good draft, but require an explicit choice before it can be saved.
      setSelection("invalid");
      setError(failure instanceof LogoError ? failure.message : "Logo image could not be processed.");
    }
  }
  function clearFile() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = "";
    setChoice(null);
    setError("");
  }
  function cancel() {
    if (lock.current) return;
    if ((file || selection !== "idle" || JSON.stringify(form)!==JSON.stringify(initial)) && !window.confirm(tr("mc.discard"))) return;
    onClose();
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if(lock.current || attempt.current || selection !== "idle") return;
    lock.current=true; setPending(true); setError("");
    let failure = "Could not save sponsor.";
    try {
      let logo=form.logo.trim();
      if(file) {
        failure="Logo upload failed. You can still use the manual Logo URL field.";
        const data=new FormData(); data.append("file",file); data.append("sponsorName",form.name || "sponsor");
        const uploaded=await uploadSponsorLogo(data);
        if(!uploaded.ok || !uploaded.publicUrl) { setError(failure); return; }
        logo=uploaded.publicUrl;
      }
      failure="Could not save sponsor.";
      const payload={name:form.name.trim(),tier:form.tier,website_url:form.website.trim() || null,
        logo_url:logo || null,sort_order:form.order.trim()==="" ? null : Number(form.order),is_active:form.active};
      const result=row ? await updateSponsor(row.id,payload) : await createSponsor(payload);
      if(!result.ok) { setError(failure); return; }
      onClose(row?"Sponsor updated.":"Sponsor added.");
    } catch { setError(failure); }
    finally { lock.current=false;setPending(false); }
  }
  async function remove() {
    if (!row || lock.current || !window.confirm(tr("ลบ {name} หรือไม่?",{name:row.name}))) return;
    lock.current=true;setPending(true);setError("");
    try {
      if (!(await deleteSponsorById(row.id)).ok) throw new Error();
      onClose("Sponsor deleted.");
    } catch { setError("Could not delete sponsor."); }
    finally { lock.current=false;setPending(false); }
  }
  const logo=choice?.preview || form.logo.trim();
  return <dialog className="sp-dialog" ref={dialog} aria-labelledby="sp-editor-title" onCancel={e=>{e.preventDefault();cancel();}}>
    <form onSubmit={submit}>
      <header><h2 id="sp-editor-title">{tr(row?"Edit Sponsor":"Add Sponsor")}</h2>
        <button type="button" aria-label={tr("Close")} title={tr("Close")} onClick={cancel} disabled={pending}><X size={20}/></button>
      </header>
      <div className="sp-body"><fieldset disabled={pending} className="sp-fields">
        <label>{tr("Name")}<input required ref={nameInput} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
        <label>{tr("Tier")}<select value={form.tier} onChange={e=>setForm({...form,tier:tierOf(e.target.value)})}>
          {Object.entries(tiers).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
        <label>{tr("Website URL")}<input inputMode="url" placeholder="https://…" value={form.website} onChange={e=>setForm({...form,website:e.target.value})}/></label>
        <fieldset className="sp-media"><legend>{tr("Logo")}</legend>
          <div className="sp-upload"><div className="sp-preview" aria-label={tr("Sponsor logo preview")}>{logo
            ? <Image unoptimized alt={tr("Sponsor logo preview")} src={logo} width={80} height={60}/>
            : <><Handshake size={23}/><small>{tr("NO LOGO")}</small></>}</div>
            <div><label className="sp-file">{tr("Upload Logo")}<input type="file" accept={logoTypes.join(",")} onChange={e=>{
              const next=e.target.files?.[0];
              e.target.value="";
              if(next) void select(next);
            }}/></label>
              <small role="status">{selection === "processing"
                ? <span className="sp-processing"><LoaderCircle aria-hidden="true" size={14} className="motion-safe:animate-spin"/>{tr("Preparing logo...")}</span>
                : choice ? <>
                  {choice.file.name}
                  <strong>{choice.source ? tr("Optimized: {before} → {after}", {before:choice.source,after:fileLabel(choice.file)}) : fileLabel(choice.file)}</strong>
                </> : tr("PNG, JPG, WebP up to 16 MiB · SVG up to 2 MiB")}
              </small>
            </div>
          </div>
          {selection !== "idle"
            ? <button type="button" className="sp-text-action" onClick={discardSelection}>{tr("Cancel file selection")}</button>
            : choice && <button type="button" className="sp-text-action" onClick={clearFile}>{tr(form.logo.trim() ? "Use Logo URL instead" : "Discard selected file")}</button>}
          <label>{tr("Logo URL")}<input inputMode="url" placeholder="https://…" value={form.logo} onChange={e=>setForm({...form,logo:e.target.value})}/></label>
          <small>{tr("Manual URL is used unless a new logo file is selected.")}</small>
          {logo && !choice && selection === "idle" && <button type="button" className="sp-text-action" onClick={()=>{setForm({...form,logo:""});setError("");}}>{tr("Remove current logo")}</button>}
        </fieldset>
        <div className="sp-settings"><label>{tr("Display Order")}<input type="number" value={form.order} onChange={e=>setForm({...form,order:e.target.value})}/></label>
          <label className="sp-checkbox"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/>{tr("Active")}</label></div>
      </fieldset></div>
      <footer>{error && <p className="sp-error" role="alert">{tr(error)}</p>}
        <div>{row && <button className="sp-remove" type="button" onClick={()=>void remove()} disabled={pending} title={tr("Delete")} aria-label={tr("Delete")}><Trash2 size={18}/></button>}
          <button type="button" className="sp-edit" onClick={cancel} disabled={pending}>{tr("Cancel")}</button>
          <button className="mc-primary" type="submit" disabled={pending || selection !== "idle"}>{pending?<LoaderCircle className="animate-spin" size={16}/>:<Save size={16}/>}
            {tr(pending?"Saving...":row?"Save changes":"Add Sponsor")}</button></div>
      </footer>
    </form>
  </dialog>;
}
