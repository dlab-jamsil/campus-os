import { reportItemTextLimit, reportTextLimit } from "../../../entities/portal-report/block-content";
import { FormField, TextareaControl } from "../../../shared/ui/FormControls";
import type { BlockInputProps } from "./block-input-types";
import styles from "./ReportBlockInputs.module.css";

const count = (value: string, max: number) => <small className={styles.count} data-invalid={value.trim().length > max || undefined}>{value.trim().length.toLocaleString("ko-KR")}/{max.toLocaleString("ko-KR")}자</small>;

export function TextBlockInput({ block, onChange, section, document, label, disabled, invalid }: BlockInputProps<"TEXT" | "INTERNAL_NOTE" | "CLASS_INTRO">) {
  const max = block.type === "TEXT" ? section?.config.maxLength ?? reportTextLimit : reportTextLimit;
  const intro = block.type === "CLASS_INTRO" ? document.goalPlanIntro : "";
  return <>
    <div className={styles.field}><FormField label={`${label} 내용`}><TextareaControl rows={block.type === "INTERNAL_NOTE" ? 3 : 5} value={block.value.text} disabled={disabled} placeholder={section?.config.placeholder} aria-invalid={invalid("text") || undefined} onChange={event => onChange({ ...block.value, text: event.target.value })} /></FormField>{count(block.value.text, max)}</div>
    {block.type === "CLASS_INTRO" && intro && block.value.text !== intro && <div className={styles.row}><p className={styles.meta}>수업 학습 목표의 소개와 다르게 고쳐 썼어요.</p><button type="button" className="ghost-button" disabled={disabled} onClick={() => onChange({ ...block.value, text: intro })}>수업 소개로 되돌리기</button></div>}
  </>;
}

export function GoalListBlock({ block, onChange, section, label, disabled, invalid }: BlockInputProps<"GOAL_LIST">) {
  return <>
    {block.value.goals.length ? <ol className={styles.goals}>{block.value.goals.map(goal => <li key={goal.goalKey}><strong>{goal.title}</strong>{goal.description && <p className={styles.meta}>{goal.description}</p>}</li>)}</ol>
      : <p className={styles.meta}>확정된 수업 학기 학습 목표가 없어요. 수업 화면에서 목표를 확정하면 새 리포트에 들어가요.</p>}
    {section?.config.allowStudentNote && <div className={styles.field}><FormField label={`${label} · 학생별 한마디`}><TextareaControl rows={3} value={block.value.studentNote} disabled={disabled} aria-invalid={invalid("studentNote") || undefined} onChange={event => onChange({ ...block.value, studentNote: event.target.value })} /></FormField>{count(block.value.studentNote, reportItemTextLimit)}</div>}
  </>;
}

export function AttendanceBlock({ document }: BlockInputProps<"ATTENDANCE">) {
  const summary = document.metrics?.attendance;
  if (!document.period) return <p className={styles.meta}>집계 기간을 정하면 공개할 때 그 기간의 출결을 모아 보여 줘요.</p>;
  return <div className={styles.stack}>
    <p className={styles.meta}>공개할 때 {document.period.from} ~ {document.period.through} 출결을 다시 모아 고정해요. 아래는 마지막 계산 결과예요.</p>
    {summary ? <dl className={styles.facts}><div><dt>정규 회차</dt><dd>{summary.total}회</dd></div><div><dt>출석</dt><dd>{summary.present}회</dd></div><div><dt>지각</dt><dd>{summary.late}회</dd></div><div><dt>결석</dt><dd>{summary.absent}회</dd></div><div><dt>미확인</dt><dd>{summary.unconfirmed}회</dd></div></dl> : <p className={styles.meta}>아직 계산한 출결이 없어요.</p>}
  </div>;
}
