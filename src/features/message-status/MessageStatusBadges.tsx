import type { MessageStatusSummary } from "../../entities/messages/notification-models";
import styles from "./MessageStatusBadges.module.css";

/**
 * Message follow-up counts. Zero counts are hidden. The compact (navigation) form shows only the most urgent
 * count so the menu row keeps the same height as its siblings; every non-zero count stays in the accessible name.
 */
export function MessageStatusBadges({ summary, compact = false }: { summary: MessageStatusSummary | null; compact?: boolean }) {
  if (!summary) return null;
  const failed = summary.failedCount > 0 ? { short: `실패 ${summary.failedCount}`, spoken: `실패 ${summary.failedCount}건` } : null;
  const confirm = summary.needsConfirmationCount > 0 ? { short: `확인 ${summary.needsConfirmationCount}`, long: `확인 필요 ${summary.needsConfirmationCount}`, spoken: `확인 필요 ${summary.needsConfirmationCount}건` } : null;
  if (!failed && !confirm) return null;
  if (compact) {
    const primary = failed ?? confirm!;
    return <span className={styles.badges} data-compact="true" data-tone={failed ? "action" : "neutral"}>
      <span aria-hidden="true">{primary.short}</span>
      <span className="sr-only">{[failed?.spoken, confirm?.spoken].filter(Boolean).join(", ")}</span>
    </span>;
  }
  return <span className={styles.badges}>
    {confirm && <span aria-label={confirm.spoken}>{confirm.long}</span>}
    {failed && <span aria-label={failed.spoken}>{failed.short}</span>}
  </span>;
}
