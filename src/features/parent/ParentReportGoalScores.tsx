import { attainmentSentence, goalScoreStatus, percent } from "../../entities/parent/report-block-config";
import type { ParentReportAttainment, ParentReportGoalScore } from "../../entities/parent/report-block-models";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./ParentReportGoalScores.module.css";

// Scores are plain text; only pass states use the status badge shape.
const tones = { passed: "done", progress: "progress", pending: "neutral" } as const;

/** Overall attainment as a number plus a sentence; bar length is decorative. The rate is shown once, as the number. */
export function ParentReportAttainmentSummary({ attainment: a }: { attainment: ParentReportAttainment }) {
  return <div className={styles.summary} data-scale={a.scale}>
    {a.rate !== null && <p className={styles.rate}><span>{a.scale === "RUBRIC" ? "목표 도달률" : "평균 도달률"}</span><strong>{percent(a.rate)}</strong></p>}
    <p className={styles.sentence}>{attainmentSentence(a, { withRate: false })}</p>
  </div>;
}

export function ParentReportGoalScores({ items, attainment }: { items: ParentReportGoalScore[]; attainment: ParentReportAttainment }) {
  return <>
    <ParentReportAttainmentSummary attainment={attainment} />
    <ol className={styles.goals}>{items.map(goal => {
      const status = goalScoreStatus(goal, attainment.scale);
      return <li key={goal.goalKey} data-tone={status.tone}>
        <div className={styles.head}><strong>{goal.title}</strong>{status.tone === "neutral" ? <span className={styles.score}>{status.label}</span> : <StatusBadge status={status.label} tone={tones[status.tone]} />}</div>
        {goal.rate !== null && <div className={styles.track} aria-hidden="true"><span style={{ width: percent(goal.rate) }} /></div>}
        {status.detail && <p className={styles.detail}>{status.detail}</p>}
        {goal.comment.trim() && <p className={styles.comment}>{goal.comment}</p>}
      </li>;
    })}</ol>
  </>;
}
