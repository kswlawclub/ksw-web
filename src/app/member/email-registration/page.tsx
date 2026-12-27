import type { Metadata } from "next";
import { headers } from "next/headers";
import { Mail } from "lucide-react";
import { getMemberDisplayName, type MembershipType } from "@/lib/club-members";
import { shareOrigin } from "@/lib/competition-share";
import { intakePath } from "@/lib/email-intake";
import { getSupabase } from "@/lib/supabase";
import { intakeHost, intakeStatus } from "@/lib/email-intake-server";
import { EmailRegistration } from "./registration-form";

export const dynamic = "force-dynamic";

const title = "แจ้งอีเมลสมาชิก | KSW L.C.";
const description = "เลือกชื่อและกรอกอีเมลเพื่อขอสิทธิ์ใช้งานระบบสมาชิกชมรม";
const url = `${shareOrigin}${intakePath}`;
const image = {
  url: `${shareOrigin}/share/ksw-home-v1.jpg`,
  alt: "ตรา KSW L.C. และนักเตะชมรมทนายความคลองสามวาล้อมวงกันในสนาม",
};

export const metadata: Metadata = {
  title,
  description,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  alternates: { canonical: url },
  openGraph: {
    type: "website",
    siteName: "KSW L.C.",
    url,
    title,
    description,
    images: [{ ...image, type: "image/jpeg", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

async function roster() {
  try {
    const result = await getSupabase()?.from("club_members").select("id,nickname,membership_type")
      .eq("is_active", true).order("nickname").returns<{ id: string; nickname: string; membership_type: MembershipType }[]>();
    if (!result?.data || result.error) return null;
    const options = result.data.filter(m => m.nickname?.trim())
      .map(m => ({ id: m.id, name: getMemberDisplayName(m) }));
    // Never guess between indistinguishable names or disclose more profile fields.
    const counts = new Map<string, number>();
    for (const { name } of options) counts.set(name, (counts.get(name) ?? 0) + 1);
    return options.filter(o => counts.get(o.name) === 1);
  } catch { return null; }
}

export default async function RegistrationPage() {
  const host = intakeHost((await headers()).get("host"));
  const gate = host ? await intakeStatus() : null;
  const options = gate?.accepting ? await roster() : null;
  return <main lang="th" className="ksw-navigation-type mx-auto w-full max-w-lg flex-1 px-4 py-8 text-[#102c46] sm:px-6 sm:py-14">
    <header className="mb-6 border-b border-[#d6dce1] pb-5">
      <div className="mb-3 flex items-center gap-2 font-semibold text-[#845b18]">
        <Mail aria-hidden size={18}/> KSW L.C.
      </div>
      <h1 className="text-2xl font-bold sm:text-3xl">แจ้งอีเมลสมาชิก</h1>
    </header>
    {gate?.accepting && options?.length
      ? <EmailRegistration options={options} revision={gate.revision}/>
      : <p role="status">{gate?.accepting ? "ยังโหลดรายชื่อไม่ได้ โปรดติดต่อผู้ดูแลชมรม" : "ขณะนี้ปิดรับแจ้งอีเมลแล้ว หากต้องการความช่วยเหลือ โปรดติดต่อผู้ดูแลชมรม"}</p>}
  </main>;
}
