import Link from "next/link";
import {listGalleryItems} from "./actions";
import {MediaWorkspace} from "./workspace";

export const dynamic="force-dynamic";

export default async function AdminGalleryPage(){
  const library=await listGalleryItems();
  return <main lang="th" className="min-h-screen bg-slate-50 text-[#10283e]">
    <header className="border-t-2 border-[#cdac60] bg-[#10283e] text-white">
      <div className="mx-auto max-w-5xl px-4 py-5 sm:px-8">
        <Link href="/admin" className="inline-flex min-h-11 items-center text-sm text-amber-200">← กลับหน้าผู้ดูแล</Link>
        <h1 className="text-2xl font-bold">คลังสื่อชมรม</h1>
      </div>
    </header>
    <MediaWorkspace initial={library}/>
  </main>;
}
