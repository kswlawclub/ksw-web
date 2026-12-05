import type { ReactNode } from "react";
import { MemberFeedbackScope } from "./member-auth-form";

export default function MemberLayout({ children }: { children: ReactNode }) {
  return <MemberFeedbackScope>{children}</MemberFeedbackScope>;
}
