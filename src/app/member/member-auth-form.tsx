"use client";

import { ArrowRight, LoaderCircle, LogOut } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useFormStatus } from "react-dom";

const labels = {
  send: ["รับรหัสทางอีเมล", "กำลังส่งรหัส…"],
  verify: ["ยืนยันรหัส", "กำลังยืนยันรหัส…"],
  logout: ["ออกจากบัญชีสมาชิก", "กำลังออกจากระบบ…"],
} as const;
type Operation = keyof typeof labels;

// The page can remount on the action redirect. Keep only the display intent
// in its layout, and wait for the server-rendered signed-out form to confirm it.
const LogoutFeedback = createContext<readonly [boolean, (value: boolean) => void] | null>(null);
export function MemberFeedbackScope({ children }: { children: ReactNode }) {
  const feedback = useState(false);
  return <LogoutFeedback.Provider value={feedback}>{children}</LogoutFeedback.Provider>;
}

function Controls({ operation, lockRef, children }: {
  operation: Operation; lockRef: RefObject<boolean>; children: ReactNode;
}) {
  const { pending } = useFormStatus();
  useLayoutEffect(() => {
    if (!pending) lockRef.current = false;
  }, [pending, lockRef]);
  const Icon = pending ? LoaderCircle : operation === "logout" ? LogOut : ArrowRight;
  return <>
    <fieldset disabled={pending} aria-busy={pending} className="grid min-w-0 gap-4">
      {children}
      <button type="submit" disabled={pending}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[#102c46] px-4 py-2 font-bold text-white hover:bg-[#173c5c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#946d24] disabled:cursor-wait">
        <Icon aria-hidden size={18} className={pending ? "motion-safe:animate-spin" : undefined} />
        {labels[operation][pending ? 1 : 0]}
      </button>
    </fieldset>
    <span role="status" className="sr-only">{pending ? labels[operation][1] : ""}</span>
    {operation === "verify" && (pending
      ? <span className="block py-2 text-center text-sm text-slate-500">ขอรหัสใหม่</span>
      : <Link className="block rounded py-2 text-center text-sm font-medium text-[#294965] underline underline-offset-4" href="/member" prefetch={false}>ขอรหัสใหม่</Link>)}
  </>;
}

export function MemberAuthForm({ operation, action, logoutError, children }: {
  operation: Operation; action: (form: FormData) => Promise<void>; logoutError: boolean; children: ReactNode;
}) {
  const lock = useRef(false);
  const feedback = useContext(LogoutFeedback);
  return <form action={action} onSubmitCapture={event => {
    // Cover two activations in the same tick, before React disables the button.
    if (lock.current) {
      event.preventDefault();
      return;
    }
    lock.current = true;
    feedback?.[1](operation === "logout");
  }}>
    {feedback?.[0] && operation === "send" && !logoutError &&
      <p role="status" className="mb-4 font-medium text-emerald-800">ออกจากระบบแล้ว</p>}
    {operation !== "logout" && <input type="hidden" name="operation" value={operation} />}
    <Controls operation={operation} lockRef={lock}>{children}</Controls>
  </form>;
}
