"use client";

import { useCopy } from "@/i18n/admin-client";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ImagePlus, Pencil, RotateCcw, Search, Star, Trash2 } from "lucide-react";
import signature from "@/components/public-signature.module.css";
import css from "./gallery.module.css";
import { allFilters, categories, categoryNames, matchesGalleryFilters, type GalleryCategory } from "./gallery-filters";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  createGalleryItem,
  deleteGalleryItemById,
  listGalleryItems,
  updateGalleryItem,
  uploadGalleryImage,
} from "./actions";

type GalleryItem = {
  id: string;
  title: string;
  category: GalleryCategory;
  image_url: string;
  thumbnail_url: string | null;
  sort_order: number | null;
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
};

type GalleryForm = {
  id: string;
  title: string;
  category: GalleryCategory;
  imageUrl: string;
  thumbnailUrl: string;
  sortOrder: string;
  isFeatured: boolean;
  isActive: boolean;
};

const emptyForm: GalleryForm = {
  id: "",
  title: "",
  category: "matchday",
  imageUrl: "",
  thumbnailUrl: "",
  sortOrder: "",
  isFeatured: false,
  isActive: true,
};

const maxImageSize = 5 * 1024 * 1024;
const allowedImageTypes = ["image/png", "image/jpeg", "image/webp"];

function formatDate(value: string, locale: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function isGalleryCategory(value: string): value is GalleryCategory {
  return categories.includes(value as GalleryCategory);
}

function toGalleryCategory(value: string): GalleryCategory {
  return isGalleryCategory(value) ? value : "other";
}

function sortOrderValue(value: string) {
  return value.trim() === "" ? null : Number(value);
}

export default function AdminGalleryPage() {
  const tr = useCopy();
  const [loading, setLoading] = useState(true);
  const [listVersion, setListVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [form, setForm] = useState<GalleryForm>(emptyForm);
  const [upload, setUpload] = useState<{ file: File; preview: string } | null>(null);
  const imageFile = upload?.file;
  const [filters, setFilters] = useState(allFilters);
  const [listError, setListError] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const visible = items.filter(item => matchesGalleryFilters(item, filters));
  const filtered = Object.values(filters).some(Boolean);
  const [message, setMessage] = useState("");
  const [savedImage, setSavedImage] = useState<Pick<GalleryItem, "title" | "category" | "is_active" | "is_featured"> | null>(null);
  const [error, setError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => { if (upload) URL.revokeObjectURL(upload.preview); };
  }, [upload]);

  useEffect(() => {
    let current = true;
    listGalleryItems().then(result => {
      if (!current) return;
      if (result.ok) setItems((result.items ?? []).map(item => ({ ...item, category: toGalleryCategory(item.category) })));
      setListError(!result.ok);
    }).catch(() => {
      if (current) setListError(true);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [listVersion]);

  function reloadList() {
    setLoading(true);
    setListVersion(version => version + 1);
  }

  function resetForm() {
    setSavedImage(null);
    setForm(emptyForm);
    setEditorOpen(false);
    if (fileRef.current) fileRef.current.value = "";
    setUpload(null);
    setMessage("");
    setError("");
  }

  function scrollToEditForm() {
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      firstFieldRef.current?.focus({ preventScroll: true });
    }, 50);
  }

  function editItem(item: GalleryItem) {
    setEditorOpen(true);
    if (fileRef.current) fileRef.current.value = "";
    setForm({
      id: item.id,
      title: item.title,
      category: item.category,
      imageUrl: item.image_url,
      thumbnailUrl: item.thumbnail_url ?? item.image_url,
      sortOrder: item.sort_order === null ? "" : String(item.sort_order),
      isFeatured: item.is_featured,
      isActive: item.is_active,
    });
    setUpload(null);
    setMessage("");
    setError("");
    scrollToEditForm();
  }

  function selectImage(file: File | null) {
    if (!file) {
      setUpload(null);
      return;
    }

    if (!allowedImageTypes.includes(file.type)) {
      setError("Image must be a png, jpg, jpeg, or webp file.");
      setUpload(null);
      return;
    }

    if (file.size > maxImageSize) {
      setError("Image file must be 5MB or smaller.");
      setUpload(null);
      return;
    }

    setError("");
    setUpload({ file, preview: URL.createObjectURL(file) });
  }

  async function saveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let imageUrl = form.imageUrl;
    let thumbnailUrl = form.thumbnailUrl || form.imageUrl;

    setSaving(true);
    setMessage("");
    setError("");

    if (!form.id && !imageFile) {
      setSaving(false);
      setError("Image is required when creating a gallery item.");
      return;
    }

    if (imageFile) {
      const uploadData = new FormData();
      uploadData.append("file", imageFile);
      uploadData.append("category", form.category);

      const uploadResult = await uploadGalleryImage(uploadData);

      if (!uploadResult.ok || !uploadResult.publicUrl || !uploadResult.thumbnailUrl) {
        setSaving(false);
        setError(uploadResult.error ?? "Image upload failed.");
        return;
      }

      imageUrl = uploadResult.publicUrl;
      thumbnailUrl = uploadResult.thumbnailUrl;
    }

    const payload = {
      title: form.title.trim(),
      category: form.category,
      image_url: imageUrl,
      thumbnail_url: thumbnailUrl,
      sort_order: sortOrderValue(form.sortOrder),
      is_featured: form.isFeatured,
      is_active: form.isActive,
    };

    const result = form.id
      ? await updateGalleryItem(form.id, payload)
      : await createGalleryItem(payload);

    setSaving(false);

    if (!result.ok) {
      setError(result.error ?? "Could not save gallery item.");
      return;
    }

    resetForm();
    setSavedImage(payload);
    setMessage(form.id ? "บันทึกการแก้ไขแล้ว" : "เพิ่มภาพแล้ว");
    reloadList();
  }

  async function deleteItem(item: GalleryItem) {
    const confirmed = window.confirm(tr("ยืนยันการลบภาพ “{name}” หรือไม่?", {name: item.title}));

    if (!confirmed) {
      return;
    }

    setDeleteError("");
    setSavedImage(null);
    setMessage("");
    const result = await deleteGalleryItemById(item.id, item.image_url, item.thumbnail_url);

    if (!result.ok) {
      setDeleteError(result.error ?? "ลบภาพไม่สำเร็จ");
      return;
    }

    if (form.id === item.id) resetForm();
    setMessage("ลบภาพแล้ว");
    reloadList();
  }

  return (
    <main className={`${signature.surface} ${css.page}`}>
      <header className={css.header}><div>
        <Link href="/admin"><ArrowLeft size={15} /> {tr("กลับหน้า Admin")}</Link>
        <h1>{tr("จัดการแกลเลอรี")}</h1>
      </div></header>
      <div className={css.workspace}>
        <form id="gallery-editor" className={css.editor} data-open={editorOpen} onSubmit={saveItem} ref={formRef}>
          <div className={css.heading}>
            <h2>{form.id ? tr("แก้ไขภาพ") : tr("เพิ่มภาพ")}</h2>
            {(form.id || editorOpen) && <button type="button" onClick={resetForm}>{tr("ยกเลิก")}</button>}
          </div>
          <label>{tr("ชื่อภาพ")}<input ref={firstFieldRef} required value={form.title}
            onChange={e => setForm({ ...form, title: e.target.value })} /></label>
          <label>{tr("หมวดหมู่")}<select value={form.category} onChange={e => setForm({ ...form, category: toGalleryCategory(e.target.value) })}>
            {categories.map(c => <option key={c} value={c}>{tr(categoryNames[c])}</option>)}
          </select></label>
          <label>{tr("ลำดับ (Sort Order)")}<input type="number" value={form.sortOrder} aria-describedby="sort-help"
            onChange={e => setForm({ ...form, sortOrder: e.target.value })} /></label>
          <p id="sort-help" className={css.hint}>{tr("เลขน้อยมีลำดับก่อน ไม่ใช่ช่องแสดงภาพตายตัวบนหน้า Home")}</p>
          <label>{tr("ไฟล์ภาพ")}<input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" required={!form.id}
            onChange={e => selectImage(e.target.files?.[0] ?? null)} /></label>
          {(upload || form.imageUrl) && <Image alt={tr("ตัวอย่างภาพ")} src={upload?.preview || form.imageUrl}
            width={300} height={170} unoptimized className={css.preview} />}
          <label className={css.check}><input type="checkbox" checked={form.isActive}
            onChange={e => setForm({ ...form, isActive: e.target.checked })} /> {tr("เปิดใช้งาน (Active)")}</label>
          <label className={css.check}><input type="checkbox" checked={form.isFeatured} aria-describedby="featured-help"
            onChange={e => setForm({ ...form, isFeatured: e.target.checked })} /> {tr("ภาพเด่น (Featured)")}</label>
          <p id="featured-help" className={css.hint}>{tr("ภาพเด่นที่เปิดใช้งานมีสิทธิ์แสดงบนหน้า Home")}</p>
          {error && <p role="alert" className={css.error}>{tr(error)}</p>}
          <button className={css.primary} type="submit" disabled={saving}>{saving ? tr("กำลังบันทึก…") : form.id ? tr("บันทึกการแก้ไข") : tr("เพิ่มภาพ")}</button>
        </form>
        <section className={css.library} aria-labelledby="gallery-list">
          <div className={css.heading}><h2 id="gallery-list">{tr("รายการภาพ")}</h2>
            {!editorOpen && <button type="button" className={css.mobileAdd} aria-controls="gallery-editor"
              onClick={() => { setEditorOpen(true); scrollToEditForm(); }}><ImagePlus size={17} /> {tr("เพิ่มภาพ")}</button>}
          </div>
          <div role="search" aria-label={tr("ค้นหาและกรองภาพ")} className={css.toolbar}>
            <label className={css.search}>{tr("ค้นหาชื่อภาพ")}<span><Search size={17} aria-hidden="true" /><input type="search"
              placeholder={tr("พิมพ์ชื่อภาพ")} value={filters.query} onChange={e => setFilters({ ...filters, query: e.target.value })} /></span></label>
            <label>{tr("หมวดหมู่")}<select value={filters.category} onChange={e => setFilters({ ...filters, category: e.target.value })}>
              <option value="">{tr("ทุกหมวดหมู่")}</option>{categories.map(c => <option key={c} value={c}>{tr(categoryNames[c])}</option>)}
            </select></label>
            <label>{tr("สถานะ")}<select value={filters.active} onChange={e => setFilters({ ...filters, active: e.target.value })}>
              <option value="">{tr("ทั้งหมด")}</option><option value="yes">{tr("เปิดใช้งาน")}</option><option value="no">{tr("ไม่ใช้งาน")}</option>
            </select></label>
            <label>{tr("ภาพเด่น")}<select value={filters.featured} onChange={e => setFilters({ ...filters, featured: e.target.value })}>
              <option value="">{tr("ทั้งหมด")}</option><option value="yes">{tr("ภาพเด่น")}</option><option value="no">{tr("ไม่ใช่ภาพเด่น")}</option>
            </select></label>
          </div>
          <div className={css.results}>
            <span role="status">{loading ? tr("กำลังโหลดรายการภาพ…") : listError ? tr("ไม่สามารถแสดงจำนวนภาพ") : tr("แสดง {shown} จาก {total} ภาพ", {shown: visible.length, total: items.length})}</span>
            <button type="button" disabled={!filtered} onClick={() => setFilters(allFilters)}><RotateCcw size={15} /> {tr("ล้างตัวกรอง")}</button>
          </div>
          {message && <p role="status" className={css.success}>{tr(message)}
            {savedImage && !matchesGalleryFilters(savedImage, filters) && " · ภาพนี้ไม่ตรงกับตัวกรองปัจจุบัน"}</p>}
          {deleteError && <p role="alert" className={css.error}>{deleteError}</p>}
          {!loading && (listError ? <div className={css.empty}><p role="alert">{tr("โหลดรายการภาพไม่สำเร็จ")}</p>
            <button type="button" onClick={() => void reloadList()}>{tr("ลองอีกครั้ง")}</button></div>
          : visible.length === 0 ? <p className={css.empty}>{items.length ? tr("ไม่พบภาพที่ตรงกับการค้นหาหรือตัวกรอง") : tr("ยังไม่มีภาพในแกลเลอรี")}</p>
          : <ul className={css.rows}>{visible.map(item => (
            <li key={item.id}>
              <Image alt="" width={96} height={68} unoptimized src={item.thumbnail_url ?? item.image_url} className={css.thumb} />
              <div className={css.info}><h3>{item.title}</h3>
                <p>{tr(categoryNames[item.category])} {tr("· ลำดับ")} {item.sort_order ?? "–"} {tr("· สร้าง")} {formatDate(item.created_at, tr.locale)}</p>
                <div className={css.tags}><span data-active={item.is_active}>{item.is_active ? tr("เปิดใช้งาน") : tr("ไม่ใช้งาน")}</span>
                  <span data-featured={item.is_featured}>{item.is_featured && <Star size={12} />}{item.is_featured ? tr("ภาพเด่น") : tr("ไม่ใช่ภาพเด่น")}</span></div>
              </div>
              <div className={css.actions}>
                <button type="button" aria-label={tr("แก้ไข {name}", {name: item.title})} title={tr("แก้ไขภาพ")} onClick={() => editItem(item)}><Pencil size={17} /></button>
                <button type="button" aria-label={tr("ลบ {name}", {name: item.title})} title={tr("ลบภาพ")} onClick={() => void deleteItem(item)}><Trash2 size={17} /></button>
              </div>
            </li>))}</ul>)}
        </section>
      </div>
    </main>
  );
}
