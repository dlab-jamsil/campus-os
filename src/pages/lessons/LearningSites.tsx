import { practiceLink, type PracticeLaunch } from "../../entities/integration/practice-launch";
import { ArrowRight, ArrowUpRight, Globe, Pencil } from "lucide-react";
import { useState } from "react";
import { readLearningSites } from "../../entities/lesson/learning-sites";
import type { Lesson } from "../../entities/models";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./LearningSites.module.css";

const configured = readLearningSites(import.meta.env.VITE_BRAND_LEARNING_SITES);
type Site = { name: string; url: URL; icon: string; lesson: Lesson };
type Props = { practiceLaunch?: PracticeLaunch; compact?: boolean; query?: string; lessons: Lesson[]; staff: boolean; onEdit?: (lesson: Lesson) => void };

function SiteLink({ site, staff, practiceLaunch }: { practiceLaunch?: PracticeLaunch; site: Site; staff: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const { name, url, lesson } = site;
  const link = practiceLink(url.href, practiceLaunch);
  if (link?.message) return <div className={styles.link}><Globe aria-hidden="true" /><span className={styles.label}><strong>{name}</strong><small role="status">{link.message}</small></span></div>;
  return (
    <a className={styles.link} href={link?.href ?? url.href} target={link ? "_self" : "_blank"} rel="noopener noreferrer"
      aria-label={`${name} · ${url.host} (${link ? "캠퍼스 계정으로 이동" : "새 탭에서 열기"})`} title={lesson.summary || undefined}>
      <span className={styles.icon}>
        {!loaded && <Globe aria-hidden="true" size={24} />}
        <img alt="" width="24" height="24" src={url.origin + site.icon} referrerPolicy="no-referrer" onLoad={() => setLoaded(true)} />
      </span>
      <span className={styles.label}><strong>{name}</strong><small>{url.host}{link && " · 캠퍼스 계정으로 이동"}{staff && ` · ${lesson.visibility}`}</small></span>
      {link ? <ArrowRight aria-hidden="true" size={18} /> : <ArrowUpRight aria-hidden="true" size={18} />}
    </a>
  );
}

export function learningSites(lessons: Lesson[]) {
  const sites: Site[] = [];
  for (const lesson of lessons) {
    if (!lesson.href || !URL.canParse(lesson.href)) continue;
    const url = new URL(lesson.href);
    if (!["https:", "http:"].includes(url.protocol)) continue;
    const icon = configured.find(site => url.origin === "https://" + site.host)?.icon ?? "/favicon.ico";
    sites.push({ name: lesson.title, url, lesson, icon });
  }
  return sites;
}

export function matchingSites(lessons: Lesson[], query = "") {
  const term = query.trim().toLowerCase();
  return learningSites(lessons).filter(({ lesson, url }) =>
    `${lesson.title} ${lesson.summary} ${url.href}`.toLowerCase().includes(term));
}

export function LearningSites({ practiceLaunch, lessons, staff, onEdit, compact, query }: Props) {
  const sites = matchingSites(lessons, query);
  if (!sites.length) return null;
  return (
    <nav className={compact ? `${styles.sites} ${styles.compact}` : styles.sites} aria-labelledby="learning-sites-title">
      <h2 className={compact ? "sr-only" : undefined} id="learning-sites-title">학습 사이트 바로가기</h2>
      <div className={styles.links}>{sites.map(site => {
        const lesson = site.lesson;
        return <div className={styles.card} key={lesson.id}>
          <SiteLink practiceLaunch={practiceLaunch} site={site} staff={staff} key={site.url.origin} />
          {onEdit && <IconButton label={`${lesson.title} 수정`} type="button" onClick={() => onEdit(lesson)}><Pencil size={16} aria-hidden="true" /></IconButton>}
        </div>;
      })}</div>
    </nav>
  );
}
