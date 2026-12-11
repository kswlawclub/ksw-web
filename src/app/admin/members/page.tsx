"use client";

import { useCopy } from "@/i18n/admin-client";
import Link from "next/link";
import { Pencil, UserCheck, UserMinus } from "lucide-react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { AdminMemberRatingModal } from "@/components/admin-member-rating-modal";
import type { MemberFootballRating } from "@/lib/member-football-rating";
import { listMemberFootballRatings } from "./rating-actions";
import {
  clubRoles, clubRoleLabel, defaultMemberClassification, getMemberDisplayName,
  getMemberListView, memberStatusTabs, membershipTypes, membershipTypeLabel,
  type ClubMember, type ClubRole, type MemberFilters, type MembershipType, type MemberStatusTab,
} from "@/lib/club-members";
import {
  createMember,
  setMemberActive,
  listMembers,
  removeMemberPhoto,
  updateMember,
  uploadMemberPhoto,
} from "./actions";

type MemberForm = {
  id: string;
  firstName: string;
  lastName: string;
  nickname: string;
  membershipType: MembershipType;
  clubRole: ClubRole;
  birthDay: string;
  birthMonth: string;
  birthYearBe: string;
  shirtNumber: string;
  lawyerLicenseNo: string;
  phone: string;
  photoUrl: string;
  isActive: boolean;
  lineupEnabled: boolean;
};

type SortOption = "youngest" | "oldest" | "birthDate" | "nickname" | "shirtNo" | "recent";

const emptyForm: MemberForm = {
  id: "",
  firstName: "",
  lastName: "",
  nickname: "",
  membershipType: defaultMemberClassification.membership_type,
  clubRole: defaultMemberClassification.club_role,
  birthDay: "",
  birthMonth: "",
  birthYearBe: "",
  shirtNumber: "",
  lawyerLicenseNo: "",
  phone: "",
  photoUrl: "",
  isActive: true,
  lineupEnabled: true,
};

const maxPhotoSize = 2 * 1024 * 1024;
const maxOriginalSize = 5 * 1024 * 1024;
const allowedPhotoTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
const birthDays = Array.from({ length: 31 }, (_, index) => index + 1);
const birthMonths = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
].map((label, index) => ({ label, value: index + 1 }));
const birthYearsBe = Array.from({ length: 2545 - 2510 + 1 }, (_, index) => 2545 - index);
const sortOptions: { label: string; value: SortOption }[] = [
  { label: "Youngest First", value: "youngest" },
  { label: "Oldest First", value: "oldest" },
  { label: "Birth Date", value: "birthDate" },
  { label: "Nickname A-Z", value: "nickname" },
  { label: "Shirt No.", value: "shirtNo" },
  { label: "Recently Added", value: "recent" },
];

function currentBuddhistYear() {
  return new Date().getFullYear() + 543;
}

function validNumber(value: string | number | null) {
  if (value === null || value === "") {
    return null;
  }

  const number = typeof value === "number" ? value : Number(value);

  return Number.isNaN(number) ? null : number;
}

function calculatedAge(
  yearValue: string | number | null,
  monthValue?: string | number | null,
  dayValue?: string | number | null,
) {
  const birthYear = validNumber(yearValue);
  const birthMonth = validNumber(monthValue ?? null);
  const birthDay = validNumber(dayValue ?? null);
  const now = new Date();
  const year = currentBuddhistYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();

  if (!birthYear || birthYear < 2400 || birthYear > year) {
    return "-";
  }

  let age = year - birthYear;

  if (birthMonth && birthDay) {
    if (month < birthMonth || (month === birthMonth && day < birthDay)) {
      age -= 1;
    }
  }

  return age >= 0 ? String(age) : "-";
}

function displayAge(yearValue: string | number | null) {
  const birthYear = validNumber(yearValue);
  const year = currentBuddhistYear();

  if (!birthYear || birthYear < 2400 || birthYear > year) {
    return "-";
  }

  return String(year - birthYear);
}

function shirtNumberDisplay(value: number | null) {
  return value ? `#${value}` : "-";
}

function numberOrNull(value: string) {
  return value.trim() === "" ? null : Number(value);
}

function fullName(member: Pick<ClubMember, "first_name" | "last_name">) {
  return [member.first_name, member.last_name].filter(Boolean).join(" ") || "-";
}

function birthDateDisplay(
  yearValue: string | number | null,
  monthValue?: string | number | null,
  dayValue?: string | number | null,
) {
  const year = validNumber(yearValue);
  const month = validNumber(monthValue ?? null);
  const day = validNumber(dayValue ?? null);

  if (year && month && day) {
    return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
  }

  return year ? String(year) : "-";
}

function validBirthYear(value: number | null) {
  return Boolean(value && !Number.isNaN(value) && value >= 2400 && value <= currentBuddhistYear());
}

function compareBirthDate(a: ClubMember, b: ClubMember, direction: "asc" | "desc") {
  const aHasYear = validBirthYear(a.birth_year_be);
  const bHasYear = validBirthYear(b.birth_year_be);

  if (!aHasYear && !bHasYear) return 0;
  if (!aHasYear) return 1;
  if (!bHasYear) return -1;

  const aMonth = a.birth_month ?? (direction === "asc" ? 99 : -1);
  const bMonth = b.birth_month ?? (direction === "asc" ? 99 : -1);
  const aDay = a.birth_day ?? (direction === "asc" ? 99 : -1);
  const bDay = b.birth_day ?? (direction === "asc" ? 99 : -1);

  if (direction === "asc") {
    return a.birth_year_be! - b.birth_year_be! || aMonth - bMonth || aDay - bDay;
  }

  return b.birth_year_be! - a.birth_year_be! || bMonth - aMonth || bDay - aDay;
}

function compareMembers(a: ClubMember, b: ClubMember, sortBy: SortOption) {
  if (sortBy === "youngest") {
    return compareBirthDate(a, b, "desc") || fullName(a).localeCompare(fullName(b));
  }

  if (sortBy === "oldest" || sortBy === "birthDate") {
    return compareBirthDate(a, b, "asc") || fullName(a).localeCompare(fullName(b));
  }

  if (sortBy === "nickname") {
    return a.nickname.localeCompare(b.nickname);
  }

  if (sortBy === "shirtNo") {
    const left = a.shirt_number ?? Number.MAX_SAFE_INTEGER;
    const right = b.shirt_number ?? Number.MAX_SAFE_INTEGER;

    return left - right || fullName(a).localeCompare(fullName(b));
  }

  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function loadImageFromFile(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Photo image could not be loaded."));
    };
    image.src = objectUrl;
  });
}

async function compressMemberPhoto(file: File) {
  const image = await loadImageFromFile(file);
  const size = Math.min(image.naturalWidth, image.naturalHeight);
  const sourceX = Math.max(0, Math.round((image.naturalWidth - size) / 2));
  const sourceY = Math.max(0, Math.round((image.naturalHeight - size) / 2));
  const outputSize = Math.min(900, size);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Photo image could not be processed.");
  }

  canvas.width = outputSize;
  canvas.height = outputSize;
  context.drawImage(image, sourceX, sourceY, size, size, 0, 0, outputSize, outputSize);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/webp", 0.85);
  });

  if (!blob) {
    throw new Error("Photo image could not be compressed.");
  }

  const outputName = file.name.replace(/\.[^.]+$/, "") || "member-photo";

  return new File([blob], `${outputName}.webp`, { type: "image/webp" });
}

export default function AdminMembersPage() {
  const tr = useCopy();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState(false);
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [form, setForm] = useState<MemberForm>(emptyForm);
  const [photoSelection, setPhotoSelection] = useState<{ file: File; previewUrl: string } | null>(null);
  const photoFile = photoSelection?.file ?? null;
  const photoPreview = photoSelection?.previewUrl ?? "";
  const photoPreviewUrlRef = useRef<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("youngest");
  const [filters, setFilters] = useState<MemberFilters>({ membershipType: "all", clubRole: "all" });
  const [statusTab, setStatusTab] = useState<MemberStatusTab>("active");
  const [changingStatusId, setChangingStatusId] = useState<string | null>(null);
  const [ratings, setRatings] = useState<Record<string, MemberFootballRating>>({});
  const [ratingMember, setRatingMember] = useState<ClubMember | null>(null);
  const [ratingError, setRatingError] = useState("");
  const mutationInFlight = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => () => {
    if (photoPreviewUrlRef.current) URL.revokeObjectURL(photoPreviewUrlRef.current);
    photoPreviewUrlRef.current = null;
  }, []);

  function selectPhotoFile(file: File | null) {
    const selection = file ? { file, previewUrl: URL.createObjectURL(file) } : null;
    // Revoke here as well as on unmount, including selections batched before a render.
    if (photoPreviewUrlRef.current) URL.revokeObjectURL(photoPreviewUrlRef.current);
    photoPreviewUrlRef.current = selection?.previewUrl ?? null;
    setPhotoSelection(selection);
  }

  async function loadData() {
    setLoading(true);
    setError("");

    const result = await listMembers();

    if (!result.ok) {
      setMembers([]);
      setError(
        result.error
          ? `Could not load members: ${result.error}`
          : "Could not load members. Confirm the club_members table exists.",
      );
    } else {
      setMembers(result.members ?? []);
      try {
        const ratingResult = await listMemberFootballRatings((result.members ?? []).map((member) => member.id));
        setRatings(ratingResult.ok ? ratingResult.ratings : {});
        setRatingError(ratingResult.ok ? "" : ratingResult.error);
      } catch {
        setRatings({});
        setRatingError("โหลด Rating ไม่สำเร็จ กรุณาลองใหม่");
      }
    }

    setLoading(false);
  }

  function resetForm() {
    setForm(emptyForm);
    selectPhotoFile(null);
    setMessage("");
    setError("");
  }

  function scrollToEditForm() {
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      firstFieldRef.current?.focus({ preventScroll: true });
    }, 50);
  }

  function editMember(member: ClubMember) {
    setForm({
      id: member.id,
      firstName: member.first_name ?? "",
      lastName: member.last_name ?? "",
      nickname: member.nickname,
      membershipType: member.membership_type,
      clubRole: member.club_role,
      birthDay: member.birth_day ? String(member.birth_day) : "",
      birthMonth: member.birth_month ? String(member.birth_month) : "",
      birthYearBe: member.birth_year_be ? String(member.birth_year_be) : "",
      shirtNumber: member.shirt_number ? String(member.shirt_number) : "",
      lawyerLicenseNo: member.lawyer_license_no ?? "",
      phone: member.phone ?? "",
      photoUrl: member.photo_url ?? "",
      isActive: member.is_active,
      lineupEnabled: member.lineup_enabled,
    });
    selectPhotoFile(null);
    setMessage("");
    setError("");
    scrollToEditForm();
  }

  async function saveMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutationInFlight.current) return;
    const existing = members.find((member) => member.id === form.id);
    if (existing?.is_active && !form.isActive && !window.confirm(tr("ปิดใช้งาน {name} หรือไม่? ระบบจะเก็บข้อมูล รูป และการตั้งค่า Lineup Builder ไว้", {name:getMemberDisplayName(existing)}))) return;
    mutationInFlight.current = true;
    setSaving(true);
    setMessage("");
    setError("");

    try {
      let photoUrl = form.photoUrl.trim() || null;

      if (photoFile) {
        if (!allowedPhotoTypes.includes(photoFile.type)) {
          setError("Photo must be a png, jpg, jpeg, or webp image.");
          return;
        }

        if (photoFile.size > maxOriginalSize) {
          setError("Photo file must be 5MB or smaller before processing.");
          return;
        }

        let fileToUpload = photoFile;

        try {
          fileToUpload = await compressMemberPhoto(photoFile);
        } catch (compressionError) {
          console.error("admin member photo client compression failed", compressionError);
          setError("Photo could not be compressed. Please choose another image.");
          return;
        }

        if (fileToUpload.size > maxPhotoSize) {
          setError("Photo is still larger than 2MB after compression. Please choose a smaller image.");
          return;
        }

        const uploadData = new FormData();
        uploadData.append("file", fileToUpload);
        uploadData.append("nickname", form.nickname.trim());
        uploadData.append("memberId", form.id);

        const uploadResult = await uploadMemberPhoto(uploadData);

        if (!uploadResult.ok || !uploadResult.publicUrl) {
          console.error("admin member photo upload returned error", uploadResult);
          setError(uploadResult.error ?? "Photo upload failed.");
          return;
        }

        photoUrl = uploadResult.publicUrl;
      }

      const payload = {
        first_name: form.firstName.trim() || null,
        last_name: form.lastName.trim() || null,
        nickname: form.nickname.trim(),
        membership_type: form.membershipType,
        club_role: form.clubRole,
        birth_day: numberOrNull(form.birthDay),
        birth_month: numberOrNull(form.birthMonth),
        birth_year_be: numberOrNull(form.birthYearBe),
        shirt_number: numberOrNull(form.shirtNumber),
        lawyer_license_no: form.lawyerLicenseNo.trim() || null,
        phone: form.phone.trim() || null,
        photo_url: photoUrl,
        is_active: form.isActive,
        lineup_enabled: form.lineupEnabled,
      };
      const result = form.id ? await updateMember(form.id, payload) : await createMember(payload);

      if (!result.ok) {
        console.error("admin member save returned error", result);
        setError(result.error ?? "Could not save member.");
        return;
      }

      setMessage(form.id ? "Member updated." : "Member added.");
      setForm(emptyForm);
      selectPhotoFile(null);
      await loadData();
    } catch (saveError) {
      console.error("admin member save failed", saveError);
      setError("Could not save member. Please check the photo upload and try again.");
    } finally {
      mutationInFlight.current = false;
      setSaving(false);
    }
  }

  async function changeMemberStatus(member: ClubMember) {
    if (mutationInFlight.current) return;
    if (member.is_active && !window.confirm(tr("ปิดใช้งาน {name} หรือไม่? ระบบจะเก็บข้อมูล รูป และการตั้งค่า Lineup Builder ไว้", {name:getMemberDisplayName(member)}))) return;
    mutationInFlight.current = true;
    setChangingStatusId(member.id);
    setError("");
    setMessage("");
    try {
      const isActive = !member.is_active;
      const result = await setMemberActive(member.id, isActive);
      if (!result.ok) {
        setError(result.error ?? "Could not change member status.");
        return;
      }
      setForm((current) => current.id === member.id ? { ...current, isActive } : current);
      setMessage(isActive ? "Member reactivated." : "Member deactivated. Record and photo preserved.");
      await loadData();
    } catch {
      setError("Could not change member status. Please try again.");
    } finally {
      mutationInFlight.current = false;
      setChangingStatusId(null);
    }
  }

  async function removeCurrentPhoto() {
    if (!form.id || !form.photoUrl) {
      return;
    }

    const confirmed = window.confirm(tr("Remove this member photo?"));

    if (!confirmed) {
      return;
    }

    setRemovingPhoto(true);
    setMessage("");
    setError("");

    try {
      const result = await removeMemberPhoto(form.id);

      if (!result.ok) {
        console.error("admin member photo remove returned error", result);
        setError(result.error ?? "Could not remove photo.");
        return;
      }

      setForm((current) => ({ ...current, photoUrl: "" }));
      selectPhotoFile(null);
      setMessage("Photo removed.");
      await loadData();
    } catch (removeError) {
      console.error("admin member photo remove failed", removeError);
      setError("Could not remove photo. Please try again.");
    } finally {
      setRemovingPhoto(false);
    }
  }

  const listView = useMemo(() => getMemberListView(members, statusTab, filters), [members, statusTab, filters]);
  const sortedMembers = useMemo(
    () => [...listView.rows].sort((a, b) => compareMembers(a, b, sortBy)),
    [listView, sortBy],
  );

  return (
    <main className="min-h-screen overflow-x-auto bg-[#f6f2ea] text-[#061426]">
      <section className="bg-[radial-gradient(circle_at_top_right,rgba(216,173,69,0.16),transparent_34%),linear-gradient(135deg,#061426,#091f39)] px-4 py-12 text-white sm:px-6 lg:px-10">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
          <Link className="text-sm font-bold text-[#f4d58a] hover:text-white" href="/admin">
            {tr("Back to Admin")}
          </Link>
          <div>
            <p className="text-xs font-black uppercase tracking-[0.24em] text-[#d8ad45]">
              {tr("KSW Admin")}
            </p>
            <h1 className="mt-3 text-4xl font-black tracking-tight">{tr("Manage Members")}</h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
              {tr("Manage KSW club members shown on the public Team page.")}
            </p>
            <Link
              className="mt-5 inline-flex rounded-md border border-[#d8ad45]/50 bg-white/[0.03] px-4 py-2 text-sm font-black text-[#f4d58a] transition-colors hover:bg-[#d8ad45]/10"
              href="/admin/members/registration"
            >
              {tr("Member Registration")}
            </Link>
            <Link href="/admin/members/access" prefetch={false} className="ml-3 inline-block py-3 text-sm font-bold text-[#f4d58a] underline">{tr("สิทธิ์เข้าใช้งานสมาชิก")}</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:px-10">
        <form
          className="min-w-0 rounded-lg border border-[#d8ad45]/30 bg-white p-5 shadow-xl shadow-slate-900/10"
          onSubmit={saveMember}
          ref={formRef}
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <div className="mb-3 h-0.5 w-12 rounded-full bg-[#d8ad45]" />
              <h2 className="text-2xl font-black">{form.id ? tr("Edit Member") : tr("Add Member")}</h2>
            </div>
            {form.id ? (
              <button className="text-sm font-black text-[#9b1c1f]" disabled={saving || changingStatusId !== null} onClick={resetForm} type="button">
                {tr("Cancel")}
              </button>
            ) : null}
          </div>

          <fieldset className="grid min-w-0 gap-4" disabled={saving || changingStatusId !== null || removingPhoto}>
            <div className="grid gap-3 sm:grid-cols-2" aria-describedby="member-classification-help">
              <label className="grid gap-2 text-sm font-black">
                {tr("ประเภทสมาชิก")}
                <select
                  className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 px-3 py-2 focus-visible:outline-2 focus-visible:outline-[#d8ad45]"
                  onChange={(event) => setForm((current) => ({ ...current, membershipType: event.target.value as MembershipType }))}
                  value={form.membershipType}
                >
                  {membershipTypes.map((option) => <option key={option.value} value={option.value}>{tr(option.label)}</option>)}
                </select>
              </label>
              <label className="grid gap-2 text-sm font-black">
                {tr("บทบาทในสโมสร")}
                <select
                  className="min-h-11 w-full min-w-0 rounded-md border border-slate-200 px-3 py-2 focus-visible:outline-2 focus-visible:outline-[#d8ad45]"
                  onChange={(event) => setForm((current) => ({ ...current, clubRole: event.target.value as ClubRole }))}
                  value={form.clubRole}
                >
                  {clubRoles.map((option) => <option key={option.value} value={option.value}>{tr(option.label)}</option>)}
                </select>
              </label>
            </div>
            <p className="text-xs leading-5 text-slate-500" id="member-classification-help">
              {tr("สามัญ = ทนายความ · วิสามัญ = ผู้ร่วมกิจกรรม/สนับสนุนที่ไม่ใช่ทนายความ ทั้งสองประเภทมีบทบาทเป็นโค้ชหรือทีมงานได้")}
            </p>
            <label className="grid gap-2 text-sm font-black">
              {tr("First Name")}
              <input
                className="rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) => setForm((current) => ({ ...current, firstName: event.target.value }))}
                ref={firstFieldRef}
                value={form.firstName}
              />
            </label>

            <label className="grid gap-2 text-sm font-black">
              {tr("Last Name")}
              <input
                className="rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) => setForm((current) => ({ ...current, lastName: event.target.value }))}
                value={form.lastName}
              />
            </label>

            <label className="grid gap-2 text-sm font-black">
              {tr("Nickname")}
              <span className="text-xs font-semibold text-slate-500">
                {tr("กรอกเฉพาะชื่อเล่น ไม่ต้องใส่คำว่า ทนาย")}
              </span>
              <input
                className="rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) => setForm((current) => ({ ...current, nickname: event.target.value }))}
                required
                value={form.nickname}
              />
            </label>

            <div className="rounded-md border border-slate-200 bg-[#f8f3e7] px-3 py-2">
              <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                {tr("Public Display")}
              </p>
              <p className="mt-1 text-base font-black text-[#061426]">
                {getMemberDisplayName({ nickname: form.nickname, membership_type: form.membershipType })}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="grid gap-2 text-sm font-black">
                {tr("Birth Day")}
                <select
                  className="rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                  onChange={(event) => setForm((current) => ({ ...current, birthDay: event.target.value }))}
                  value={form.birthDay}
                >
                  <option value="">-</option>
                  {birthDays.map((day) => (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-2 text-sm font-black">
                {tr("Birth Month")}
                <select
                  className="rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                  onChange={(event) => setForm((current) => ({ ...current, birthMonth: event.target.value }))}
                  value={form.birthMonth}
                >
                  <option value="">-</option>
                  {birthMonths.map((month) => (
                    <option key={month.value} value={month.value}>
                      {tr(month.label)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-2 text-sm font-black">
                {tr("Birth Year (B.E.)")}
                <select
                  className="rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                  onChange={(event) => setForm((current) => ({ ...current, birthYearBe: event.target.value }))}
                  value={form.birthYearBe}
                >
                  <option value="">-</option>
                  {birthYearsBe.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-slate-200 bg-[#f8f3e7] px-3 py-2">
                <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                  {tr("Exact Age")}
                </p>
                <p className="mt-1 text-base font-black text-[#061426]">
                  {calculatedAge(form.birthYearBe, form.birthMonth, form.birthDay)}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-[#f8f3e7] px-3 py-2">
                <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                  {tr("Display Age")}
                </p>
                <p className="mt-1 text-base font-black text-[#061426]">
                  {displayAge(form.birthYearBe)}
                </p>
              </div>
            </div>

            <label className="grid gap-2 text-sm font-black">
              {tr("Shirt Number")}
              <input
                className="rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                inputMode="numeric"
                onChange={(event) => setForm((current) => ({ ...current, shirtNumber: event.target.value }))}
                type="number"
                value={form.shirtNumber}
              />
            </label>

            <label className="grid gap-2 text-sm font-black">
              {tr("Lawyer License No. (optional)")}
              <input
                className="rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) => setForm((current) => ({ ...current, lawyerLicenseNo: event.target.value }))}
                value={form.lawyerLicenseNo}
              />
            </label>

            <label className="grid gap-2 text-sm font-black">
              {tr("Phone")}
              <input
                className="rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
                value={form.phone}
              />
            </label>

            <label className="grid gap-2 text-sm font-black">
              {tr("Upload Photo")}
              <span className="text-xs font-semibold text-slate-500">
                {tr("รองรับ JPG, JPEG, PNG, WEBP และระบบจะย่อขนาดรูปอัตโนมัติก่อนอัปโหลด")}
              </span>
              <input
                accept="image/png,image/jpeg,image/jpg,image/webp"
                className="rounded-md border border-dashed border-[#d8ad45]/50 bg-[#f8f3e7] px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-[#061426] file:px-3 file:py-2 file:text-xs file:font-black file:text-[#f4d58a]"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;

                  if (!file) {
                    selectPhotoFile(null);
                    return;
                  }

                  if (!allowedPhotoTypes.includes(file.type)) {
                    setError("Photo must be a png, jpg, jpeg, or webp image.");
                    selectPhotoFile(null);
                    return;
                  }

                  if (file.size > maxOriginalSize) {
                    setError("Photo file must be 5MB or smaller before processing.");
                    selectPhotoFile(null);
                    return;
                  }

                  setError("");
                  selectPhotoFile(file);
                }}
                type="file"
              />
            </label>

            {photoPreview || form.photoUrl ? (
              <div className="rounded-md border border-slate-200 bg-[#f8f3e7] p-3">
                <p className="mb-2 text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                  {photoPreview ? tr("Replacement Photo Preview") : tr("Current Photo")}
                </p>
                <div className="flex flex-wrap items-end gap-4">
                  <div className="flex size-28 items-center justify-center overflow-hidden rounded-full border-2 border-[#d8ad45] bg-white">
                    <img
                      alt={tr("Member photo preview")}
                      className="h-full w-full object-cover object-center"
                      src={photoPreview || form.photoUrl}
                    />
                  </div>
                  {form.id && form.photoUrl ? (
                    <button
                      className="rounded-md border border-[#9b1c1f]/35 px-3 py-2 text-xs font-black text-[#9b1c1f] hover:bg-[#9b1c1f]/10 disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={removingPhoto}
                      onClick={() => void removeCurrentPhoto()}
                      type="button"
                    >
                      {removingPhoto ? tr("Removing...") : tr("Remove Photo")}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            <label className="flex items-center gap-3 rounded-md border border-slate-200 px-3 py-3 text-sm font-black">
              <input
                checked={form.isActive}
                className="size-4 accent-[#d8ad45]"
                onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))}
                type="checkbox"
              />
              {tr("Active")}
            </label>

            <label className="flex items-center gap-3 rounded-md border border-slate-200 px-3 py-3 text-sm font-black">
              <input
                checked={form.lineupEnabled}
                className="size-4 accent-[#d8ad45]"
                onChange={(event) => setForm((current) => ({ ...current, lineupEnabled: event.target.checked }))}
                type="checkbox"
              />
              {tr("Available for Lineup Builder")}
            </label>

            {error ? (
              <p role="alert" className="rounded-md border border-[#9b1c1f]/25 bg-[#9b1c1f]/10 px-3 py-2 text-sm font-bold text-[#9b1c1f]">
                {tr(error)}
              </p>
            ) : null}
            {message ? (
              <p role="status" className="rounded-md border border-emerald-700/20 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">
                {tr(message)}
              </p>
            ) : null}

            <button
              className="rounded-md bg-gradient-to-r from-[#d8ad45] to-[#f4d58a] px-5 py-3 text-sm font-black text-[#061426] shadow-lg shadow-[#d8ad45]/20 transition-transform hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={saving}
              type="submit"
            >
              {saving ? tr("Saving...") : form.id ? tr("Update Member") : tr("Add Member")}
            </button>
          </fieldset>
        </form>

        <div className="min-w-0 rounded-lg border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
          <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-3 h-0.5 w-12 rounded-full bg-[#d8ad45]" />
              <h2 className="text-2xl font-black">{tr("รายชื่อ KSW")}</h2>
              <p aria-live="polite" className="mt-1 text-sm font-bold text-slate-500">{loading ? tr("กำลังโหลดรายชื่อ...") : filters.membershipType !== "all" || filters.clubRole !== "all" ? tr(statusTab === "active" ? "แสดง {shown} จาก {total} คน" : "แสดง {shown} จาก {total} รายการ", {shown:listView.rows.length,total:listView.baseCount}) : tr(statusTab === "active" ? "สมาชิกปัจจุบัน {count} คน" : "รายชื่อที่ไม่ใช้งาน {count} รายการ",{count:listView.baseCount})}</p>
            </div>
            <label className="grid gap-2 text-sm font-black text-[#061426] sm:min-w-[220px]">
              {tr("Sort By")}
              <select
                className="rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#d8ad45] focus:ring-2 focus:ring-[#d8ad45]/20"
                onChange={(event) => setSortBy(event.target.value as SortOption)}
                value={sortBy}
              >
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {tr(option.label)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div aria-label={tr("สถานะรายชื่อ KSW")} className="grid grid-cols-2 gap-2 border-b border-slate-200 p-4 sm:p-5" role="tablist">
            {memberStatusTabs.map((tab, index) => (
              <button
                aria-controls="member-list-panel"
                aria-selected={statusTab === tab.value}
                className={`inline-flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-2 rounded-md border px-3 py-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d8ad45] ${statusTab === tab.value ? "border-[#061426] bg-[#061426] text-[#f4d58a]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
                id={`member-tab-${tab.value}`}
                key={tab.value}
                onClick={() => setStatusTab(tab.value)}
                onKeyDown={(event) => {
                  const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? memberStatusTabs.length - 1
                    : event.key === "ArrowRight" ? (index + 1) % memberStatusTabs.length
                    : event.key === "ArrowLeft" ? (index + memberStatusTabs.length - 1) % memberStatusTabs.length : null;
                  if (nextIndex === null) return;
                  event.preventDefault();
                  const next = memberStatusTabs[nextIndex];
                  setStatusTab(next.value);
                  document.getElementById(`member-tab-${next.value}`)?.focus();
                }}
                role="tab"
                tabIndex={statusTab === tab.value ? 0 : -1}
                type="button"
              >
                <span>{tr(tab.label)}</span>
                <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-xs tabular-nums">{loading ? "..." : listView.counts[tab.value]}</span>
              </button>
            ))}
          </div>

          <div className="grid gap-3 border-b border-slate-200 p-5 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-bold">
              {tr("ประเภทสมาชิก")}
              <select className="min-h-11 min-w-0 rounded-md border border-slate-200 px-3 py-2 focus-visible:outline-2 focus-visible:outline-[#d8ad45]" value={filters.membershipType} onChange={(event) => setFilters((current) => ({ ...current, membershipType: event.target.value as MemberFilters["membershipType"] }))}>
                <option value="all">{tr("ทุกประเภท")}</option>
                {membershipTypes.map((option) => <option key={option.value} value={option.value}>{tr(option.label)}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-bold">
              {tr("บทบาทในสโมสร")}
              <select className="min-h-11 min-w-0 rounded-md border border-slate-200 px-3 py-2 focus-visible:outline-2 focus-visible:outline-[#d8ad45]" value={filters.clubRole} onChange={(event) => setFilters((current) => ({ ...current, clubRole: event.target.value as MemberFilters["clubRole"] }))}>
                <option value="all">{tr("ทุกบทบาท")}</option>
                {clubRoles.map((option) => <option key={option.value} value={option.value}>{tr(option.label)}</option>)}
              </select>
            </label>
          </div>

          <div aria-labelledby={`member-tab-${statusTab}`} id="member-list-panel" role="tabpanel" tabIndex={0} className="min-w-0 focus-visible:outline-2 focus-visible:outline-[#d8ad45]">
          {ratingError ? <div role="alert" className="flex flex-wrap items-center gap-3 p-5 text-sm text-red-700"><p>{ratingError}</p><button type="button" disabled={loading} onClick={() => void loadData()} className="min-h-11 rounded-md border border-slate-300 px-3 font-bold focus-visible:outline-2 focus-visible:outline-[#d8ad45] disabled:opacity-50">{tr("โหลด Rating ใหม่")}</button></div> : null}
          {loading ? (
            <p className="p-5 text-sm font-bold text-slate-600">{tr("Loading members...")}</p>
          ) : sortedMembers.length ? (
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[1560px] border-collapse text-left text-sm">
                <thead className="bg-[#061426] text-xs uppercase tracking-[0.14em] text-[#f4d58a]">
                  <tr>
                    <th className="px-4 py-3">{tr("Photo")}</th>
                    <th className="min-w-[220px] px-4 py-3">{tr("Full Name")}</th>
                    <th className="px-4 py-3">{tr("Nickname")}</th>
                    <th className="px-4 py-3">{tr("Public Display")}</th>
                    <th className="px-4 py-3">{tr("Birth Date (B.E.)")}</th>
                    <th className="min-w-[110px] border-l border-[#d8ad45]/20 px-4 py-3 text-center">
                      {tr("Exact Age")}
                    </th>
                    <th className="min-w-[120px] border-l border-[#d8ad45]/20 px-4 py-3 text-center">
                      {tr("Display Age")}
                    </th>
                    <th className="min-w-[100px] border-l border-[#d8ad45]/20 px-4 py-3 text-center">
                      {tr("Shirt No.")}
                    </th>
                    <th className="px-4 py-3">{tr("License No.")}</th>
                    <th className="px-4 py-3">{tr("Phone")}</th>
                    <th className="px-4 py-3">{tr("Status")}</th>
                    <th className="px-4 py-3">{tr("Lineup")}</th>
                    <th className="px-4 py-3 text-right">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedMembers.map((member) => (
                    <tr className="border-b border-slate-100 last:border-b-0" key={member.id}>
                      <td className="px-4 py-3">
                        <button type="button" aria-label={`Football Rating ${getMemberDisplayName(member)}`} aria-haspopup="dialog" disabled={Boolean(ratingError)} onClick={() => setRatingMember(member)} className="flex size-14 items-center justify-center overflow-hidden rounded-full border border-[#d8ad45]/60 bg-[#f8f3e7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b1c1f] disabled:opacity-50">
                          {member.photo_url ? (
                            <img
                              alt={getMemberDisplayName(member)}
                              className="h-full w-full object-cover object-center"
                              src={member.photo_url}
                            />
                          ) : (
                            <span className="text-xs font-black text-[#061426]">KSW</span>
                          )}
                        </button>
                      </td>
                      <td className="min-w-[220px] whitespace-nowrap px-4 py-3 font-black">
                        {fullName(member)}
                      </td>
                      <td className="px-4 py-3 font-black">{member.nickname}</td>
                      <td className="px-4 py-3 font-black text-[#061426]">
                        {getMemberDisplayName(member)}
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span className="whitespace-nowrap rounded-md bg-amber-50 px-2 py-1 text-xs font-bold text-amber-900">{tr(membershipTypeLabel(member.membership_type))}</span>
                          <span className="whitespace-nowrap rounded-md bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">{tr(clubRoleLabel(member.club_role))}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {birthDateDisplay(member.birth_year_be, member.birth_month, member.birth_day)}
                      </td>
                      <td className="min-w-[110px] border-l border-slate-200 px-4 py-3 text-center text-slate-600">
                        {calculatedAge(member.birth_year_be, member.birth_month, member.birth_day)}
                      </td>
                      <td className="min-w-[120px] border-l border-slate-200 px-4 py-3 text-center text-slate-600">
                        {displayAge(member.birth_year_be)}
                      </td>
                      <td className="min-w-[100px] border-l border-slate-200 px-4 py-3 text-center font-bold text-slate-600">
                        {shirtNumberDisplay(member.shirt_number)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{member.lawyer_license_no ?? "-"}</td>
                      <td className="px-4 py-3 text-slate-600">{member.phone ?? "-"}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-black ${
                            member.is_active
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {member.is_active ? tr("Active") : tr("Inactive")}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-black ${
                            member.lineup_enabled
                              ? "bg-[#fff8e3] text-[#061426]"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {member.lineup_enabled ? tr("Available") : tr("Hidden")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#d8ad45]/50 px-3 py-2 text-xs font-black text-[#061426] hover:bg-[#fff8e3] focus-visible:outline-2 focus-visible:outline-[#d8ad45] disabled:opacity-50"
                            disabled={saving || changingStatusId !== null || removingPhoto}
                            onClick={() => editMember(member)}
                            type="button"
                          >
                            <Pencil aria-hidden="true" className="size-4" />{tr("Edit")}
                          </button>
                          <button
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs font-black text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#d8ad45] disabled:opacity-50"
                            disabled={saving || changingStatusId !== null || removingPhoto || loading}
                            onClick={() => void changeMemberStatus(member)}
                            type="button"
                          >
                            {member.is_active ? <UserMinus aria-hidden="true" className="size-4" /> : <UserCheck aria-hidden="true" className="size-4" />}
                            {changingStatusId === member.id ? tr("Saving...") : member.is_active ? tr("Deactivate") : tr("Reactivate")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p-5 text-sm font-bold text-slate-600">
              {tr(statusTab === "active" ? "ไม่พบสมาชิกปัจจุบันตามตัวกรองที่เลือก" : "ไม่พบรายชื่อที่ไม่ใช้งานตามตัวกรองที่เลือก")}
            </p>
          )}
          </div>
        </div>
      </section>
      {ratingMember ? <AdminMemberRatingModal key={ratingMember.id} member={ratingMember} initialRating={ratings[ratingMember.id] ?? null} onClose={() => setRatingMember(null)} onSaved={(rating) => setRatings((current) => {
        const next = { ...current };
        if (rating) next[ratingMember.id] = rating;
        else delete next[ratingMember.id];
        return next;
      })} /> : null}
    </main>
  );
}
