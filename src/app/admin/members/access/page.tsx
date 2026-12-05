import { requireAdminSession } from "@/lib/admin-server-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { changeAccess, provisionAccess, recoverAccess } from "./actions";
import { memberAccessEnabled } from "@/lib/member-access";

export const dynamic = "force-dynamic";
export const metadata = {title:"สิทธิ์เข้าใช้งานสมาชิก", robots:{index:false,follow:false}};
const control = "min-h-11 max-w-full rounded border border-slate-400 bg-white px-3";
const button = "min-h-11 rounded bg-[#102c46] px-4 font-semibold text-white";
type Grant = {id:string;revision:string;member_id:string|null;email:string;status:string;login_enabled:boolean;finance_read:boolean};
export default async function AccessPage({searchParams}:{searchParams:Promise<{status?:string}>}) {
  await requireAdminSession();
  if (!memberAccessEnabled()) return <main className="mx-auto p-8" lang="th">ยังไม่เปิดระบบสิทธิ์เข้าใช้งานสมาชิก</main>;
  const db = getSupabaseAdmin();
  const [members, grants] = await Promise.all([
    db?.from("club_members").select("id,nickname,is_active").order("nickname"),
    db?.rpc("club_access_admin_list").returns<Grant[]>(),
  ]);
  const {status} = await searchParams;
  const rows=Array.isArray(grants?.data)?grants.data:null;
  return <main lang="th" className="mx-auto grid w-full max-w-4xl gap-5 px-5 py-10 text-slate-900">
    <h1 className="text-2xl font-bold">สิทธิ์เข้าใช้งานสมาชิก</h1>
    {status && <p role="status">{status==="saved"?"บันทึกสิทธิ์แล้ว":"บันทึกไม่ได้ กรุณาตรวจสอบตัวตน อีเมล หรือสิทธิ์ที่มีอยู่เดิม"}</p>}
    {!members?.data || !rows ? <p role="alert">โหลดทะเบียนสิทธิ์ไม่ได้</p> : <>
      <form action={provisionAccess} className="grid gap-3 border-y py-5">
        <label className="grid gap-1">บุคคล<select className={control} name="target" required defaultValue="">
          <option value="" disabled>เลือกสมาชิกหรือผู้ชมภายนอก</option>
          {members.data.filter(m=>m.is_active&&!rows.some(g=>g.member_id===m.id)).map(m=><option key={m.id} value={m.id}>{m.nickname} · {m.id.slice(-8)}</option>)}
          <option value="viewer">ผู้ชมภายนอก (ไม่ใช่สมาชิก)</option></select></label>
        <label className="grid gap-1">อีเมลที่ตรวจสอบเจ้าของแล้ว<input className={control} type="email" name="email" required /></label>
        <label><input type="checkbox" name="finance"/> อนุญาตให้อ่าน Club Finance ด้วย</label>
        <button className={button}>เปิดสิทธิ์เข้าสู่ระบบ</button>
      </form>
      <h2 className="font-bold">ทะเบียนสิทธิ์รายบุคคล</h2>
      {!rows.length && <p>ยังไม่มีผู้ได้รับสิทธิ์</p>}
      {rows.map(g=><form key={g.revision} action={g.status==="unbound"?recoverAccess:changeAccess} className="grid min-w-0 gap-3 border-b pb-4 sm:flex sm:flex-wrap sm:items-center">
        <div className="min-w-0 flex-1"><strong className="break-all">{g.email}</strong><p>{g.member_id ?
          members.data.find(m=>m.id===g.member_id)?.nickname : "ผู้ชมภายนอก"}</p></div>
        <input type="hidden" name="id" value={g.id}/><input type="hidden" name="revision" value={g.revision}/>
        {g.status==="unbound" ? <div className="grid gap-2">
          <p>ยังไม่ผูกบัญชี การกู้คืนจะไม่เปิดสิทธิ์เดิม</p>
          <label>ยืนยันอีเมลเดิม <input className={control} type="email" name="email" required/></label>
          <label><input type="checkbox" name="verified" required/> ตรวจสอบว่าเป็นบุคคลเดิมแล้ว</label>
          <button className={button}>กู้คืนการผูกบัญชี</button>
        </div> : g.status==="eligible" ? <>
        <select className={control} name="mode" aria-label="สิทธิ์ใช้งาน" defaultValue={!g.login_enabled?"revoke":g.finance_read?"finance":"login"}>
          <option value="revoke">เพิกถอนสิทธิ์</option><option value="login">เข้าสู่ระบบเท่านั้น</option><option value="finance">เข้าสู่ระบบและอ่านการเงิน</option>
        </select><button className={button}>บันทึกสิทธิ์</button></> :
        <div><p>{g.status==="inactive"?"สมาชิกไม่ใช้งาน จึงเข้าสู่ระบบไม่ได้":"ยืนยันบัญชีเดิมไม่ได้ กรุณาตรวจอีเมลและสถานะบัญชีก่อนเปิดสิทธิ์"}</p>
          {g.login_enabled && <button name="mode" value="revoke" className={button}>เพิกถอนสิทธิ์ที่บันทึกไว้</button>}</div>}
      </form>)}
    </>}
  </main>;
}
