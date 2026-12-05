import Link from "next/link";
import { currentMemberAccess, memberAccessEnabled } from "@/lib/member-access";
import { memberSignIn, memberLogout } from "./actions";
import { MemberMenuSync } from "./menu-sync";

export const dynamic = "force-dynamic";
export const metadata = { title: "บัญชีสมาชิก | KSW L.C.", robots: { index:false, follow:false } };
const button = "min-h-11 rounded-md bg-[#102c46] px-5 py-2 font-bold text-white";
const input = "mt-1 block min-h-11 w-full rounded-md border border-slate-400 px-3";
export default async function MemberPage({searchParams}:{searchParams:Promise<{step?:string}>}) {
  if (!memberAccessEnabled()) return <main lang="th" className="mx-auto p-8">ยังไม่เปิดระบบเข้าสู่ระบบสมาชิก</main>;
  const access = await currentMemberAccess(), {step} = await searchParams;
  const code = step === "code" || step === "retry";
  return <main lang="th" className="mx-auto w-full max-w-lg flex-1 px-5 py-12 text-slate-900">
    <MemberMenuSync signedIn={!!access} finance={access?.finance === true}/>
    <h1 className="mb-5 text-2xl font-bold">{access ? "บัญชีสมาชิก" : "เข้าสู่ระบบสมาชิก"}</h1>
    {step === "logout-error" && <p role="alert">ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง</p>}
    {access ? <div className="grid gap-5">
      {access.finance ? <Link href="/club-finance" prefetch={false} className="underline">เปิด Club Finance</Link> :
        <p>บัญชีนี้ยังไม่มีสิทธิ์อ่านข้อมูลการเงิน</p>}
      <form action={memberLogout}><button className={button}>ออกจากบัญชีสมาชิก</button></form>
    </div> : <form action={memberSignIn} className="grid gap-4">
      {code && <p role="status">{step === "code" ? "หากบัญชีมีสิทธิ์ ระบบจะส่งรหัสไปยังอีเมลที่ระบุ" : "ไม่สามารถยืนยันรหัสได้ กรุณาตรวจอีเมลและรหัส หรือลองใหม่ภายหลัง"}</p>}
      <label>อีเมลที่ลงทะเบียน<input className={input} name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      {code && <label>รหัสจากอีเมล<input className={input} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" required /></label>}
      <button className={button} name="operation" value={code?"verify":"send"}>{code?"ยืนยันรหัส":"รับรหัสทางอีเมล"}</button>
      {code && <Link href="/member" prefetch={false} className="underline">ขอรหัสใหม่</Link>}
    </form>}
  </main>;
}
