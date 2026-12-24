import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { classGoalPlanError } from "../../entities/class-goal-plan/api/class-goal-plan-error";
import type {
  ClassGoalCandidates, ClassGoalConfirmationSummary, ClassGoalPlan, ClassGoalPlanInput, ClassGoalTarget,
} from "../../entities/class-goal-plan/model/class-goal-plan";
import { formatKoreaDateTime } from "../../shared/lib/korea-date";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { IconButton } from "../../shared/ui/IconButton";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { useDiscardConfirmation } from "../../shared/ui/useUnsavedChanges";
import { ClassGoalPlanEditor } from "./ClassGoalPlanEditor";
import styles from "./ClassGoalPlanView.module.css";

export type ClassGoalPlanViewProps = {
  target: ClassGoalTarget;
  className?: string;
  context?: string;
  query: {
    data: { plan: ClassGoalPlan | null; candidates: ClassGoalCandidates | null; confirmations: ClassGoalConfirmationSummary[] };
    isLoading: boolean;
    error: Error | null;
  };
  onRetry: () => void;
  save: { execute: (input: ClassGoalPlanInput) => Promise<unknown>; isPending: boolean };
  confirm: { execute: (input: ClassGoalTarget & { expectedVersion: number }) => Promise<ClassGoalPlan>; isPending: boolean };
  onBack: () => void;
};

/** 담당 강사·관리자가 수업 × 학기 학습 목표를 정하고 확정한다. 서버가 담당 범위를 다시 검증한다. */
export function ClassGoalPlanView({ target, className, context, query, onRetry, save, confirm, onBack }: ClassGoalPlanViewProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const { confirmDiscard } = useDiscardConfirmation();
  const { plan, candidates, confirmations } = query.data;
  const name = className ?? "수업";
  const failure = query.error ? classGoalPlanError(query.error) : null;
  const back = () => confirmDiscard(onBack);
  return <section className={styles.view} aria-labelledby="class-goal-title">
    <header className={styles.header}>
      <IconButton label="시간표로 돌아가기" onClick={back}><ArrowLeft aria-hidden="true" size={18} /></IconButton>
      <div>
        <h2 id="class-goal-title">{name} 학기 학습 목표</h2>
        {context && <p>{context}</p>}
      </div>
    </header>
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {query.isLoading ? <LoadingSkeleton label="학기 학습 목표를 불러오는 중" rows={5} variant="table" />
      : failure?.kind === "forbidden" ? <div className={styles.blocked} role="alert">
        <strong>이 수업의 학습 목표를 열 수 없어요.</strong>
        <p>{failure.message}</p>
        <button type="button" className="ghost-button" onClick={onBack}>시간표로 돌아가기</button>
      </div>
      : query.error ? <AsyncStateNotice error={query.error} message={failure?.kind === "other" ? "학기 학습 목표를 불러오지 못했어요. 잠시 후 다시 불러와 주세요." : failure?.message} isLoading={false} isPending={false} onRetry={onRetry} />
      : <>
        <ClassGoalPlanEditor key={`${plan?.version ?? "new"}`} target={target} className={name} plan={plan} candidates={candidates}
          saving={save.isPending} confirming={confirm.isPending} onSave={save.execute} onConfirm={confirm.execute}
          onReload={() => { setNotice(null); onRetry(); }} onDone={setNotice} />
        {confirmations.length > 0 && <details className={styles.history}>
          <summary>확정 이력 {confirmations.length}건</summary>
          <ol>{confirmations.map(row => <li key={row.revision}>
            <strong>{row.revision}차</strong><span>목표 {row.goalCount}개 · {row.confirmedByName} · {formatKoreaDateTime(row.confirmedAt)}</span>
          </li>)}</ol>
        </details>}
      </>}
  </section>;
}
