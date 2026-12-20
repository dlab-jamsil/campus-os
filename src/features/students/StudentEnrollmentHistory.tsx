import { useState } from "react";
import styles from "./StudentEnrollmentHistory.module.css";

import type { StudentHistoryEntry } from "../../entities/student/student-enrollment-history";

export function StudentEnrollmentHistory({ entries, isLoading, error, onRetry }: {
  entries: StudentHistoryEntry[]; isLoading: boolean; error: Error | null; onRetry: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? entries : entries.slice(0, 8);
  return <section className={styles.panel} aria-label="재원 이력" aria-busy={isLoading}>
    <h3>재원 이력</h3>
    {isLoading ? <p role="status">재원 이력을 불러오고 있습니다.</p> : error ? <>
      <p role="alert">재원 이력을 불러오지 못했습니다.</p>
      <button className="ghost-button" type="button" onClick={onRetry}>다시 불러오기</button>
    </> : entries.length === 0 ? <p>등록된 재원 이력이 없습니다.</p> : <>
      <ol className={styles.timeline}>{visible.map(entry => <li key={entry.id}>
        <time dateTime={entry.date}>{entry.date}</time><strong>{entry.title}</strong>
        {entry.description && <span>{entry.description}</span>}
      </li>)}</ol>
      {entries.length > 8 && <button className={`ghost-button ${styles.expand}`} type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "최근 이력만 보기" : `전체 이력 ${entries.length}건 보기`}</button>}
    </>}
  </section>;
}
