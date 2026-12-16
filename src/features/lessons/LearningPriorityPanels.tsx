import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { LearningStudentRow, LessonListPage, LessonReviewQueueItem } from "../../entities/lesson/learning-summary";
import { agoLabel, answerTypeLabel, percent, riskLabel, riskTone } from "./learning-display";
import styles from "./LearningPriorityPanels.module.css";

type QueueState = { data: LessonListPage<LessonReviewQueueItem> | null; loading: boolean; error: string };
export function LearningReviewQueue({ queue, onPage, onOpen, onRetry }: { queue: QueueState; onPage: (page: number) => void; onOpen: (item: LessonReviewQueueItem, trigger: HTMLElement) => void; onRetry: () => void }) {
  const data = queue.data;
  return <section className={styles.panel} aria-labelledby="learning-review-queue-title">
    <header><h3 id="learning-review-queue-title">검토 대기 답안</h3><span className={styles.count}>{data ? `${data.totalElements}개 · 오래된 순` : ""}</span></header>
    {queue.error ? <div className={styles.message} role="alert">{queue.error}<button className="ghost-button" type="button" onClick={onRetry}>다시 불러오기</button></div>
      : !data ? <p className={styles.message} role="status">검토 대기 답안을 불러오고 있습니다.</p>
      : data.content.length === 0 ? <p className={styles.message}>검토할 답안이 없습니다.</p>
      : <ol className={styles.list} aria-busy={queue.loading}>{data.content.map(item => <li key={item.answerId}>
          <div className={styles.main}><strong>{item.studentName}</strong><span className={styles.where}>{item.chapterTitle} › {item.unitTitle}</span></div>
          <button className="ghost-button" type="button" aria-label={`${item.studentName} ${item.chapterTitle} ${item.unitTitle} 답안 확인`} onClick={event => onOpen(item, event.currentTarget)}>확인</button>
          <span className={styles.meta}>{answerTypeLabel(item.answerType)} · {agoLabel(item.submittedAt)} 제출 · {item.className}</span>
        </li>)}</ol>}
    {data && data.totalPages > 1 && <nav className={styles.pager} aria-label="검토 대기 답안 페이지"><IconButton label="이전" type="button" disabled={queue.loading || data.page === 0} onClick={() => onPage(data.page - 1)}><ChevronLeft aria-hidden="true" size={18} /></IconButton><span>{data.page + 1} / {data.totalPages}</span><IconButton label="다음" type="button" disabled={queue.loading || data.page + 1 >= data.totalPages} onClick={() => onPage(data.page + 1)}><ChevronRight aria-hidden="true" size={18} /></IconButton></nav>}
  </section>;
}

export function LearningAttentionList({ students, total, onOpen }: { students: LearningStudentRow[]; total: number; onOpen: (student: LearningStudentRow, trigger: HTMLElement) => void }) {
  return <section className={styles.panel} aria-labelledby="learning-attention-title">
    <header><h3 id="learning-attention-title">주의 학생</h3><span className={styles.count}>{total}명</span></header>
    {students.length === 0 ? <p className={styles.message}>미시작·멈춤·진도 하위 학생이 없습니다.</p> : <ol className={styles.list}>{students.map(student => <li key={student.studentId}>
      <div className={styles.main}><button className={styles.name} type="button" onClick={event => onOpen(student, event.currentTarget)}>{student.name}</button>{student.risk && <span className={styles.badge} data-tone={riskTone(student.risk)}>{riskLabel(student)}</span>}</div>
      <span className={styles.rate}>{percent(student.progressRate)}%</span>
      <span className={styles.meta}>{student.stalledAt ? `${student.stalledAt.chapterTitle}에서 멈춤` : student.className}</span>
    </li>)}</ol>}
    {total > students.length && <p className={styles.more}>나머지 {total - students.length}명은 아래 진도표 위험순에서 볼 수 있습니다.</p>}
  </section>;
}
