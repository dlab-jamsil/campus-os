import { CircleAlert } from "lucide-react";
import styles from "./AsyncStateNotice.module.css";
import { ErrorReportCopy } from "./ErrorReportCopy";
import { LoadingSkeleton } from "./LoadingSkeleton";

/**
 * Shared load/save state for a region. The error banner spans its container like the neighbouring cards and keeps
 * its recovery actions (retry, copy error details) inside the banner on the right.
 */
export function AsyncStateNotice({ className, error, isLoading, isPending, onRetry, message, retryLabel = "다시 불러오기" }: {
  /** Placement only (e.g. spacing in a flow layout); the banner look stays shared. */
  className?: string;
  error: Error | null;
  isLoading: boolean;
  isPending: boolean;
  onRetry?: () => void;
  /** Text shown instead of error.message when the region describes the failure itself. */
  message?: string;
  retryLabel?: string;
}) {
  if (error) return <div className={[styles.error, className].filter(Boolean).join(" ")} role="alert">
    <span className={styles.message}><CircleAlert aria-hidden="true" size={16} /><span>{message ?? error.message}</span></span>
    <div className={styles.actions}>{onRetry && <button className="ghost-button" onClick={onRetry} type="button">{retryLabel}</button>}<ErrorReportCopy error={error} /></div>
  </div>;
  if (isLoading) return <LoadingSkeleton />;
  if (isPending) return <div className={[styles.status, className].filter(Boolean).join(" ")} role="status"><span aria-hidden="true" className={styles.spinner} /> 변경 사항을 저장하는 중</div>;
  return null;
}
