import { Play } from "lucide-react";
import { safePortfolioUrl, statusLabels, toolLabels, type PortfolioWork } from "../../entities/portfolio/model";
import styles from "./Portfolio.module.css";
export function PortfolioCards({ works, onOpen }: { works: PortfolioWork[]; onOpen: (work: PortfolioWork) => void }) {
  const courses = [...new Set(works.map(work => work.courseId))];
  return <div className={styles.groups}>{courses.map(courseId => <section key={courseId} aria-label={works.find(work => work.courseId === courseId)?.courseName}>
    <h3>{works.find(work => work.courseId === courseId)?.courseName}</h3>
    <div className={styles.grid}>{works.filter(work => work.courseId === courseId).map(work => <article className={styles.card} key={work.id}>
      <button className={styles.cardOpen} onClick={() => onOpen(work)} type="button" aria-label={`${work.title} 상세 보기`}>
        <span className={styles.preview}>{work.mediaType === "IMAGE" && safePortfolioUrl(work.mediaUrl) ? <img src={safePortfolioUrl(work.mediaUrl)} alt={work.mediaAltText ?? "작품 미리보기"} loading="lazy" referrerPolicy="no-referrer" /> : <span>{work.mediaType === "VIDEO" && <Play size={20} aria-hidden="true" />}{work.mediaType === "VIDEO" ? "영상 작품" : toolLabels[work.tool]}</span>}</span>
        <span className={styles.cardText}><strong>{work.title}</strong><span>{statusLabels[work.status]}{work.featured ? " · 대표 작품" : ""}</span></span>
      </button>
      <p className={styles.credit}>{work.studentName}의 작품{work.uploadedOnBehalf ? ` · ${work.uploaderName} 대리 등록` : ""}</p>
    </article>)}</div>
  </section>)}</div>;
}
