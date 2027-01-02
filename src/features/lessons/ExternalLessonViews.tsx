import { practiceLink, type PracticeLaunch } from "../../entities/integration/practice-launch";
import { useState } from "react";
import { ArrowLeft, ExternalLink, Eye, Globe, Pencil } from "lucide-react";
import type { Lesson } from "../../entities/models";
import { IconButton } from "../../shared/ui/IconButton";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./ExternalLessonViews.module.css";

const siteHost = (href?: string) => {
  try { return href ? new URL(href).host : ""; } catch { return href ?? ""; }
};

/** 학생이 외부 교안을 열기 전에 보는 화면. */
export function StudentExternalLessonView({ lesson, onNotify, practiceLaunch }: { practiceLaunch?: PracticeLaunch; lesson: Lesson; onNotify: (message: string) => void }) {
  const link = practiceLink(lesson.href, practiceLaunch);
  const host = siteHost(lesson.href);
  return (
    <article className={styles.student} aria-labelledby={`external-${lesson.id}-title`}>
      <span className={styles.icon} aria-hidden="true"><Globe size={22} /></span>
      <h2 id={`external-${lesson.id}-title`}>{lesson.title}</h2>
      {lesson.summary && <p className={styles.summary}>{lesson.summary}</p>}
      <dl className={styles.site}><dt>학습 사이트</dt><dd>{host || "주소가 등록되지 않았습니다."}</dd></dl>
      {link?.message ? <p role="status">{link.message}</p>
        : link?.href ? <a className={`primary-button ${styles.open}`} href={link.href} target="_self" rel="noreferrer">캠퍼스 계정으로 이동</a>
        : lesson.href
        ? <a className={`primary-button ${styles.open}`} href={lesson.href} rel="noopener noreferrer" target="_blank" onClick={() => onNotify("새 탭에서 학습 사이트를 열었습니다")}>
            <ExternalLink aria-hidden="true" size={17} /> 새 탭에서 열기<span className="sr-only"> (새 탭)</span>
          </a>
        : null}
    </article>
  );
}

/** 교직원용 외부 교안 상세. `학생 화면`은 LMS 안에서 학생에게 보이는 화면을 미리 보여 준다. */
export function ExternalLessonDetail({ lesson, onEdit, onBack, onNotify }: { lesson: Lesson; onEdit?: () => void; onBack: () => void; onNotify: (message: string) => void }) {
  const [preview, setPreview] = useState(false);
  return (
    <article className={`section-panel ${styles.detail}`}>
      <header className={styles.header}>
        <div>
          {lesson.course && <p className={styles.course}>{lesson.course}</p>}
          <h3>{lesson.title}</h3>
        </div>
        <div className={styles.actions}>
          <button className="ghost-button" onClick={onBack} type="button">목록</button>
          {onEdit && !preview && <IconButton type="button" label={lesson.title + " 수정"} onClick={onEdit}><Pencil aria-hidden="true" size={16} /></IconButton>}
          <button aria-pressed={preview} className="ghost-button" onClick={() => setPreview(!preview)} type="button">
            {preview ? <ArrowLeft aria-hidden="true" size={16} /> : <Eye aria-hidden="true" size={16} />} {preview ? "교안 정보" : "학생 화면"}
          </button>
          {lesson.href && <a className="primary-button" href={lesson.href} rel="noopener noreferrer" target="_blank" onClick={() => onNotify("새 탭에서 학습 사이트를 열었습니다")}>
            <ExternalLink aria-hidden="true" size={16} /> 사이트 열기<span className="sr-only"> (새 탭)</span>
          </a>}
        </div>
      </header>
      {preview
        ? <section aria-label="학생에게 보이는 모습" className={styles.preview}><StudentExternalLessonView lesson={lesson} onNotify={() => undefined} /></section>
        : <div className={styles.info}>
            <StatusBadge status={lesson.visibility} />
            {lesson.summary && <p>{lesson.summary}</p>}
            <dl>
              <div><dt>대상</dt><dd>{lesson.level}</dd></div>
              <div><dt>주소</dt><dd>{lesson.href || "등록되지 않음"}</dd></div>
            </dl>
          </div>}
    </article>
  );
}
