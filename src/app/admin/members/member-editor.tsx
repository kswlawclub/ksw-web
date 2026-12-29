import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { Camera, Save, X } from "lucide-react";
import { useCopy } from "@/i18n/admin-client";
import { uppercaseJerseyName, clubRoles, defaultMemberClassification, getMemberDisplayName, membershipTypes, type ClubMember, type ClubRole, type MembershipType, type MemberPayload } from "@/lib/club-members";
import { createMember, removeMemberPhoto, updateMember, uploadMemberPhoto } from "./actions";
import type { RegisterMember } from "./lineup-actions";
import { LineupSwitch, type LineupControl } from "./lineup-switch";
import { LoginEmail, MemberAges, MemberChip, useMemberDetail } from "./member-presentation";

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
const birthYearsBe = Array.from({ length: 2545 - 2508 + 1 }, (_, index) => 2545 - index);
function numberOrNull(value: string) {
  return value.trim() === "" ? null : Number(value);
}

function loadImageFromFile(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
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

function initialForm(member: ClubMember | null): MemberForm {
  if (!member) return emptyForm;
  return {
      id: member.id,
      firstName: member.first_name ?? "",
      lastName: member.last_name ?? "",
      nickname: member.nickname,
      membershipType: member.membership_type,
      clubRole: member.club_role,
      birthDay: member.birth_day ? String(member.birth_day) : "",
      birthMonth: member.birth_month ? String(member.birth_month) : "",
      birthYearBe: member.birth_year_be ? String(member.birth_year_be) : "",
      shirtNumber: member.shirt_number?.toString() ?? "",
      lawyerLicenseNo: member.lawyer_license_no ?? "",
      phone: member.phone ?? "",
      photoUrl: member.photo_url ?? "",
      isActive: member.is_active,
      lineupEnabled: member.lineup_enabled,
  };
}
export function MemberEditor({member, onClose, onSaved, onRemoved, asOf, lineupControl, lineupError}: {
  lineupControl: LineupControl; lineupError: string;
  member: RegisterMember | null; onClose: () => void; onSaved: (payload: MemberPayload) => Promise<void>; onRemoved: () => void; asOf:Date;
}) {
  const tr = useCopy();
  const detail=useMemberDetail(member?.id);
  const [draft,setDraft]=useState<Partial<Record<"contact_email"|"jersey_name",string>>>({});
  const privateChanges=Object.fromEntries(Object.entries(draft).filter(([key,value])=>
    (!member || detail?.fields) && value.trim()!==(detail?.fields?.[key as keyof typeof draft]??"")));
  const privateInput=(key:"contact_email"|"jersey_name",label:string)=><label>{tr(label)}
    <input name={key} type={key==="contact_email"?"email":"text"} autoComplete="off"
      disabled={!!member&&!detail?.fields} value={draft[key]??detail?.fields?.[key]??""}
      onChange={event=>{
        const input=event.currentTarget, raw=input.value;
        const value=key==="jersey_name"?uppercaseJerseyName(raw):raw;
        if(value!==raw) {
          const caret=uppercaseJerseyName(raw.slice(0,input.selectionStart??raw.length)).length;
          input.value=value;input.setSelectionRange(caret,caret);
        }
        setDraft(current=>({...current,[key]:value}));
      }}/>
    {member&&!detail?.fields&&<small>{tr(detail?"mr.unavailable":"mr.loading")}</small>}</label>;
  const [initial, setInitial] = useState(() => initialForm(member));
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false), [removingPhoto, setRemovingPhoto] = useState(false);
  const [error, setError] = useState(""), [message, setMessage] = useState("");
  const mutationInFlight = useRef(false), dialog = useRef<HTMLDialogElement>(null), nickname = useRef<HTMLInputElement>(null);
  const [photoSelection, setPhotoSelection] = useState<{ file: File; previewUrl: string } | null>(null);
  const uploaded = useRef<{file:File;url:string}|null>(null);
  const photoFile = photoSelection?.file ?? null;
  const photoPreview = photoSelection?.previewUrl ?? "";
  const photoPreviewUrlRef = useRef<string | null>(null);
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

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    nickname.current?.focus({preventScroll:true});
    return () => node.close();
  }, []);
  const profileChanged = !!photoFile || !!Object.keys(privateChanges).length || JSON.stringify(form) !== JSON.stringify(initial);
  const unavailable = lineupError === "mr.poolUnavailable";
  function cancel() {
    if (mutationInFlight.current || lineupControl.pending) return;
    if (profileChanged && !window.confirm(tr("mc.discard"))) return;
    onClose();
  }
  function set<K extends keyof MemberForm>(field: K, value: MemberForm[K]) {
    setForm(current => ({...current,[field]:value}));
  }
  async function saveMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutationInFlight.current || lineupControl.pending || unavailable) return;
    if (member && !profileChanged) { onClose(); return; }
    if (!form.nickname.trim()) { setError("Nickname is required."); nickname.current?.focus(); return; }
    const existing = member;
    if (existing?.is_active && !form.isActive && !window.confirm(tr("ปิดใช้งาน {name} หรือไม่? ระบบจะเก็บข้อมูล รูป และการตั้งค่า Lineup Builder ไว้", {name:getMemberDisplayName(existing)}))) return;
    mutationInFlight.current = true;
    setSaving(true);
    setMessage("");
    setError("");

    try {
      let photoUrl = form.photoUrl.trim() || null;

      if (photoFile && uploaded.current?.file === photoFile) {
        photoUrl = uploaded.current.url;
      } else if (photoFile) {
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
        uploaded.current = {file:photoFile, url:photoUrl};
      }

      const payload = {
        ...privateChanges,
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
        lineup_enabled: member?.lineup_enabled ?? form.lineupEnabled,
      };
      const result = form.id ? await updateMember(form.id, payload) : await createMember(payload);

      if (!result.ok) {
        console.error("admin member save returned error", result);
        setError(result.error ?? "Could not save member.");
        const fields = {contact_email:"contact_email",jersey_name:"jersey_name",nickname:"nickname",birth_day:"birthDay",birth_month:"birthMonth",birth_year_be:"birthYearBe",shirt_number:"shirtNumber",lawyer_license_no:"lawyerLicenseNo",phone:"phone",membership_type:"membershipType",club_role:"clubRole"} as const;
        const entry=Object.entries(fields).find(([field])=>result.error?.includes(field));
        const input=entry && dialog.current?.querySelector<HTMLElement>(`[name="${entry[1]}"]`);
        if(input) {const group=input.closest("details");if(group) group.open=true;input.focus();}
        return;
      }

      await onSaved(payload);
    } catch (saveError) {
      console.error("admin member save failed", saveError);
      setError("Could not save member. Please check the photo upload and try again.");
    } finally {
      mutationInFlight.current = false;
      setSaving(false);
    }
  }

  async function removeCurrentPhoto() {
    if (mutationInFlight.current || lineupControl.pending || unavailable || !form.id || !form.photoUrl) {
      return;
    }

    const confirmed = window.confirm(tr("mr.removeNow"));

    if (!confirmed) {
      return;
    }

    mutationInFlight.current = true;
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
      setInitial(current => ({...current,photoUrl:""}));
      onRemoved();
    } catch (removeError) {
      console.error("admin member photo remove failed", removeError);
      setError("Could not remove photo. Please try again.");
    } finally {
      mutationInFlight.current = false;
      setRemovingPhoto(false);
    }
  }


  const pending = saving || removingPhoto || !!lineupControl.pending;
  const input = (key: "firstName"|"lastName"|"phone"|"lawyerLicenseNo"|"shirtNumber", label: string, type="text") =>
    <label>{tr(label)}<input name={key} type={type}
      {...(type==="number" ? {defaultValue:initial[key]} : {value:form[key]})}
      onChange={e=>set(key,e.target.value)}/></label>;
  return <dialog ref={dialog} className="mr-dialog" aria-labelledby="mr-edit-title" onCancel={e=>{e.preventDefault();cancel();}}>
    <form onSubmit={saveMember} onInvalidCapture={e=>{
      const field=e.target as HTMLInputElement;
      const group=field.closest("details"); if(group) group.open=true;
      field.focus();
    }}>
      <header className="mr-dialog-head"><h2 id="mr-edit-title">{tr(form.id?"Edit Member":"Add Member")}</h2><button type="button" disabled={pending} aria-label={tr("Close")} onClick={cancel}><X/></button></header>
      <div className="mr-body"><fieldset className="mr-edit-fields" disabled={saving || removingPhoto || unavailable}>
        <div className="mr-upload">
          <span className="mr-avatar">{photoPreview||form.photoUrl ? <Image unoptimized width={72} height={72} alt={tr("Member photo preview")} src={photoPreview||form.photoUrl}/> : <Camera/>}</span>
          <div><label className="mr-file">{tr("Upload Photo")}<input type="file" accept={allowedPhotoTypes.join(",")} onChange={e=>{
            const file=e.target.files?.[0]; if(!file) return;
            if(!allowedPhotoTypes.includes(file.type) || file.size>maxOriginalSize) {
              setError(!allowedPhotoTypes.includes(file.type)?"Photo must be a png, jpg, jpeg, or webp image.":"Photo file must be 5MB or smaller before processing.");
              e.target.value=""; selectPhotoFile(null); return;
            }
            setError("");selectPhotoFile(file);
          }}/></label><small>{photoFile?.name || "JPG, PNG, WebP · 5 MB"}</small></div>
          {form.id && form.photoUrl && <button className="mr-remove" type="button" onClick={removeCurrentPhoto}>{tr("Remove Photo")}</button>}
        </div>
        <label>{tr("Nickname")}<input name="nickname" title={tr("กรอกเฉพาะชื่อเล่น ไม่ต้องใส่คำว่า ทนาย")} required ref={nickname} value={form.nickname} onChange={e=>set("nickname",e.target.value)}/></label>
        <div className="mr-fields">{input("firstName","First Name")}{input("lastName","Last Name")}</div>
        <div className="mr-public"><span>{tr("Public Display")}</span> <strong>{form.nickname.trim() ? getMemberDisplayName({nickname:form.nickname,membership_type:form.membershipType}):"–"}</strong></div>
        <details><summary>{tr("mr.class")} <MemberChip tone={form.membershipType}/> <MemberChip tone={form.clubRole}/></summary><div className="mr-fields">
          <label>{tr("ประเภทสมาชิก")}<select name="membershipType" value={form.membershipType} onChange={e=>set("membershipType",e.target.value as MembershipType)}>{membershipTypes.map(o=><option key={o.value} value={o.value}>{tr(o.label)}</option>)}</select></label>
          <label>{tr("บทบาทในสโมสร")}<select name="clubRole" value={form.clubRole} onChange={e=>set("clubRole",e.target.value as ClubRole)}>{clubRoles.map(o=><option key={o.value} value={o.value}>{tr(o.label)}</option>)}</select></label>
        </div><small>{tr("สามัญ = ทนายความ · วิสามัญ = ผู้ร่วมกิจกรรม/สนับสนุนที่ไม่ใช่ทนายความ ทั้งสองประเภทมีบทบาทเป็นโค้ชหรือทีมงานได้")}</small></details>
        <details><summary>{tr("mr.football")}</summary><div className="mr-dates">
          <label>{tr("Birth Day")}<select name="birthDay" value={form.birthDay} onChange={e=>set("birthDay",e.target.value)}><option value="">–</option>{birthDays.map(v=><option key={v}>{v}</option>)}</select></label>
          <label>{tr("Birth Month")}<select name="birthMonth" value={form.birthMonth} onChange={e=>set("birthMonth",e.target.value)}><option value="">–</option>{birthMonths.map(v=><option value={v.value} key={v.value}>{tr(v.label)}</option>)}</select></label>
          <label>{tr("Birth Year (B.E.)")}<select name="birthYearBe" value={form.birthYearBe} onChange={e=>set("birthYearBe",e.target.value)}><option value="">–</option>{(form.birthYearBe&&!birthYearsBe.includes(Number(form.birthYearBe))?[Number(form.birthYearBe),...birthYearsBe]:birthYearsBe).map(v=><option key={v}>{v}</option>)}</select></label>
        </div><MemberAges asOf={asOf} year={form.birthYearBe} month={form.birthMonth} day={form.birthDay}/>
          <div className="mr-fields">{input("shirtNumber","Shirt Number","number")}{privateInput("jersey_name","mr.jersey")}</div>
          {!member ? <label className="mr-check"><input type="checkbox" checked={form.lineupEnabled} onChange={e=>set("lineupEnabled",e.target.checked)}/>{tr("mr.pool")} <MemberChip tone={form.lineupEnabled?"on":"off"}/></label>
            : member.is_active ? <div className="mr-edit-pool">
              <LineupSwitch member={member} control={lineupControl}/>
              <small>{tr("mr.poolInstant")}</small>
            </div> : <div className="mr-check">{tr("mr.poolStored")} <MemberChip tone={member.lineup_enabled?"on":"off"}/></div>}
        </details>
        <details><summary>{tr("mr.contact")}</summary><div className="mr-fields">{input("phone","Phone","tel")}{input("lawyerLicenseNo","Lawyer License No. (optional)")}{privateInput("contact_email","mr.contactEmail")}
          {member&&<div className="mr-readonly"><strong>{tr("mr.loginEmail")}</strong><br/><LoginEmail detail={detail}/></div>}</div></details>
        <details><summary>{tr("mr.status")} <MemberChip tone={form.isActive?"active":"inactive"}/></summary><label className="mr-check"><input type="checkbox" checked={form.isActive} onChange={e=>set("isActive",e.target.checked)}/>{tr("Active")}</label></details>
      </fieldset></div>
      <footer>{lineupError&&<p role="alert" className="mr-error">{tr(lineupError)}</p>}{error&&<p role="alert" className="mr-error">{tr(error)}</p>}{message&&<p role="status">{tr(message)}</p>}
        <div><button type="button" disabled={pending} onClick={cancel}>{tr("Cancel")}</button><button className="mc-primary" disabled={pending || unavailable} type="submit"><Save size={16}/>{tr(saving?"Saving...":"Save")}</button></div>
      </footer>
    </form></dialog>;
}
