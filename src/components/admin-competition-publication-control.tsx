"use client";

import { useCopy } from "@/i18n/admin-client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { seasonStatusLabel } from "@/lib/admin-competition-labels";
import { Eye, EyeOff } from "lucide-react";
import { setCompetitionPublication } from "@/app/admin/competitions/actions";
import { ActionButton, useActionFeedback } from "@/components/admin-action-feedback";

export function AdminCompetitionPublicationControl({ competitionId, initiallyPublished, seasonStatus }: { competitionId: string; initiallyPublished: boolean; seasonStatus: string }) {
  const tr = useCopy();
  const router = useRouter();
  const { runAction } = useActionFeedback();
  const [published, setPublished] = useState(initiallyPublished);
  const toggle = async () => {
    if (published && !window.confirm(tr("ต้องการซ่อนรายการนี้จากเว็บไซต์ใช่หรือไม่"))) return;
    const result = await runAction({ errorMessage: (value) => !value.ok ? value.error ?? "ไม่สามารถอัปเดตสถานะการเผยแพร่ได้" : null, id: `competition-publication:${competitionId}`, loadingMessage: published ? "กำลังซ่อน…" : "กำลังเผยแพร่…", successMessage: published ? "ซ่อนแล้ว" : "เผยแพร่แล้ว" }, () => setCompetitionPublication(competitionId, !published));
    if (!result?.ok) return;
    setPublished(!published);
    router.refresh();
  };
  const label = tr(published ? "ซ่อนจากเว็บไซต์" : "เผยแพร่สู่เว็บไซต์");
  return <div className="mc-state cc-publish">
    <span data-season={seasonStatus}>{tr(seasonStatusLabel(seasonStatus))}</span>
    <ActionButton actionId={`competition-publication:${competitionId}`} aria-label={label} title={label}
      data-published={published} loadingLabel={tr(published ? "กำลังซ่อน…" : "กำลังเผยแพร่…")}
      onClick={toggle} successLabel={tr(published ? "ซ่อนแล้ว" : "เผยแพร่แล้ว")} type="button">
      {published ? <Eye size={16}/> : <EyeOff size={16}/>}
      {tr(published ? "Published" : "Hidden")}
    </ActionButton>
  </div>;
}
