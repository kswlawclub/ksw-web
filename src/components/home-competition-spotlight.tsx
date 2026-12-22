import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CalendarDays, MapPin, Trophy } from "lucide-react";
import { getCopy } from "@/i18n/public-server";
import { homeCompetition } from "@/lib/home-spotlight";
import { matchTime, text } from "@/lib/competition-data";
import { TeamLogo } from "./team-logo";
import { CompetitionAnnouncement } from "./competition-announcement";
import css from "./home-signature.module.css";

type Row = Record<string, unknown>;

function eventDates(event: Row, locale: string) {
  const [start, end] = ["start_date", "end_date"].map(key => Date.parse(text(event, [key])));
  const format = new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok",
  });
  if (start < end) return format.formatRange(start, end);
  return Number.isFinite(start) ? format.format(start) : Number.isFinite(end) ? format.format(end) : "";
}

function Side({ match, side }: { match: Row; side: "home" | "away" }) {
  const name = text(match, [side + "_team_name"]);
  const short = text(match, [side + "_team_short_name"]);
  return <div className={css.side}>
    <TeamLogo logoUrl={text(match, [side + "_team_logo_url"])} teamName={name}
      initials={(short || name).slice(0, 3).toUpperCase()} className={css.emblem}/>
    <span>{name}</span>
  </div>;
}

export async function CompetitionSpotlight() {
  const tr = await getCopy();
  const data = await homeCompetition();
  if (!data) return null;
  const { spotlight, announcement, match, counts } = data;
  const href = (event: Row) => "/competitions/" + text(event, ["slug"]);
  const dates = eventDates(spotlight, tr.locale);
  const next = match?.status === "scheduled";
  const when = match && matchTime(match) ? new Date(matchTime(match)).toLocaleString(tr.locale, {
    day:"numeric", month:"short", hour:"2-digit", minute:"2-digit", hourCycle:"h23", timeZone:"Asia/Bangkok",
  }) : "";
  const location = announcement && text(announcement, ["location"]);
  return <>
    <section className={css.spotlight} aria-labelledby="competition-title">
      <div className={css.wrap} data-match={!!match}>
        <div>
          <p className={css.kicker}><Trophy size={15}/>KSW · Competition Center</p>
          <h2 id="competition-title">{text(spotlight, ["name"])}</h2>
          {dates && <p className={css.eventDates}><CalendarDays size={15}/>{dates}</p>}
        </div>
        {match && <div className={css.fixture}>
          <p><strong>{next ? tr("นัดถัดไป") : tr("ผลล่าสุด")}</strong>
            {when && <span>{when}</span>}
            {text(match, ["group"]) && <span>{tr("กลุ่ม {group}", { group:text(match, ["group"]) })}</span>}
          </p>
          <div className={css.pair}>
            <Side side="home" match={match}/>
            <strong>{next ? "VS" : text(match, ["home_score"]) + " : " + text(match, ["away_score"])}
              {!next && match.penalty_home_score != null && match.penalty_away_score != null &&
                <small>({tr("จุดโทษ")} {text(match, ["penalty_home_score"])}:{text(match, ["penalty_away_score"])})</small>}
            </strong>
            <Side side="away" match={match}/>
          </div>
          {text(match, ["venue"]) && <p><MapPin size={14}/>{text(match, ["venue"])}</p>}
        </div>}
        <Link prefetch={false} href={href(spotlight)}>{tr("ดูโปรแกรมและผล")}<ArrowRight size={17}/></Link>
      </div>
    </section>
    {announcement && <CompetitionAnnouncement eventId={text(announcement, ["id"])} day={data.day}>
      <Image src="/team-logos/ksw-lc.webp" width={68} height={68} unoptimized alt="KSW L.C."/>
      <p className={css.posterLabel}>KSW · Competition Center</p>
      <h2 id="announcement-title">{text(announcement, ["name"])}</h2>
      <p className={css.posterMeta}><CalendarDays size={17}/>{eventDates(announcement, tr.locale)}</p>
      {location && <p className={css.posterMeta}><MapPin size={17}/>{location}</p>}
      {counts && <dl>
        <div><dt>{tr("ทีม")}</dt><dd>{counts.teams}</dd></div>
        {counts.groups > 0 && <div><dt>{tr("กลุ่มแข่งขัน")}</dt><dd>{counts.groups}</dd></div>}
        <div><dt>{tr("นัดแข่งขัน")}</dt><dd>{counts.slots}</dd></div>
      </dl>}
      <p className={css.credit} lang="en">Built by KSW. <em>For Every Team.</em></p>
      <Link prefetch={false} href={href(announcement)}>{tr("ดูโปรแกรมและผล")}<ArrowRight size={18}/></Link>
    </CompetitionAnnouncement>}
  </>;
}
