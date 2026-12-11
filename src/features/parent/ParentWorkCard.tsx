import { useState } from "react";
import type { ParentWork } from "../../entities/parent/models";
import { parentInstant } from "../../entities/parent/config";
import { ParentWorkVideo } from "./ParentWorkVideo";
import styles from "./ParentWorkCard.module.css";
function safeHttps(value: string | null) {
  if (!value) return undefined;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined; } catch { return undefined; }
}
/** `onRefresh` re-reads the parent projection; expired signed media URLs are renewed only that way. */
export function ParentWorkCard({ work, timezone, onRefresh, highlightLabel = work.featured ? "대표 작품" : null }: { work: ParentWork; timezone: string; onRefresh: () => void; highlightLabel?: string | null }) {
  const [imageFailed, setImageFailed] = useState(false);
  const media = safeHttps(work.mediaUrl), source = safeHttps(work.sourceUrl);
  return <article className={styles.card}>
    {work.mediaType === "VIDEO" ? <ParentWorkVideo work={work} media={media} hasSource={!!source} onRefresh={onRefresh} /> : work.mediaType === "IMAGE" && media && !imageFailed ? <img src={media} alt={work.mediaAltText || `${work.title} 작품 이미지`} referrerPolicy="no-referrer" loading="lazy" onError={() => setImageFailed(true)} /> : <div className={styles.placeholder}><span>{work.tool}</span><p>{work.mediaAltText || "작품 소개"}</p>{imageFailed && <p>이미지를 불러오지 못했어요.</p>}</div>}
    <div className={styles.content}>{highlightLabel && <span className={styles.featured}>{highlightLabel}</span>}<p className={styles.meta}>{work.courseName}</p><h3>{work.title}</h3><p className={styles.description}>{work.description}</p>{work.publicComment && <section className={styles.comment}><h4>선생님 한마디</h4><p>{work.publicComment}</p></section>}
      <div className={styles.links}>{source && <a className="ghost-button" href={source} target="_blank" rel="noopener noreferrer">작품 링크 열기</a>}</div><p className={styles.meta}>{parentInstant(work.publishedAt, timezone)} 공개</p>
    </div>
  </article>;
}
