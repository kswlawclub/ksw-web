import type { ReactNode } from "react";
export function AdminPageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="mc-heading"><h1>{title}</h1>{children}</header>;
}
