import { use } from "react";
import { getCopy } from "@/i18n/public-server";
import styles from "./public-signature.module.css";

type PublicPageHeaderProps = {
  eyebrow: string;
  title: string;
  description: string;
};

export function PublicPageHeader({ eyebrow, title, description }: PublicPageHeaderProps) {
  const tr = use(getCopy());
  return (
    <section className={styles.header}>
      <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 sm:py-9 lg:px-10">
        <p className="text-xs font-semibold text-[#f4d58a]">{tr(eyebrow)}</p>
        <div aria-hidden="true" className={`${styles.rule} mt-2`} />
        <h1 className="mt-3 max-w-3xl text-3xl font-bold leading-tight text-white sm:text-4xl">{tr(title)}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">{tr(description)}</p>
      </div>
    </section>
  );
}
