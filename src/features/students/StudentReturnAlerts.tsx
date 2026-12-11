import { Link } from "react-router-dom";
import type { OperationQuery, ReturnAlerts } from "../../entities/student/api/student-operation-repository";
import { OperationFailure } from "./StudentOperationSummary";
import styles from "./StudentReturnAlerts.module.css";
export function StudentReturnAlerts({ query }: { query: OperationQuery<ReturnAlerts> }) {
  return <section className={styles.panel} aria-label="복귀 예정 학생">
    <header><h2>복귀 예정 학생</h2>{query.data?.scope === "ASSIGNED" && <span>담당 학생 기준</span>}</header>
    {query.isLoading ? <p role="status">복귀 일정을 불러오고 있습니다.</p> : query.error ? <OperationFailure error={query.error} onRetry={query.retry} /> : query.data && <>
      <p>{query.data.asOf} 기준 · 복귀 7일 전부터 안내합니다.</p>
      {query.data.items.length === 0 ? <p>7일 안에 복귀할 학생이 없습니다.</p> : <ul>{query.data.items.map(item => <li key={item.pauseId}><Link to={`/students?student=${encodeURIComponent(item.studentId)}&view=profile`}>{item.studentName}</Link><span>{item.returnDate} 복귀 예정</span></li>)}</ul>}
    </>}
  </section>;
}
