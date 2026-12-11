import styles from "./AsyncStateNotice.module.css";
import { ErrorReportCopy } from "./ErrorReportCopy";
import { LoadingSkeleton } from "./LoadingSkeleton";

export function AsyncStateNotice({ error, isLoading, isPending, onRetry }: {
  error: Error | null;
  isLoading: boolean;
  isPending: boolean;
  onRetry?: () => void;
}) {
  if (error) return <div className={styles.error} role="alert"><span>{error.message}</span><div className={styles.actions}>{onRetry && <button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button>}<ErrorReportCopy error={error} /></div></div>;
  if (isLoading) return <LoadingSkeleton />;
  if (isPending) return <div className={styles.status} role="status"><span aria-hidden="true" className={styles.spinner} /> 변경 사항을 저장하는 중</div>;
  return null;
}
