import { ArrowDown, ArrowUp, Pencil, X } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { GoalDraft, GoalOrigin } from "./goal-draft";
import styles from "./GoalRow.module.css";

const originText: Record<GoalOrigin["state"], string> = {
  current: "",
  updated: "지표가 바뀌었어요. 저장하면 최신 문구로 바뀌어요.",
  missing: "지금은 고를 수 없는 지표예요. 빼고 다시 골라 주세요.",
};

export function GoalRow({ goal, index, count, origin, error, disabled, onMove, onEdit, onRemove }: {
  goal: GoalDraft;
  index: number;
  count: number;
  origin: GoalOrigin | null;
  error?: string;
  disabled: boolean;
  onMove: (offset: -1 | 1) => void;
  onEdit?: () => void;
  onRemove: () => void;
}) {
  const name = goal.title || `목표 ${index + 1}`;
  const notice = error ?? (origin ? originText[origin.state] : "");
  return <li className={styles.row} data-goal-id={goal.id} tabIndex={-1}
    data-invalid={error ? "true" : undefined} data-origin={origin?.state}>
    <span className={styles.order} aria-hidden="true">{index + 1}</span>
    <div className={styles.body}>
      <strong className={styles.title}>{goal.title}</strong>
      <span className={styles.meta}>{origin ? origin.label : "직접 추가"} · {goal.rubric.length}단계</span>
      {goal.description && <p className={styles.description}>{goal.description}</p>}
      <details className={styles.rubric}>
        <summary>채점 단계 보기</summary>
        <ol>{goal.rubric.map(row => <li key={row.level}><b>{row.level}. {row.label}</b>{row.descriptor && <span>{row.descriptor}</span>}</li>)}</ol>
      </details>
      {notice && <p className={styles.notice}>{notice}</p>}
    </div>
    <div className={styles.actions}>
      <IconButton label={`${name} 위로 옮기기`} disabled={disabled || index === 0} onClick={() => onMove(-1)}><ArrowUp aria-hidden="true" size={16} /></IconButton>
      <IconButton label={`${name} 아래로 옮기기`} disabled={disabled || index === count - 1} onClick={() => onMove(1)}><ArrowDown aria-hidden="true" size={16} /></IconButton>
      {onEdit && <IconButton label={`${name} 수정`} disabled={disabled} onClick={onEdit}><Pencil aria-hidden="true" size={16} /></IconButton>}
      <IconButton label={`${name} 빼기`} disabled={disabled} onClick={onRemove}><X aria-hidden="true" size={16} /></IconButton>
    </div>
  </li>;
}
