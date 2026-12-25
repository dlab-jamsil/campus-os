import { reportProgressStatusLabels, type ReportProgressRow } from "../../../entities/portal-report/review-models";
import { StatusBadge } from "../../../shared/ui/StatusBadge";
import { progressDate, progressInstant, progressTones } from "./progress-labels";
import styles from "./ReportProgressPanel.module.css";

const rowAction = (row: ReportProgressRow, canReview: boolean) => row.status === "NOT_STARTED" ? "작성하기" : canReview && row.status === "SUBMITTED" ? "검토하기" : "열기";

/** One line per enrollment: student, report status, due date or review request time, and the action that opens the report. */
export function ReportProgressRows({ rows, phaseLabel, canReview, onOpen }: { rows: ReportProgressRow[]; phaseLabel: string; canReview: boolean; onOpen: (row: ReportProgressRow) => void }) {
  return <ul className={styles.rows} aria-label={`${phaseLabel} 리포트 작성 대상`}>{rows.map(row => <li key={row.enrollmentId} className={styles.row} data-status={row.status}>
    <span className={styles.identity}><strong>{row.studentName}</strong><small>{row.className} · {row.courseName}</small></span>
    <span className={styles.status}><StatusBadge status={reportProgressStatusLabels[row.status]} tone={progressTones[row.status]} />{row.published && row.status !== "PUBLISHED" && <small>공개본 있음</small>}</span>
    <span className={styles.meta}>
      {row.dueDate && <small>예정일 {progressDate(row.dueDate)}</small>}
      {row.status === "SUBMITTED" && row.submittedAt ? <small>검토 요청 {progressInstant(row.submittedAt)}</small> : row.authorName && <small>작성 {row.authorName}</small>}
    </span>
    <span className={styles.action}><button className="ghost-button" type="button" aria-label={`${row.studentName} ${phaseLabel} 리포트 ${rowAction(row, canReview)}`} onClick={() => onOpen(row)}>{rowAction(row, canReview)}</button></span>
  </li>)}</ul>;
}
