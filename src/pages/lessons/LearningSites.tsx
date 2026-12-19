import { ArrowUpRight, Globe, Pencil } from "lucide-react";
import { useState } from "react";
import { readLearningSites } from "../../entities/lesson/learning-sites";
import type { Lesson } from "../../entities/models";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./LearningSites.module.css";

const configured = readLearningSites(import.meta.env.VITE_BRAND_LEARNING_SITES);
type Site = { name: string; url: URL; icon: string; lesson: Lesson };
type Props = { compact?: boolean; showEmpty?: boolean; query?: string; lessons: Lesson[]; staff: boolean; onEdit?: (lesson: Lesson) => void };

function SiteLink({ site, staff }: { site: Site; staff: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const { name, url, lesson } = site;
  return (
    <a className={styles.link} href={url.href} target="_blank" rel="noopener noreferrer"
      aria-label={`${name} · ${url.host} (새 탭에서 열기)`} title={lesson.summary || undefined}>
      <span className={styles.icon}>
        {!loaded && <Globe aria-hidden="true" size={24} />}
        <img alt="" width="24" height="24" src={url.origin + site.icon} referrerPolicy="no-referrer" onLoad={() => setLoaded(true)} />
      </span>
      <span className={styles.label}><strong>{name}</strong><small>{url.host}{staff && ` · ${lesson.visibility}`}</small></span>
      <ArrowUpRight aria-hidden="true" size={18} />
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

export function LearningSites({ lessons, staff, onEdit, compact, query, showEmpty }: Props) {
  const sites = matchingSites(lessons, query);
  if (!sites.length) return showEmpty ? <p role="status">{query?.trim() ? "검색 결과가 없습니다." : "등록된 외부 자료가 없습니다."}</p> : null;
  return (
    <nav className={compact ? `${styles.sites} ${styles.compact}` : styles.sites} aria-labelledby="learning-sites-title">
      <h2 className={compact ? "sr-only" : undefined} id="learning-sites-title">학습 사이트 바로가기</h2>
      <div className={styles.links}>{sites.map(site => {
        const lesson = site.lesson;
        return <div className={styles.card} key={lesson.id}>
          <SiteLink site={site} staff={staff} key={site.url.origin} />
          {onEdit && <IconButton label={`${lesson.title} 수정`} type="button" onClick={() => onEdit(lesson)}><Pencil size={16} aria-hidden="true" /></IconButton>}
        </div>;
      })}</div>
    </nav>
  );
}
