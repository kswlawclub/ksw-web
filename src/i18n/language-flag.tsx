import type { Locale } from "./locale";

const star = "0,-1 .225,-.31 .951,-.309 .364,.118 .588,.809 0,.382 -.588,.809 -.364,.118 -.951,-.309 -.225,-.31";

export function LanguageFlag({ locale }: { locale: Locale }) {
  return <svg aria-hidden="true" width="20" height="14" viewBox="0 0 30 20" preserveAspectRatio="none"
    className="shrink-0 overflow-hidden rounded-[2px] ring-1 ring-white/20">
    {locale === "th" ? <>
      <path fill="#a51931" d="M0 0h30v20H0z" />
      <path fill="#fff" d="M0 3.33h30v13.34H0z" />
      <path fill="#2d2a4a" d="M0 6.67h30v6.66H0z" />
    </> : locale === "en" ? <>
      <path fill="#012169" d="M0 0h30v20H0z" />
      <path stroke="#fff" strokeWidth="4" d="m0 0 30 20m0-20L0 20" />
      <path fill="#c8102e" d="M0 0h2l13 8.67V10zM30 20h-2L15 11.33V10zM30 0v1.34L17 10h-2zM0 20v-1.34L13 10h2z" />
      <path stroke="#fff" strokeWidth="6" d="M15 0v20M0 10h30" />
      <path stroke="#c8102e" strokeWidth="3.5" d="M15 0v20M0 10h30" />
    </> : <>
      <path fill="#de2910" d="M0 0h30v20H0z" />
      <g fill="#ffde00">
        <polygon points={star} transform="translate(5 5) scale(3)" />
        <polygon points={star} transform="translate(10 2) rotate(31)" />
        <polygon points={star} transform="translate(12 4) rotate(9)" />
        <polygon points={star} transform="translate(12 7) rotate(-16)" />
        <polygon points={star} transform="translate(10 9) rotate(-38)" />
      </g>
    </>}
  </svg>;
}
