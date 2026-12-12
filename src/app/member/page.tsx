import Link from "next/link";
import { CheckCircle2, MailOpen, Timer } from "lucide-react";
import { currentMemberAccess, memberAccessEnabled } from "@/lib/member-access";
import { readMemberOtpFlow } from "@/lib/member-otp-flow";
import { memberSignIn, memberLogout } from "./actions";
import { MemberMenuSync } from "./menu-sync";
import { MemberAuthForm } from "./member-auth-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "บัญชีสมาชิก | KSW L.C.", robots: { index:false, follow:false } };
const input = "mt-1.5 block min-h-12 w-full min-w-0 rounded-md border border-slate-400 bg-white px-3 text-base font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#365977]";
const alert = "mb-4 rounded-md border-l-4 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-900";
export default async function MemberPage({searchParams}:{searchParams:Promise<{step?:string}>}) {
  if (!memberAccessEnabled()) return <main lang="th" className="mx-auto p-8">ยังไม่เปิดระบบเข้าสู่ระบบสมาชิก</main>;
  const access = await currentMemberAccess(), {step} = await searchParams;
  const flow = access ? null : await readMemberOtpFlow();
  return <main lang="th" className="mx-auto w-full min-w-0 max-w-md flex-1 px-5 py-8 text-slate-900 sm:py-14">
    <MemberMenuSync signedIn={!!access} finance={access?.finance === true}/>
    <header className="mb-5 border-b border-slate-200 pb-4">
      <span aria-hidden className="mb-3 block h-1 w-8 bg-[#b58938]" />
      <h1 className="text-2xl font-bold text-[#102c46] sm:text-3xl">{access ? "บัญชีสมาชิก" : "เข้าสู่ระบบสมาชิก"}</h1>
    </header>
    {step === "tactical" && <p role="status" className="mb-4 border-l-2 border-[#b58938] pl-3 text-sm">วางแผนการเล่นสงวนไว้สำหรับบัญชีที่เชื่อมกับสมาชิกปัจจุบันของชมรมและผู้ดูแลระบบ</p>}
    {step === "logout-error" && <p role="alert" className={alert}>ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง</p>}
    {flow && step === "retry" && <p role="alert" className={alert}>ไม่สามารถยืนยันรหัสได้ กรุณาตรวจรหัสแล้วลองอีกครั้ง หรือขอรหัสใหม่</p>}
    {!access && !flow && ["code","retry","expired"].includes(step ?? "") && <p role="status" className="mb-4 text-sm text-slate-700">คำขอรหัสเดิมหมดอายุหรือไม่พร้อมใช้งาน กรุณาเริ่มใหม่ด้วยอีเมลของคุณ</p>}
    <MemberAuthForm key={access ? "account" : flow?.id ?? "email"} action={access ? memberLogout : memberSignIn} operation={access ? "logout" : flow ? "verify" : "send"} logoutError={step === "logout-error"}>
      {access ? <>
        <p role="status" className="flex items-center gap-2 font-medium text-emerald-800"><CheckCircle2 size={18} aria-hidden />เข้าสู่ระบบแล้ว</p>
        {access.finance ? <Link href="/club-finance" prefetch={false} className="w-fit font-semibold text-[#294965] underline underline-offset-4">เปิด Club Finance</Link> :
          <p>บัญชีนี้ยังไม่มีสิทธิ์อ่านข้อมูลการเงิน</p>}
      </> : flow ? <>
          <input type="hidden" name="flow" value={flow.id} />
          <p className="text-sm text-slate-600">อีเมลที่ขอรับรหัส <bdi className="block font-semibold text-[#102c46] [overflow-wrap:anywhere]">{flow.email}</bdi></p>
          <div role="note" className="flex items-start gap-3 rounded-md border-l-4 border-[#b58938] bg-slate-50 p-3.5 text-sm leading-relaxed">
            <MailOpen aria-hidden className="mt-0.5 size-5 shrink-0 text-[#365977]" />
            <div><p>โปรดตรวจสอบอีเมลของคุณ หากยังไม่พบรหัส กรุณาตรวจสอบในกล่องจดหมายขยะ (Spam/Junk)</p>
              <p className="mt-2 flex items-center gap-1.5 font-semibold text-[#294965]"><Timer size={15} aria-hidden />รหัส OTP 6 หลัก มีอายุ 10 นาที</p>
            </div>
          </div>
          <label className="text-sm font-semibold">รหัสจากอีเมล<input className={input} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} autoFocus required /></label>
      </> : <label className="text-sm font-semibold">อีเมลที่ลงทะเบียน<input className={input} name="email" type="email" autoComplete="email" maxLength={254} required /></label>}
    </MemberAuthForm>
  </main>;
}
