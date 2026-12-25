import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { Handshake, LoaderCircle, Save, Trash2, X } from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { createSponsor, deleteSponsorById, updateSponsor, uploadSponsorLogo } from "./actions";
import { tierOf, tiers, type Sponsor } from "./sponsor-model";

const mimeTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/svg+xml"];

export function SponsorEditor({ row, onClose }: {row: Sponsor | null; onClose: (message?: string)=>void}) {
  const tr = useCopy();
  const initial = {name:row?.name ?? "",tier:tierOf(row?.tier ?? ""),website:row?.website_url ?? "",
    logo:row?.logo_url ?? "",order:row?.sort_order?.toString() ?? "",active:row?.is_active ?? true};
  const [form,setForm] = useState(initial);
  const [file,setFile] = useState<File | null>(null);
  const [preview,setPreview] = useState("");
  const objectUrl = useRef("");
  const [error,setError] = useState("");
  const [pending,setPending] = useState(false);
  const lock=useRef(false), dialog=useRef<HTMLDialogElement>(null), picker=useRef<HTMLInputElement>(null);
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
      node.close();
      if(objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    };
  },[]);
  function select(file: File | null) {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = file ? URL.createObjectURL(file) : "";
    setFile(file); setPreview(objectUrl.current);
    if (!file && picker.current) picker.current.value="";
  }
  function cancel() {
    if (lock.current) return;
    if ((file || JSON.stringify(form)!==JSON.stringify(initial)) && !window.confirm(tr("mc.discard"))) return;
    onClose();
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if(lock.current) return;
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
  const logo=preview || form.logo.trim();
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
            <div><label className="sp-file">{tr("Upload Logo")}<input type="file" ref={picker} accept={mimeTypes.join(",")} onChange={e=>{
              const next=e.target.files?.[0];
              if(!next) return;
              const invalid=!mimeTypes.includes(next.type)?"Logo must be a png, jpg, jpeg, webp, or svg image.":
                next.size>2*1024*1024?"Logo file must be 2MB or smaller.":"";
              setError(invalid);select(invalid?null:next);
            }}/></label><small>{file?.name || "PNG, JPG, WebP, SVG · 2 MB"}</small></div>
          </div>
          <label>{tr("Logo URL")}<input inputMode="url" placeholder="https://…" value={form.logo} onChange={e=>setForm({...form,logo:e.target.value})}/></label>
          <small>{tr("Manual URL is used unless a new logo file is selected.")}</small>
          {logo && <button type="button" className="sp-text-action" onClick={()=>{setForm({...form,logo:""});select(null);setError("");}}>{tr("Remove current logo")}</button>}
        </fieldset>
        <div className="sp-settings"><label>{tr("Display Order")}<input type="number" value={form.order} onChange={e=>setForm({...form,order:e.target.value})}/></label>
          <label className="sp-checkbox"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/>{tr("Active")}</label></div>
      </fieldset></div>
      <footer>{error && <p className="sp-error" role="alert">{tr(error)}</p>}
        <div>{row && <button className="sp-remove" type="button" onClick={()=>void remove()} disabled={pending} title={tr("Delete")} aria-label={tr("Delete")}><Trash2 size={18}/></button>}
          <button type="button" className="sp-edit" onClick={cancel} disabled={pending}>{tr("Cancel")}</button>
          <button className="mc-primary" type="submit" disabled={pending}>{pending?<LoaderCircle className="animate-spin" size={16}/>:<Save size={16}/>}
            {tr(pending?"Saving...":row?"Save changes":"Add Sponsor")}</button></div>
      </footer>
    </form>
  </dialog>;
}
