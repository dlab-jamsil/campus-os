import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useEffect, useRef } from "react";
import { CheckCircle2 } from "lucide-react";
import type { OperationLog } from "../../entities/operation/api/operation-log-mapper";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./OperationLogPanel.module.css";

export function OperationRows({
  rows,
  currentAccountId,
  onConfirm,
}: {
  rows: OperationLog[];
  currentAccountId: string;
  onConfirm: (log: OperationLog) => Promise<void>;
}) {
  const feedback = useActionFeedback();
  const feedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const feed = feedRef.current;
    if (feed) feed.scrollTop = feed.scrollHeight;
  }, [rows.length]);

  if (rows.length === 0) {
    return <div className="empty-state">해당 날짜의 기록이 없습니다.</div>;
  }

  return (
    <div className={styles.feed} ref={feedRef}>
      {feedback.notice}
      {[...rows].reverse().map((row) => {
        const isConfirmed = row.mentions.length > 0 && row.mentions.every((account) => account.confirmedAt !== null);
        const isOwn = row.author.id === currentAccountId;
        const occurred = new Date(row.occurredAt);
        return (
          <article className={[styles.message, isOwn ? styles.own : ""].filter(Boolean).join(" ")} data-awaiting={row.mentions.length > 0 && !isConfirmed ? "true" : undefined} key={row.id}>
            <div className={styles.avatar}>{row.author.name.slice(0, 1)}</div>
            <div className={styles.messageMain}>
              <div className={styles.messageHeader}>
                <strong>{row.author.name}</strong>
                <time dateTime={row.occurredAt}>{occurred.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</time>
                <span>{occurred.toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" })}</span>
              </div>
              <div className={styles.bubble}>
                <div><span className={styles.kind}>{row.typeLabel}</span>{row.canConfirm && <StatusBadge status="확인 필요" />}</div>
                <p>{row.content}</p>
                <span className={styles.context}>{row.student ? `${row.student.name} · ${row.categoryLabel}` : row.categoryLabel}</span>
              </div>
              <div className={styles.messageFooter}>
                <div className={styles.mentions}>
                  {row.mentions.map((account) => <span className={account.confirmedAt ? styles.confirmed : ""} key={account.id}>@{account.name}</span>)}
                </div>
                {row.mentions.length === 0 ? <span className={styles.readState}>전체 공유</span> : isConfirmed ? (
                  <span className={styles.readState}><CheckCircle2 size={14} /> 확인 완료</span>
                ) : row.canConfirm ? <button onClick={() => void feedback.run(() => onConfirm(row))} type="button">확인</button> : <span className={styles.readState} data-tone="waiting">확인 대기</span>}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
