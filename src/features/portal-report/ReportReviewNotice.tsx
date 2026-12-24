import { useId } from "react";
import type { PortalReport } from "../../entities/portal-report/models";
import styles from "./ReportReviewNotice.module.css";

/** Last review comment, read-only. A rejected report labels it as the rejection reason. */
export function ReportReviewNotice({ report }: { report: Pick<PortalReport, "status" | "reviewComment"> }) {
  const titleId = useId();
  if (!report.reviewComment) return null;
  const rejected = report.status === "CHANGES_REQUESTED";
  return <section className={styles.review} data-tone={rejected ? "rejected" : "comment"} aria-labelledby={titleId}>
    <h3 id={titleId}>{rejected ? "반려 사유" : "마지막 검토 의견"}</h3>
    <p className={styles.comment}>{report.reviewComment}</p>
    {rejected && <p className={styles.meta}>내용을 고쳐 저장하면 다시 작성 중 상태가 돼요.</p>}
  </section>;
}
