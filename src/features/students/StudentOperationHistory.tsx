import type { StudentOperation } from "../../entities/student/api/student-directory-mapper";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import styles from "./StudentOperationHistory.module.css";

const formatDateTime = (value: string) => new Intl.DateTimeFormat("ko-KR", {
  month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul",
}).format(new Date(value));

export function StudentOperationHistory({ error, isLoading, onRetry, operations, totalElements }: {
  error: Error | null; isLoading: boolean; onRetry: () => void; operations: StudentOperation[]; totalElements: number;
}) {
  return <article className={`section-panel ${styles.panel}`}>
    <div className="section-heading"><div><h3>학생 운영기록</h3><span>이 학생과 연결된 최근 기록 {totalElements}건</span></div></div>
    <AsyncStateNotice error={error} isLoading={isLoading} isPending={false} />
    {error && <button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button>}
    {!isLoading && !error && operations.length === 0 && <div className="empty-state">이 학생과 연결된 운영기록이 없습니다.</div>}
    <div className={styles.list}>{operations.map((operation) => <article key={operation.id}>
      <header><strong>{operation.category}</strong><span>{operation.author?.name ?? "작성자 미등록"} · {formatDateTime(operation.createdAt)}</span></header>
      <p>{operation.body}</p>
    </article>)}</div>
  </article>;
}
