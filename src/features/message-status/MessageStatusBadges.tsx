import type { MessageStatusSummary } from "../../entities/messages/notification-models";
import styles from "./MessageStatusBadges.module.css";
export function MessageStatusBadges({ summary, compact = false }: { summary: MessageStatusSummary | null; compact?: boolean }) {
  if (!summary) return null;
  return <span className={styles.badges} data-compact={compact}><span aria-label={`확인 필요 ${summary.needsConfirmationCount}건`}>{compact ? "확인" : "확인 필요"} {summary.needsConfirmationCount}</span><span aria-label={`실패 ${summary.failedCount}건`}>실패 {summary.failedCount}</span></span>;
}
