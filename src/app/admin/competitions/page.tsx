"use client";

import { useCopy } from "@/i18n/admin-client";
import Link from "next/link";
import { Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { seasonStatusLabels as statuses } from "@/lib/admin-competition-labels";
import { AdminPageHeading } from "@/components/admin-page-heading";
import { FormEvent, useEffect, useRef, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import { normalizeMapsUrl } from "@/lib/venue-maps";
import {
  createCompetition,
  deleteCompetitionById,
  setCompetitionPublication,
  updateCompetition,
} from "./actions";
import { ActionButton, useActionFeedback } from "@/components/admin-action-feedback";
import {
  COMPETITION_TYPES,
  getCompetitionTypeLabel,
  normalizeCompetitionType,
  type CompetitionType,
} from "@/lib/competition-format";

type SeasonStatus = "upcoming" | "active" | "completed";

type Competition = {
  id: string;
  name: string;
  season: string | null;
  slug: string | null;
  short_description: string | null;
  description: string | null;
  cover_image_url: string | null;
  edition_number: number | null;
  start_date: string | null;
  end_date: string | null;
  location: string | null;
  location_maps_url: string | null;
  display_order: number | null;
  competition_type: CompetitionType;
  season_status: SeasonStatus;
  is_active: boolean;
  is_featured: boolean;
  is_published: boolean;
  created_at: string;
};

type CompetitionForm = {
  id: string;
  name: string;
  season: string;
  slug: string;
  shortDescription: string;
  description: string;
  coverImageUrl: string;
  editionNumber: string;
  startDate: string;
  endDate: string;
  location: string;
  locationMapsUrl: string;
  displayOrder: string;
  competitionType: CompetitionType;
  seasonStatus: SeasonStatus;
  isActive: boolean;
  isFeatured: boolean;
  isPublished: boolean;
};

type ThaiDateParts = {
  buddhistYear: string;
  day: string;
  month: string;
};

const emptyForm: CompetitionForm = {
  id: "",
  name: "",
  season: "",
  slug: "",
  shortDescription: "",
  description: "",
  coverImageUrl: "",
  editionNumber: "",
  startDate: "",
  endDate: "",
  location: "",
  locationMapsUrl: "",
  displayOrder: "0",
  competitionType: "league",
  seasonStatus: "active",
  isActive: true,
  isFeatured: false,
  isPublished: false,
};

const maxCoverImageSize = 6 * 1024 * 1024;
const coverImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const thaiMonths = [
  { label: "มกราคม", value: "1" },
  { label: "กุมภาพันธ์", value: "2" },
  { label: "มีนาคม", value: "3" },
  { label: "เมษายน", value: "4" },
  { label: "พฤษภาคม", value: "5" },
  { label: "มิถุนายน", value: "6" },
  { label: "กรกฎาคม", value: "7" },
  { label: "สิงหาคม", value: "8" },
  { label: "กันยายน", value: "9" },
  { label: "ตุลาคม", value: "10" },
  { label: "พฤศจิกายน", value: "11" },
  { label: "ธันวาคม", value: "12" },
];

function emptyThaiDateParts(): ThaiDateParts {
  return {
    buddhistYear: "",
    day: "",
    month: "",
  };
}

function padDatePart(value: number) {
  return String(value).padStart(2, "0");
}

function isLeapYear(gregorianYear: number) {
  return (gregorianYear % 4 === 0 && gregorianYear % 100 !== 0) || gregorianYear % 400 === 0;
}

function daysInMonth(month: string, buddhistYear: string) {
  const monthNumber = Number(month);
  const buddhistYearNumber = Number(buddhistYear);

  if (!monthNumber || !buddhistYearNumber) {
    return 31;
  }

  if ([4, 6, 9, 11].includes(monthNumber)) {
    return 30;
  }

  if (monthNumber === 2) {
    return isLeapYear(buddhistYearNumber - 543) ? 29 : 28;
  }

  return 31;
}

function coerceThaiDateParts(parts: ThaiDateParts): ThaiDateParts {
  if (!parts.day) {
    return parts;
  }

  const maxDay = daysInMonth(parts.month, parts.buddhistYear);
  const dayNumber = Number(parts.day);

  if (!dayNumber || dayNumber <= maxDay) {
    return parts;
  }

  return {
    ...parts,
    day: String(maxDay),
  };
}

function parseIsoDateToThaiParts(value: string): ThaiDateParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return emptyThaiDateParts();
  }

  return {
    buddhistYear: String(Number(match[1]) + 543),
    day: String(Number(match[3])),
    month: String(Number(match[2])),
  };
}

function hasAnyThaiDatePart(parts: ThaiDateParts) {
  return Boolean(parts.day || parts.month || parts.buddhistYear);
}

function hasCompleteThaiDateParts(parts: ThaiDateParts) {
  return Boolean(parts.day && parts.month && parts.buddhistYear);
}

function thaiPartsToIsoDate(parts: ThaiDateParts) {
  if (!hasAnyThaiDatePart(parts)) {
    return "";
  }

  if (!hasCompleteThaiDateParts(parts)) {
    return null;
  }

  const dayNumber = Number(parts.day);
  const monthNumber = Number(parts.month);
  const buddhistYearNumber = Number(parts.buddhistYear);

  if (!dayNumber || !monthNumber || !buddhistYearNumber) {
    return null;
  }

  const maxDay = daysInMonth(parts.month, parts.buddhistYear);

  if (dayNumber > maxDay) {
    return null;
  }

  return `${buddhistYearNumber - 543}-${padDatePart(monthNumber)}-${padDatePart(dayNumber)}`;
}

function validateThaiDateParts(incompleteMessage: string, parts: ThaiDateParts) {
  const isoDate = thaiPartsToIsoDate(parts);

  if (isoDate === null) {
    return {
      error: incompleteMessage,
      isoDate: "",
    };
  }

  return {
    error: "",
    isoDate,
  };
}

function buddhistYearOptions() {
  const currentBuddhistYear = new Date().getFullYear() + 543;

  return Array.from({ length: 16 }, (_, index) => String(currentBuddhistYear - 5 + index));
}

function toCompetitionType(value: string | null): CompetitionType {
  return normalizeCompetitionType(value);
}

function isSeasonStatus(value: string): value is SeasonStatus {
  return ["upcoming", "active", "completed"].includes(value);
}

function toSeasonStatus(value: string | null): SeasonStatus {
  return value && isSeasonStatus(value) ? value : "active";
}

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

function normalizeSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[’'`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function slugFromName(value: string) {
  return normalizeSlug(value.normalize("NFKD"));
}

function nullableText(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function nullableNumber(value: string) {
  const trimmed = value.trim();
  return trimmed ? Number(trimmed) : null;
}

export default function AdminCompetitionsPage() {
  const tr = useCopy();
  const { runAction } = useActionFeedback();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [deletingCompetitionId, setDeletingCompetitionId] = useState("");
  const [form, setForm] = useState<CompetitionForm>(emptyForm);
  const [startDateParts, setStartDateParts] = useState<ThaiDateParts>(emptyThaiDateParts);
  const [endDateParts, setEndDateParts] = useState<ThaiDateParts>(emptyThaiDateParts);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState("");
  const [removeCoverImage, setRemoveCoverImage] = useState(false);
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [publicationFilter, setPublicationFilter] = useState<"all" | "hidden" | "published">("all");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const coverObjectUrlRef = useRef("");

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    return () => {
      if (coverObjectUrlRef.current) {
        URL.revokeObjectURL(coverObjectUrlRef.current);
      }
    };
  }, []);

  async function loadData() {
    const supabase = getSupabase();

    setLoading(true);
    setError("");

    if (!supabase) {
      setError("Supabase is not configured.");
      setLoading(false);
      return;
    }

    const result = await supabase
      .from("leagues")
      .select(
        "id, name, season, slug, short_description, description, cover_image_url, edition_number, start_date, end_date, location, location_maps_url, display_order, competition_type, season_status, is_active, is_featured, is_published, created_at",
      )
      .order("created_at", { ascending: false });

    if (result.error) {
      console.error("admin competitions query failed", result.error.message);
      setError(
        `Could not load competitions from leagues. Apply the competition metadata migration if it has not been applied yet. ${result.error.message}`,
      );
    } else {
      setCompetitions(
        ((result.data ?? []) as Competition[]).map((competition) => ({
          ...competition,
          competition_type: toCompetitionType(competition.competition_type),
          season_status: toSeasonStatus(competition.season_status),
        })),
      );
    }

    setLoading(false);
  }

  async function setPublication(competition: Competition, published: boolean) {
    if (!published && competition.is_published && !window.confirm(tr("ต้องการซ่อน “{name}” จากเว็บไซต์ใช่หรือไม่", {name:competition.name}))) return;
    const result = await runAction({
      errorMessage: (value) => !value.ok ? value.error ?? "ไม่สามารถอัปเดตสถานะการเผยแพร่ได้" : null,
      id: `competition-publication:${competition.id}`,
      loadingMessage: published ? "กำลังเผยแพร่…" : "กำลังซ่อน…",
      successMessage: published ? "เผยแพร่แล้ว" : "ซ่อนแล้ว",
    }, () => setCompetitionPublication(competition.id, published));
    if (!result?.ok) { setError(result?.error ?? "ไม่สามารถอัปเดตสถานะการเผยแพร่ได้"); return; }
    setCompetitions((current) => current.map((item) => item.id === competition.id ? { ...item, is_published: published } : item));
  }

  function resetForm() {
    setForm(emptyForm);
    setStartDateParts(emptyThaiDateParts());
    setEndDateParts(emptyThaiDateParts());
    setCoverFile(null);
    if (coverObjectUrlRef.current) {
      URL.revokeObjectURL(coverObjectUrlRef.current);
      coverObjectUrlRef.current = "";
    }
    setCoverPreviewUrl("");
    setRemoveCoverImage(false);
    setSlugEditedManually(false);
    setMessage("");
    setError("");
  }

  function openEditor() {
    setDirty(false);
    const fileInput = dialogRef.current?.querySelector<HTMLInputElement>('input[type="file"]');
    if (fileInput) fileInput.value = "";
    setEditing(true);
    dialogRef.current?.showModal();
    firstFieldRef.current?.focus();
  }

  function cancelEditor() {
    if (saving || (dirty && !window.confirm(tr("mc.discard")))) return;
    setEditing(false);
    dialogRef.current?.close();
    setDirty(false);
    resetForm();
  }

  function editCompetition(competition: Competition) {
    const startDateValue = competition.start_date ?? "";
    const endDateValue = competition.end_date ?? "";

    setForm({
      id: competition.id,
      name: competition.name,
      season: competition.season ?? "",
      slug: competition.slug ?? "",
      shortDescription: competition.short_description ?? "",
      description: competition.description ?? "",
      coverImageUrl: competition.cover_image_url ?? "",
      editionNumber: competition.edition_number === null ? "" : String(competition.edition_number),
      startDate: startDateValue,
      endDate: endDateValue,
      location: competition.location ?? "",
      locationMapsUrl: competition.location_maps_url ?? "",
      displayOrder: competition.display_order === null ? "0" : String(competition.display_order),
      competitionType: competition.competition_type,
      seasonStatus: toSeasonStatus(competition.season_status),
      isActive: competition.is_active,
      isFeatured: competition.is_featured,
      isPublished: competition.is_published,
    });
    setStartDateParts(parseIsoDateToThaiParts(startDateValue));
    setEndDateParts(parseIsoDateToThaiParts(endDateValue));
    setCoverFile(null);
    if (coverObjectUrlRef.current) {
      URL.revokeObjectURL(coverObjectUrlRef.current);
      coverObjectUrlRef.current = "";
    }
    setCoverPreviewUrl("");
    setRemoveCoverImage(false);
    setSlugEditedManually(true);
    setMessage("");
    setError("");
    openEditor();
  }

  async function saveCompetition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const startDateValidation = validateThaiDateParts("กรุณาเลือกวัน เดือน และปีของวันเริ่มการแข่งขันให้ครบถ้วน", startDateParts);
    const endDateValidation = validateThaiDateParts("กรุณาเลือกวัน เดือน และปีของวันสิ้นสุดการแข่งขันให้ครบถ้วน", endDateParts);

    if (startDateValidation.error || endDateValidation.error) {
      setError(startDateValidation.error || endDateValidation.error);
      return;
    }

    if (
      startDateValidation.isoDate &&
      endDateValidation.isoDate &&
      endDateValidation.isoDate < startDateValidation.isoDate
    ) {
      setError("วันสิ้นสุดการแข่งขันต้องไม่ก่อนวันเริ่มการแข่งขัน");
      return;
    }

    const payload = {
      name: form.name.trim(),
      season: form.season.trim() || null,
      slug: nullableText(normalizeSlug(form.slug)),
      short_description: nullableText(form.shortDescription),
      description: nullableText(form.description),
      cover_image_url: removeCoverImage ? null : nullableText(form.coverImageUrl),
      edition_number: nullableNumber(form.editionNumber),
      start_date: nullableText(startDateValidation.isoDate),
      end_date: nullableText(endDateValidation.isoDate),
      location: nullableText(form.location),
      location_maps_url: nullableText(form.locationMapsUrl),
      display_order: nullableNumber(form.displayOrder) ?? 0,
      competition_type: form.competitionType,
      season_status: form.seasonStatus,
      is_active: form.isActive,
      is_featured: form.isFeatured,
      is_published: form.isPublished,
    };

    setSaving(true);
    setMessage("");
    setError("");

    const coverData = new FormData();

    if (coverFile) {
      coverData.append("cover", coverFile);
    }

    let result: Awaited<ReturnType<typeof updateCompetition>>;
    try {
      result = form.id
        ? await updateCompetition(form.id, payload, coverFile ? coverData : null)
        : await createCompetition(payload, coverFile ? coverData : null);

    } catch {
      setError("Could not save competition.");
      return;
    } finally {
      setSaving(false);
    }

    if (!result.ok) {
      setError(result.error ?? "Could not save competition.");
      return;
    }

    setEditing(false);
    dialogRef.current?.close();
    setDirty(false);
    setMessage(form.id ? "Competition updated." : "Competition added.");
    setForm(emptyForm);
    setStartDateParts(emptyThaiDateParts());
    setEndDateParts(emptyThaiDateParts());
    setCoverFile(null);
    if (coverObjectUrlRef.current) {
      URL.revokeObjectURL(coverObjectUrlRef.current);
      coverObjectUrlRef.current = "";
    }
    setCoverPreviewUrl("");
    setRemoveCoverImage(false);
    setSlugEditedManually(false);
    await loadData();
  }

  function selectCoverFile(file: File | null) {
    setMessage("");

    if (!file) {
      setCoverFile(null);
      if (coverObjectUrlRef.current) {
        URL.revokeObjectURL(coverObjectUrlRef.current);
        coverObjectUrlRef.current = "";
      }
      setCoverPreviewUrl("");
      return;
    }

    if (!coverImageTypes.has(file.type)) {
      setError("Cover image must be a PNG, JPG, JPEG, or WebP file.");
      setCoverFile(null);
      if (coverObjectUrlRef.current) {
        URL.revokeObjectURL(coverObjectUrlRef.current);
        coverObjectUrlRef.current = "";
      }
      setCoverPreviewUrl("");
      return;
    }

    if (file.size > maxCoverImageSize) {
      setError("Cover image file must be 6MB or smaller.");
      setCoverFile(null);
      if (coverObjectUrlRef.current) {
        URL.revokeObjectURL(coverObjectUrlRef.current);
        coverObjectUrlRef.current = "";
      }
      setCoverPreviewUrl("");
      return;
    }

    if (coverObjectUrlRef.current) {
      URL.revokeObjectURL(coverObjectUrlRef.current);
    }

    const previewUrl = URL.createObjectURL(file);
    coverObjectUrlRef.current = previewUrl;
    setError("");
    setCoverFile(file);
    setCoverPreviewUrl(previewUrl);
    setRemoveCoverImage(false);
  }

  function markCoverForRemoval() {
    setDirty(true);
    setCoverFile(null);
    if (coverObjectUrlRef.current) {
      URL.revokeObjectURL(coverObjectUrlRef.current);
      coverObjectUrlRef.current = "";
    }
    setCoverPreviewUrl("");
    setRemoveCoverImage(true);
    setForm((current) => ({ ...current, coverImageUrl: "" }));
    setMessage("");
    setError("");
  }

  function updateName(value: string) {
    setForm((current) => ({
      ...current,
      name: value,
      slug: current.id || slugEditedManually ? current.slug : slugFromName(value),
    }));
  }

  function updateSlug(value: string) {
    setSlugEditedManually(true);
    setForm((current) => ({ ...current, slug: normalizeSlug(value) }));
  }

  function generateSlugFromCurrentName() {
    setDirty(true);
    setSlugEditedManually(true);
    setForm((current) => ({ ...current, slug: slugFromName(current.name) }));
  }

  function updateThaiDatePart(
    field: "startDate" | "endDate",
    part: keyof ThaiDateParts,
    value: string,
  ) {
    const currentParts = field === "startDate" ? startDateParts : endDateParts;
    const nextParts = coerceThaiDateParts({
      ...currentParts,
      [part]: value,
    });
    const isoDate = thaiPartsToIsoDate(nextParts);

    if (field === "startDate") {
      setStartDateParts(nextParts);
    } else {
      setEndDateParts(nextParts);
    }

    setForm((current) => ({
      ...current,
      [field]: isoDate ?? "",
    }));
    setError("");
  }

  async function deleteCompetition(competition: Competition) {
    const confirmed = window.confirm(tr("ลบรายการ “{name}” พร้อมโปรแกรมแข่งขัน กลุ่ม และข้อมูลจัดสายทั้งหมดหรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้",{name:competition.name}));

    if (!confirmed) {
      return;
    }

    setDeletingCompetitionId(competition.id);
    let result: Awaited<ReturnType<typeof deleteCompetitionById>>;
    try {
      result = await deleteCompetitionById(competition.id);
    } catch {
      setError("ไม่สามารถลบรายการแข่งขันได้ ระบบยังไม่ได้ลบข้อมูลใด ๆ");
      return;
    } finally {
      setDeletingCompetitionId("");
    }

    if (!result.ok) {
      setError(result.error ?? "Could not delete competition.");
      return;
    }

    setMessage("Competition deleted.");
    await loadData();
  }

  const displayedCoverUrl = coverPreviewUrl || (!removeCoverImage ? form.coverImageUrl : "");
  const yearOptions = buddhistYearOptions();
  const startDayOptions = Array.from(
    { length: daysInMonth(startDateParts.month, startDateParts.buddhistYear) },
    (_, index) => String(index + 1),
  );
  const endDayOptions = Array.from(
    { length: daysInMonth(endDateParts.month, endDateParts.buddhistYear) },
    (_, index) => String(index + 1),
  );
  const isCompletedCompetition = Boolean(form.id && form.seasonStatus === "completed");

  const term = query.trim().toLocaleLowerCase();
  const visibleCompetitions = competitions.filter(c =>
    (publicationFilter === "all" || c.is_published === (publicationFilter === "published")) &&
    (!typeFilter || c.competition_type === typeFilter) && (!statusFilter || c.season_status === statusFilter) &&
    (!term || [c.name, c.slug, c.season].some(v => v?.toLocaleLowerCase().includes(term))));
  return (
    <main className="mc-page">
      <AdminPageHeading title={tr("mc.register")}><button className="mc-primary" type="button" onClick={() => { resetForm(); openEditor(); }}><Plus size={17}/>{tr("Add Competition")}</button></AdminPageHeading>
      <dialog className="mc-form-dialog" aria-labelledby="competition-editor-title" ref={dialogRef}
        onCancel={event => { event.preventDefault(); cancelEditor(); }}>
        <form onSubmit={saveCompetition} onChangeCapture={() => setDirty(true)}>
          <div className="mc-form-head">
            <h2 id="competition-editor-title">{form.id ? tr("Edit Competition") : tr("Add Competition")}</h2>
            <button type="button" disabled={saving} onClick={cancelEditor}>{tr("Cancel")}</button>
          </div>
          <div className="grid gap-4">
            {isCompletedCompetition ? (
              <p className="rounded-md border border-amber-200 bg-[#fff7e6] px-3 py-2 text-sm font-semibold text-[#6f5115]">
                {tr("รายการแข่งขันจบแล้ว แก้ไขได้เฉพาะข้อมูลนำเสนอและข้อมูลประวัติ โครงสร้าง สถานะ และผลการแข่งขันถูกล็อก")}
              </p>
            ) : null}
            <label className="grid min-w-0 gap-2 text-sm font-black">
              {tr("Name")}
              <input
                className="w-full min-w-0 max-w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) => updateName(event.target.value)}
                ref={firstFieldRef}
                required
                value={form.name}
              />
            </label>

            <label className="grid min-w-0 gap-2 text-sm font-black">
              {tr("Season")}
              <input
                className="w-full min-w-0 max-w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) => setForm((current) => ({ ...current, season: event.target.value }))}
                value={form.season}
              />
            </label>

            <label className="grid min-w-0 gap-2 text-sm font-black">
              {tr("Slug")}
              <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                <input
                  className="w-full min-w-0 max-w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                  disabled={isCompletedCompetition}
                  onChange={(event) => updateSlug(event.target.value)}
                  pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                  placeholder="thai-lawyers-league-season-6"
                  value={form.slug}
                />
                <button
                  className="min-h-11 w-full max-w-full rounded-md border border-[#d8ad45]/45 px-3 py-2 text-center text-xs font-black leading-tight text-[#061426] hover:bg-[#fff4dc] sm:w-auto"
                  disabled={isCompletedCompetition}
                  onClick={generateSlugFromCurrentName}
                  type="button"
                >
                  {tr("Regenerate from name")}
                </button>
              </div>
              <span className="break-words text-xs font-semibold text-slate-500">
                {tr("Lowercase English letters, numbers, and hyphens only.")}
              </span>
              <span className="break-words text-xs font-semibold text-slate-500">
                {tr("Slug is used in the public URL. Changing it may break existing links.")}
              </span>
              <span className="block max-w-full break-all rounded-md bg-slate-50 px-3 py-2 font-mono text-xs font-bold text-slate-600">
                {form.slug ? `/competitions/${form.slug}` : "/competitions/[slug]"}
              </span>
            </label>

            <label className="grid min-w-0 gap-2 text-sm font-black">
              {tr("Short Description")}
              <input
                className="w-full min-w-0 max-w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) =>
                  setForm((current) => ({ ...current, shortDescription: event.target.value }))
                }
                value={form.shortDescription}
              />
            </label>

            <label className="grid min-w-0 gap-2 text-sm font-black">
              {tr("Description")}
              <textarea
                className="min-h-28 w-full min-w-0 max-w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                value={form.description}
              />
            </label>

            <div className="grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div>
                <p className="text-sm font-black">{tr("Cover Image")}</p>
                <p className="mt-1 text-xs font-semibold text-slate-500">
                  {tr("Upload PNG, JPG, JPEG, or WebP. Max 6MB. Uploaded files are resized and converted to WebP.")}
                </p>
              </div>

              {displayedCoverUrl ? (
                <div
                  aria-label={tr("Competition cover preview")}
                  className="aspect-video w-full min-w-0 max-w-full overflow-hidden rounded-md border border-[#d8ad45]/30 bg-white bg-cover bg-center"
                  role="img"
                  style={{ backgroundImage: `url("${displayedCoverUrl}")` }}
                />
              ) : (
                <div className="flex aspect-video w-full min-w-0 max-w-full items-center justify-center rounded-md border border-dashed border-slate-300 bg-white text-center text-xs font-black uppercase tracking-[0.18em] text-slate-400">
                  {tr("No Cover Image")}
                </div>
              )}

              {coverFile ? (
                <p className="break-words text-xs font-bold text-emerald-700">
                  {tr("New file selected:")} {coverFile.name}
                </p>
              ) : null}

              {removeCoverImage ? (
                <p className="rounded-md border border-[#d8ad45]/30 bg-[#fff7e6] px-3 py-2 text-xs font-bold text-[#8a6418]">
                  {tr("Cover image will be removed when you save.")}
                </p>
              ) : null}

              <label className="grid min-w-0 gap-2 text-sm font-black">
                {tr("Upload Cover Image")}
                <input
                  accept="image/jpeg,image/png,image/webp"
                  className="w-full min-w-0 max-w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm file:mr-2 file:rounded-md file:border-0 file:bg-[#061426] file:px-3 file:py-2 file:text-xs file:font-black file:text-white file:hover:bg-[#0d2745]"
                  onChange={(event) => selectCoverFile(event.target.files?.[0] ?? null)}
                  type="file"
                />
              </label>

              <label className="grid min-w-0 gap-2 text-sm font-black">
                {tr("Cover Image URL")} <span className="text-xs font-semibold text-slate-500">{tr("Advanced / optional fallback")}</span>
                <input
                  className="w-full min-w-0 max-w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                  onChange={(event) => {
                    setRemoveCoverImage(false);
                    setForm((current) => ({ ...current, coverImageUrl: event.target.value }));
                  }}
                  placeholder="https://..."
                  type="url"
                  value={form.coverImageUrl}
                />
              </label>

              {displayedCoverUrl || coverFile || form.coverImageUrl ? (
                <button
                  className="rounded-md border border-[#9b1c1f]/30 px-3 py-2 text-xs font-black text-[#9b1c1f] hover:bg-[#9b1c1f]/10"
                  onClick={markCoverForRemoval}
                  type="button"
                >
                  {tr("Remove Cover Image")}
                </button>
              ) : null}
            </div>

            <label className="grid min-w-0 gap-2 text-sm font-black">
              {tr("Edition Number")}
              <input
                className="w-full min-w-0 max-w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                min="1"
                onChange={(event) =>
                  setForm((current) => ({ ...current, editionNumber: event.target.value }))
                }
                type="number"
                value={form.editionNumber}
              />
            </label>

            <div className="w-full min-w-0 max-w-full space-y-5">
              <div className="w-full min-w-0 max-w-full">
                <p className="mb-2 text-sm font-black">{tr("Start Date")}</p>
                <div className="grid w-full min-w-0 max-w-full grid-cols-2 gap-2">
                  <label className="grid min-w-0 gap-1 text-xs font-black text-slate-600">
                    {tr("วัน")}
                    <select
                      aria-label={tr("วันเริ่มการแข่งขัน")}
                      className="h-12 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-base outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20 sm:text-sm"
                      onChange={(event) => updateThaiDatePart("startDate", "day", event.target.value)}
                      value={startDateParts.day}
                    >
                      <option value="">{tr("วัน")}</option>
                      {startDayOptions.map((day) => (
                        <option key={day} value={day}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid min-w-0 gap-1 text-xs font-black text-slate-600">
                    {tr("เดือน")}
                    <select
                      aria-label={tr("เดือนเริ่มการแข่งขัน")}
                      className="h-12 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-base outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20 sm:text-sm"
                      onChange={(event) => updateThaiDatePart("startDate", "month", event.target.value)}
                      value={startDateParts.month}
                    >
                      <option value="">{tr("เดือน")}</option>
                      {thaiMonths.map((month) => (
                        <option key={month.value} value={month.value}>
                          {tr(month.label)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="col-span-2 grid min-w-0 gap-1 text-xs font-black text-slate-600 sm:col-span-1">
                    {tr("ปี พ.ศ.")}
                    <select
                      aria-label={tr("ปีเริ่มการแข่งขัน")}
                      className="h-12 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-base outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20 sm:text-sm"
                      onChange={(event) => updateThaiDatePart("startDate", "buddhistYear", event.target.value)}
                      value={startDateParts.buddhistYear}
                    >
                      <option value="">{tr("ปี พ.ศ.")}</option>
                      {yearOptions.map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <div className="w-full min-w-0 max-w-full">
                <p className="mb-2 text-sm font-black">{tr("End Date")}</p>
                <div className="grid w-full min-w-0 max-w-full grid-cols-2 gap-2">
                  <label className="grid min-w-0 gap-1 text-xs font-black text-slate-600">
                    {tr("วัน")}
                    <select
                      aria-label={tr("วันสิ้นสุดการแข่งขัน")}
                      className="h-12 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-base outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20 sm:text-sm"
                      onChange={(event) => updateThaiDatePart("endDate", "day", event.target.value)}
                      value={endDateParts.day}
                    >
                      <option value="">{tr("วัน")}</option>
                      {endDayOptions.map((day) => (
                        <option key={day} value={day}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid min-w-0 gap-1 text-xs font-black text-slate-600">
                    {tr("เดือน")}
                    <select
                      aria-label={tr("เดือนสิ้นสุดการแข่งขัน")}
                      className="h-12 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-base outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20 sm:text-sm"
                      onChange={(event) => updateThaiDatePart("endDate", "month", event.target.value)}
                      value={endDateParts.month}
                    >
                      <option value="">{tr("เดือน")}</option>
                      {thaiMonths.map((month) => (
                        <option key={month.value} value={month.value}>
                          {tr(month.label)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="col-span-2 grid min-w-0 gap-1 text-xs font-black text-slate-600 sm:col-span-1">
                    {tr("ปี พ.ศ.")}
                    <select
                      aria-label={tr("ปีสิ้นสุดการแข่งขัน")}
                      className="h-12 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-base outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20 sm:text-sm"
                      onChange={(event) => updateThaiDatePart("endDate", "buddhistYear", event.target.value)}
                      value={endDateParts.buddhistYear}
                    >
                      <option value="">{tr("ปี พ.ศ.")}</option>
                      {yearOptions.map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </div>

            <label className="grid min-w-0 gap-2 text-sm font-black">
              {tr("สถานที่แข่งขัน")}
              <input
                className="w-full min-w-0 max-w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))}
                value={form.location}
              />
            </label>

            <div className="grid min-w-0 gap-2 text-sm font-black">
              <label className="grid min-w-0 gap-2">
                {tr("Google Maps URL")}
                <input
                  className="w-full min-w-0 max-w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                  onChange={(event) => setForm((current) => ({ ...current, locationMapsUrl: event.target.value }))}
                  placeholder="https://maps.app.goo.gl/..."
                  type="url"
                  value={form.locationMapsUrl}
                />
              </label>
              <p className="text-xs font-semibold leading-5 text-slate-500">{tr("วางลิงก์แชร์จาก Google Maps เพื่อให้ผู้ชมเปิดตำแหน่งที่ถูกต้อง")}</p>
              {normalizeMapsUrl(form.locationMapsUrl) ? <a className="inline-flex min-h-11 w-fit items-center rounded-md border border-[#d8ad45]/45 px-3 py-2 text-sm font-black text-[#8a6418] hover:bg-[#fff7e6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8a6418]" href={normalizeMapsUrl(form.locationMapsUrl)!} rel="noopener noreferrer" target="_blank">{tr("ทดสอบเปิดแผนที่")}</a> : null}
            </div>

            <label className="grid min-w-0 gap-2 text-sm font-black">
              {tr("Display Order")}
              <input
                className="w-full min-w-0 max-w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) =>
                  setForm((current) => ({ ...current, displayOrder: event.target.value }))
                }
                step="1"
                type="number"
                value={form.displayOrder}
              />
              <span className="break-words text-xs font-semibold text-slate-500">
                {tr("Lower numbers appear first within the same section.")}
              </span>
            </label>

            <label className="grid min-w-0 gap-2 text-sm font-black">
              {tr("Type")}
              <select
                className="w-full min-w-0 max-w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                disabled={isCompletedCompetition}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    competitionType: toCompetitionType(event.target.value),
                  }))
                }
                value={form.competitionType}
              >
                {COMPETITION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {tr(getCompetitionTypeLabel(type))}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid min-w-0 gap-2 text-sm font-black">
              {tr("Season Status")}
              <select
                className="w-full min-w-0 max-w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                disabled={isCompletedCompetition}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    seasonStatus: toSeasonStatus(event.target.value),
                  }))
                }
                value={form.seasonStatus}
              >
                <option value="upcoming">{tr("Upcoming")}</option>
                <option value="active">{tr("Ongoing")}</option>
                <option value="completed">{tr("Completed")}</option>
              </select>
            </label>

            <label className="flex min-w-0 items-center gap-3 rounded-md border border-slate-200 px-3 py-3 text-sm font-black">
              <input
                checked={form.isActive}
                className="size-4 accent-[#d8ad45]"
                disabled={isCompletedCompetition}
                onChange={(event) =>
                  setForm((current) => ({ ...current, isActive: event.target.checked }))
                }
                type="checkbox"
              />
              {tr("Active")}
            </label>

            <label className="flex min-w-0 items-center gap-3 rounded-md border border-slate-200 px-3 py-3 text-sm font-black">
              <input
                checked={form.isFeatured}
                className="size-4 accent-[#d8ad45]"
                disabled={isCompletedCompetition}
                onChange={(event) =>
                  setForm((current) => ({ ...current, isFeatured: event.target.checked }))
                }
                type="checkbox"
              />
              {tr("Featured")}
            </label>

            <label className="flex min-w-0 items-center gap-3 rounded-md border border-slate-200 px-3 py-3 text-sm font-black">
              <input
                checked={form.isPublished}
                className="size-4 accent-[#d8ad45]"
                disabled={isCompletedCompetition}
                onChange={(event) =>
                  setForm((current) => ({ ...current, isPublished: event.target.checked }))
                }
                type="checkbox"
              />
              {tr("Published")}
            </label>

            {error ? (
              <p className="break-words rounded-md border border-[#9b1c1f]/25 bg-[#9b1c1f]/10 px-3 py-2 text-sm font-bold text-[#9b1c1f]">
                {tr(error)}
              </p>
            ) : null}
            {message ? (
              <p className="break-words rounded-md border border-emerald-700/20 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">
                {tr(message)}
              </p>
            ) : null}

            <button
              className="min-h-11 w-full rounded-md bg-gradient-to-r from-[#d8ad45] to-[#f4d58a] px-5 py-3 text-sm font-black text-[#061426] shadow-lg shadow-[#d8ad45]/20 transition-transform hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={saving}
              type="submit"
            >
              {saving ? tr("Saving...") : form.id ? tr("Update Competition") : tr("Add Competition")}
            </button>
          </div>
        </form>
      </dialog>
      <section className="mc-register" aria-label={tr("mc.register")}>
        <div className="mc-filter">
          <label>{tr("mc.search")}<input type="search" value={query} onChange={e => setQuery(e.target.value)}/></label>
          <label>{tr("Type")}<select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
            <option value="">{tr("mc.allTypes")}</option>{COMPETITION_TYPES.map(t => <option key={t} value={t}>{tr(getCompetitionTypeLabel(t))}</option>)}
          </select></label>
          <label>{tr("Season Status")}<select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="">{tr("mc.allStatuses")}</option>{Object.entries(statuses).map(([k,v]) => <option key={k} value={k}>{tr(v)}</option>)}
          </select></label>
          <label>{tr("Public")}<select value={publicationFilter} onChange={e => setPublicationFilter(e.target.value as typeof publicationFilter)}>
            <option value="all">{tr("mc.allPublication")}</option><option value="published">{tr("Published")}</option><option value="hidden">{tr("Hidden")}</option>
          </select></label>
        </div>
        {error && !editing && <p role="alert" className="p-3 text-red-800">{tr(error)}</p>}
        {message && <p role="status" className="p-3 text-emerald-800">{tr(message)}</p>}
        <p className="mc-result" role="status">{loading ? tr("Loading competitions...") : tr(visibleCompetitions.length === 1 ? "competition.count.one" : "competition.count.other", {count:visibleCompetitions.length})}</p>
        {!loading && visibleCompetitions.map(c => {
          const href = `/admin/competitions/${c.id}`;
          const publishLabel = tr(c.is_published ? "ซ่อนจากเว็บไซต์" : "เผยแพร่สู่เว็บไซต์");
          return <article className="mc-row" key={c.id}>
            <div><h2><Link href={href}>{c.name}</Link></h2><div className="mc-meta">{[tr(getCompetitionTypeLabel(c.competition_type)), c.season].filter(Boolean).join(" · ")}</div>
              <details><summary>{tr("mc.details")}</summary><dl className="mc-meta">
                {[[tr("Slug"), c.slug], [tr("competition.dates"), [c.start_date,c.end_date].filter(Boolean).join(" - ")], [tr("Location"), c.location], [tr("Display Order"), c.display_order ?? 0], [tr("Created At"), formatDate(c.created_at, tr.locale)]].map(([label,value]) => <div key={label} className="flex flex-wrap gap-2"><dt>{label}</dt><dd>{value || (value === 0 ? 0 : "-")}</dd></div>)}
              </dl></details>
            </div>
            <div className="mc-state">
              <span data-season={c.season_status}>{tr(statuses[c.season_status])}</span>
              <span data-published={Boolean(c.is_published)}>{tr(c.is_published ? "Published" : c.season_status === "completed" ? "Completed · Hidden" : "Hidden")}</span>
            </div>
            <div className="mc-actions">
              <Link className="rounded border border-amber-300 px-2 text-xs font-semibold" href={href}>{tr("Open Workspace")}</Link>
              <button title={tr("Edit")} aria-label={tr("Edit")} onClick={() => editCompetition(c)}><Pencil size={16}/></button>
              <ActionButton aria-label={publishLabel} title={publishLabel} actionId={`competition-publication:${c.id}`} loadingLabel={tr(c.is_published ? "กำลังซ่อน…" : "กำลังเผยแพร่…")} successLabel={tr(c.is_published ? "ซ่อนแล้ว" : "เผยแพร่แล้ว")} onClick={() => void setPublication(c, !c.is_published)}>{c.is_published ? <EyeOff size={16}/> : <Eye size={16}/>}</ActionButton>
              <button className="text-red-800" title={tr("Delete")} aria-label={tr("Delete")} disabled={deletingCompetitionId === c.id} onClick={() => void deleteCompetition(c)}>{deletingCompetitionId === c.id ? tr("Deleting...") : <Trash2 size={16}/>}</button>
            </div>
          </article>;
        })}
        {!loading && !visibleCompetitions.length && <p className="p-5 text-slate-600">{tr("No competitions found.")}</p>}
      </section>
    </main>
  );
}
