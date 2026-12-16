import type { OperationLog } from "../../entities/operation/api/operation-log-mapper";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import styles from "./TeacherHandoffsPanel.module.css";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";

export function TeacherHandoffsPanel({ rows, onConfirm, pending, state }: { rows: OperationLog[]; onConfirm: (row: OperationLog) => Promise<void>; pending: boolean; state: { isLoading: boolean; error: Error | null; retry: () => void } }) {
  const feedback = useActionFeedback();
  return <section className={styles.panel} aria-label="나에게 온 전달">
    <h2>나에게 온 전달 <span>{rows.length}</span></h2>
    {feedback.notice}
    {state.isLoading ? <LoadingSkeleton label="전달 사항을 불러오는 중" rows={1} /> : state.error ? <div role="alert"><p>전달 사항을 불러오지 못했습니다.</p><button className="ghost-button" onClick={state.retry} type="button">전달 다시 불러오기</button></div> : rows.length === 0 ? <p>확인할 전달 사항이 없습니다.</p> : <ul>{rows.map(row => <li key={row.id}>
      <div><span>{row.typeLabel} · {row.student?.name ?? row.categoryLabel} · {row.time}</span><p>{row.content}</p></div>
      <button className="ghost-button" disabled={pending} onClick={() => void feedback.run(() => onConfirm(row))} type="button">확인</button>
    </li>)}</ul>}
  </section>;
}
