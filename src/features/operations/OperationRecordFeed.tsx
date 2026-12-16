import { StudentLink } from "../../entities/StudyLinks";
import type { OperationLog } from "../../entities/operation/api/operation-log-mapper";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { OperationRecordBody, type OperationRecordActions } from "./OperationRecordBody";
import styles from "./OperationWorkspace.module.css";

export function OperationRecordFeed({ rows, isPending, onConfirm, currentAccountId, ...actions }: OperationRecordActions & { currentAccountId: string;
  rows: OperationLog[]; isPending: boolean; onConfirm: (log: OperationLog) => Promise<void>;
}) {
  const feedback = useActionFeedback();
  return <div className={styles.feed} aria-label="운영기록 목록">
    {feedback.notice}
    {rows.length === 0 && <p className="empty-state">조건에 맞는 기록이 없습니다. 날짜나 필터를 바꿔 보세요.</p>}
    {rows.map((row) => {
      const confirmed = row.mentions.length > 0 && row.mentions.every((account) => account.confirmedAt !== null);
      return <article className={styles.record} data-confirmation={row.canConfirm ? "needed" : undefined} key={row.id}>
        <header><span>{row.typeLabel}</span><strong>{row.author.name}</strong><time dateTime={row.occurredAt}>{new Date(row.occurredAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time></header>
        <OperationRecordBody row={row} currentAccountId={currentAccountId} {...actions} />
        {row.student && <StudentLink {...row.student}/>}
        <footer><span>{row.mentions.map((account) => `@${account.name}${account.confirmedAt ? " 확인" : ""}`).join(" · ") || "전체 공유"}</span>
          {row.canConfirm ? <button className="ghost-button" disabled={isPending} onClick={() => void feedback.run(() => onConfirm(row))} type="button">확인</button> : <span>{confirmed ? "확인 완료" : row.mentions.length ? "확인 대기" : "공유"}</span>}
        </footer>
      </article>;
    })}
  </div>;
}
