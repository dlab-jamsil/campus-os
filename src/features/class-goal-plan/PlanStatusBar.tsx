import type { ClassGoalPlan } from "../../entities/class-goal-plan/model/class-goal-plan";
import { formatKoreaDateTime } from "../../shared/lib/korea-date";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./PlanStatusBar.module.css";

function describe(plan: ClassGoalPlan | null, dirty: boolean) {
  if (plan?.status === "CONFIRMED" && !dirty) {
    return { badge: "확정됨", tone: "done" as const, text: `${plan.confirmedRevision}차 확정 · ${plan.confirmedAt ? formatKoreaDateTime(plan.confirmedAt) : ""}${plan.confirmedByName ? ` · ${plan.confirmedByName}` : ""}` };
  }
  if (plan?.confirmedRevision) {
    return { badge: "수정 중", tone: "progress" as const, text: `마지막 확정은 ${plan.confirmedRevision}차예요. 저장한 뒤 다시 확정하면 ${plan.confirmedRevision + 1}차가 돼요.` };
  }
  return { badge: "확정 전", tone: "warn" as const, text: "목표를 정해 저장한 뒤 확정하면 학기 리포트의 기준이 돼요." };
}

export function PlanStatusBar({ plan, dirty, refreshable, goalCount, notice, saving, confirming, onSave, onConfirm }: {
  plan: ClassGoalPlan | null;
  dirty: boolean;
  refreshable: boolean;
  goalCount: number;
  /** 방금 끝난 저장·확정 결과. 다음 편집이나 실패 때 비운다. */
  notice: string | null;
  saving: boolean;
  confirming: boolean;
  onSave: () => void;
  onConfirm: () => void;
}) {
  const status = describe(plan, dirty);
  const pending = saving || confirming;
  const canConfirm = Boolean(plan) && plan?.status === "DRAFT" && !dirty && goalCount > 0;
  const settled = plan?.status === "CONFIRMED" && !dirty;
  const hint = dirty ? "저장하지 않은 변경이 있어요. 저장한 뒤 확정할 수 있어요."
    : settled && refreshable ? "고른 지표가 바뀌었어요. 저장하면 최신 문구로 바뀌고 다시 확정할 수 있어요."
    : settled ? "고쳐서 저장하면 다음 차수로 다시 확정할 수 있어요."
    : plan?.status === "DRAFT" && goalCount === 0 ? "목표를 하나 이상 넣어야 확정할 수 있어요." : "";
  const nextRevision = (plan?.confirmedRevision ?? 0) + 1;
  return <div className={styles.bar} id="class-goal-status" tabIndex={-1} role="group" aria-label="학습 목표 상태">
    <div className={styles.state}>
      <p className={styles.notice} role="status">{notice}</p>
      <StatusBadge status={status.badge} tone={status.tone} />
      <p>{status.text}</p>
      {hint && <p className={styles.hint} id="class-goal-confirm-hint" data-tone={settled && !refreshable ? "quiet" : undefined}>{hint}</p>}
    </div>
    <div className={styles.actions}>
      {(!settled || refreshable) && <button type="button" className={dirty || (refreshable && !canConfirm) ? "primary-button" : "ghost-button"}
        disabled={pending || !(dirty || refreshable)} onClick={onSave}>{saving ? "저장하는 중…" : "저장"}</button>}
      {!settled
        ? <button type="button" className={canConfirm ? "primary-button" : "ghost-button"} disabled={pending || !canConfirm}
          aria-describedby={hint ? "class-goal-confirm-hint" : undefined} onClick={onConfirm}>
          {confirming ? "확정하는 중…" : `${nextRevision}차로 확정`}
        </button>
        : null}
    </div>
  </div>;
}
