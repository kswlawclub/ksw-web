"use client";

import { ArrowRight, LoaderCircle, LogOut } from "lucide-react";
import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useFormStatus } from "react-dom";

const labels = {
  send: ["รับรหัสทางอีเมล", "กำลังส่งรหัส…"],
  verify: ["ยืนยันรหัส", "กำลังยืนยันรหัส…"],
  logout: ["ออกจากบัญชีสมาชิก", "กำลังออกจากระบบ…"],
  resend: ["ขอรหัสใหม่", "กำลังส่งรหัสใหม่…"],
  change: ["เปลี่ยนอีเมล", "กำลังเปลี่ยนอีเมล…"],
} as const;
type Operation = "send" | "verify" | "logout";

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
  const { pending, data } = useFormStatus();
  const intent = data?.get("intent");
  const active = operation === "verify" && (intent === "resend" || intent === "change") ? intent : operation;
  const primaryPending = pending && active === operation;
  const fieldset = useRef<HTMLFieldSetElement>(null);
  useLayoutEffect(() => {
    if (!pending) {
      if (lockRef.current && operation === "verify") fieldset.current?.querySelector<HTMLInputElement>('input[name="code"]')?.focus();
      lockRef.current = false;
    }
  }, [pending, lockRef, operation]);
  const Icon = primaryPending ? LoaderCircle : operation === "logout" ? LogOut : ArrowRight;
  return <>
    <fieldset ref={fieldset} disabled={pending} aria-busy={pending} className="grid min-w-0 gap-4">
      {children}
      <button type="submit" disabled={pending}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[#102c46] px-4 py-2 font-bold text-white hover:bg-[#173c5c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#946d24] disabled:cursor-wait">
        <Icon aria-hidden size={18} className={primaryPending ? "motion-safe:animate-spin" : undefined} />
        {labels[operation][primaryPending ? 1 : 0]}
      </button>
      {operation === "verify" && <div className="grid grid-cols-2 gap-2">
        {(["resend","change"] as const).map(key => <button key={key} type="submit" name="intent" value={key} formNoValidate
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded text-sm font-medium text-[#294965] underline underline-offset-4 focus-visible:outline-2 disabled:cursor-wait">
          {pending && active === key && <LoaderCircle size={16} aria-hidden className="motion-safe:animate-spin" />}
          {labels[key][pending && active === key ? 1 : 0]}
        </button>)}
      </div>}
    </fieldset>
    <span role="status" className="sr-only">{pending ? labels[active][1] : ""}</span>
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
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (submitter instanceof HTMLButtonElement && submitter.name === "intent") {
      const code = event.currentTarget.elements.namedItem("code");
      if (code instanceof HTMLInputElement) code.value = "";
    }
    feedback?.[1](operation === "logout");
  }}>
    {feedback?.[0] && operation === "send" && !logoutError &&
      <p role="status" className="mb-4 font-medium text-emerald-800">ออกจากระบบแล้ว</p>}
    {operation !== "logout" && <input type="hidden" name="operation" value={operation} />}
    <Controls operation={operation} lockRef={lock}>{children}</Controls>
  </form>;
}
