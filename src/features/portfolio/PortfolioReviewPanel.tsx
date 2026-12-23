import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { safePortfolioUrl, statusLabels, type PortfolioReview, type PortfolioWork } from "../../entities/portfolio/model";
import type { PortfolioQuery } from "../../entities/portfolio/ports";
import { formatKoreaShortDateTime } from "../../shared/lib/korea-date";
import { DraftModal } from "../../shared/ui/DraftModal";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { PortfolioViewer } from "./PortfolioViewer";
import styles from "./Portfolio.module.css";
/**
 * Composition owner supplies the review queue (assigned students for instructors, the whole campus for admins)
 * and the authenticated command. The waiting count is hidden at zero; `emptyAction` names the next step.
 */
export function PortfolioReviewPanel({ query, onReview, isPending, onPage, emptyAction }: { query: PortfolioQuery; onReview: (input: PortfolioReview) => Promise<PortfolioWork>; isPending: boolean; onPage?: (page: number) => void; emptyAction?: { label: string; to: string } }) {
  const [expandedPage, setExpandedPage] = useState<number | null>(null);
  const expanded = expandedPage === query.data.page;
  const [selected, setSelected] = useState<PortfolioWork | null>(null);
  const [note, setNote] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [decision, setDecision] = useState<PortfolioReview["decision"]>("APPROVE");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const requestingChanges = decision === "REQUEST_CHANGES";
  const openReview = (work: PortfolioWork, nextDecision: PortfolioReview["decision"]) => { setDecision(nextDecision); setSelected(work); setNote(""); setComment(""); setError(""); };
  const current = query.data.items.find(work => work.id === selected?.id);
  const review = async () => {
    if (!current || query.isLoading || isPending) return;
    if (decision === "REQUEST_CHANGES" && !note.trim()) { setError("수정할 내용을 적어 주세요."); return; }
    try { await onReview({ work: current, decision, reviewNote: note.trim(), publicComment: comment.trim() }); setSelected(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "확인 결과를 저장하지 못했어요."); }
  };
  return <section className={styles.panel}><header className={styles.header}><h2>작품 확인</h2>{!query.isLoading && !query.error && query.data.total > 0 && <span className={styles.count}>{query.data.total}개 대기</span>}</header>
    {query.isLoading ? <p role="status">작품을 불러오는 중이에요.</p> : query.error ? <div role="alert"><p>{query.error.message}</p><button type="button" className="ghost-button" onClick={query.retry}>다시 불러오기</button></div> : query.data.items.length === 0 ? <div className={styles.empty}><p>확인할 작품이 없어요.</p><p>학생이 작품을 제출하면 오래 기다린 순서로 여기에 표시돼요.</p>{emptyAction && <Link className={styles.emptyLink} to={emptyAction.to}>{emptyAction.label}</Link>}</div> : <ul className={styles.reviewList}>{query.data.items.slice(0, expanded ? undefined : 3).map(work => <li key={work.id}><ReviewRowSummary work={work} /><div className={styles.actions}>{safePortfolioUrl(work.sourceUrl) && <a className={styles.reviewLink} href={safePortfolioUrl(work.sourceUrl)} target="_blank" rel="noopener noreferrer">작품 링크 열기 (새 창)</a>}<button className="primary-button" type="button" aria-label="작품 확인" onClick={() => openReview(work, "APPROVE")}>확인</button><button className="ghost-button" type="button" onClick={() => openReview(work, "REQUEST_CHANGES")}>고쳐 달라고 하기</button></div></li>)}</ul>}
    {!query.isLoading && !query.error && query.data.items.length > 3 && <button className="ghost-button" type="button" aria-expanded={expanded} onClick={() => setExpandedPage(expanded ? null : query.data.page)}>{expanded ? "작품 접기" : `작품 더보기 (${query.data.items.length - 3}개)`}</button>}
    {onPage && query.data.total > query.data.size && <nav aria-label="검토 대기 페이지"><IconButton label="이전" type="button" disabled={query.isLoading || query.data.page === 0} onClick={() => onPage(query.data.page - 1)}><ChevronLeft aria-hidden="true" size={18} /></IconButton><span> {query.data.page + 1}페이지 </span><IconButton label="다음" type="button" disabled={query.isLoading || (query.data.page + 1) * query.data.size >= query.data.total} onClick={() => onPage(query.data.page + 1)}><ChevronRight aria-hidden="true" size={18} /></IconButton></nav>}
    {current && !query.error && <DraftModal draft={{ note, comment, decision }} initialFocusRef={inputRef} title={`${current.studentName} · ${requestingChanges ? "수정 요청" : "작품 확인"}`} onClose={() => setSelected(null)} dismissible={!isPending} placement="drawer"><div className={styles.form}>
      <h3>{current.title}</h3><p>{current.description}</p><p>{current.uploadedOnBehalf ? `${current.uploaderName} 대리 등록` : `${current.uploaderName} 등록`}</p>
      <PortfolioViewer key={`${current.id}:${current.mediaUploadId ?? "legacy"}`} work={current} onRefresh={query.retry} />
      {requestingChanges
        ? <label>학생에게 요청할 수정 내용<textarea ref={inputRef} maxLength={1000} value={note} disabled={isPending || query.isLoading} onChange={event => setNote(event.target.value)} /></label>
        : <label>보호자에게 공개할 한마디<textarea ref={inputRef} maxLength={1000} value={comment} disabled={isPending || query.isLoading} onChange={event => setComment(event.target.value)} /></label>}
      <p>{requestingChanges ? "수정 요청 내용은 보호자에게 공개하지 않습니다." : "확인하면 작품과 공개할 한마디가 보호자에게 보입니다."}</p>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <div className={styles.actions}><button className="primary-button" type="button" disabled={isPending || query.isLoading} onClick={() => void review()}>{requestingChanges ? "수정 요청" : "확인하고 공개"}</button></div>
    </div></DraftModal>}
  </section>;
}

function ReviewRowSummary({ work }: { work: PortfolioWork }) {
  const submitted = formatKoreaShortDateTime(work.submittedAt);
  return <div className={styles.reviewSummary}>
    <div className={styles.reviewTitle}><strong>{work.studentName}</strong><StatusBadge status={statusLabels[work.status]} /></div>
    <p>{work.title}</p>
    <dl className={styles.reviewMeta}>
      <div><dt>과정</dt><dd>{work.courseName}</dd></div>
      <div><dt>제출</dt><dd>{submitted && work.submittedAt ? <time dateTime={work.submittedAt}>{submitted}</time> : "제출 시각 없음"}</dd></div>
    </dl>
  </div>;
}
