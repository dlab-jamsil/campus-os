import { useState } from "react";
import { safePortfolioUrl, type PortfolioWork } from "../../entities/portfolio/model";
import { PortfolioVideo } from "./PortfolioVideo";
import { missingRunEvidence, portfolioRunGuides } from "../../entities/portfolio/run-guide";
import styles from "./PortfolioViewer.module.css";

/** Read-only viewer: source links never become executable LMS content. 도구별 보는 방법은 run-spec(BE #384)을 따른다. */
export function PortfolioViewer({ work, onRefresh }: { work: PortfolioWork; onRefresh: () => void }) {
  const [failed, setFailed] = useState(false);
  const mediaUrl = safePortfolioUrl(work.mediaUrl);
  const sourceUrl = safePortfolioUrl(work.sourceUrl);
  const guide = portfolioRunGuides[work.tool];
  const missing = missingRunEvidence(work, Boolean(sourceUrl));
  return <section className={styles.viewer} aria-label="작품 보기">
    <div className={styles.execution}>
      <h3>{guide.mode === "video" ? "실행 영상으로 보기" : guide.mode === "deploy" ? "배포 주소로 열기" : "링크로 열기"}</h3>
      <p>{guide.shown}</p>
    </div>
    {sourceUrl && <a className={styles.link} href={sourceUrl} target="_blank" rel="noopener noreferrer">{guide.linkLabel}</a>}
    {work.mediaType === "VIDEO" && mediaUrl && <PortfolioVideo url={mediaUrl} label={work.mediaAltText ?? "작품 실행 영상"} onRefresh={onRefresh} />}
    {work.mediaType === "IMAGE" && mediaUrl && <img className={styles.media} src={mediaUrl} alt={work.mediaAltText ?? "작품 미리보기"} referrerPolicy="no-referrer" onLoad={() => setFailed(false)} onError={() => setFailed(true)} />}
    {work.mediaType === "VIDEO" && work.mediaAltText && <p>{work.mediaAltText}</p>}
    {(failed || (work.mediaType !== "NONE" && !mediaUrl)) && <div role="alert"><p>첨부 파일을 불러오지 못했어요. 다시 불러오면 새로운 주소로 연결해요.</p><button className="ghost-button" type="button" onClick={onRefresh}>첨부 다시 불러오기</button></div>}
    {missing && <p className={styles.missing} role="status">{missing}</p>}
  </section>;
}
