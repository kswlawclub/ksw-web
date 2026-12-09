import Link from "next/link";
import {listManagedMedia} from "./actions";
import {MediaWorkspace} from "./workspace";

export const dynamic="force-dynamic";

export default async function AdminMediaPage(){
  const library=await listManagedMedia();
  return <main lang="th" className="min-h-screen scroll-mt-20 bg-slate-50 text-[#10283e]">
    <header className="border-t-2 border-[#cdac60] bg-[#10283e] text-white">
      <div className="mx-auto max-w-5xl px-4 py-5 sm:px-8">
        <h1 className="text-2xl font-bold">คลังสื่อชมรม</h1>
        <Link href="/admin" className="inline-flex min-h-11 scroll-mt-20 items-center text-sm text-amber-200 focus-visible:outline-2">← กลับหน้าผู้ดูแล</Link>
      </div>
    </header>
    <MediaWorkspace initial={library}/>
  </main>;
}
