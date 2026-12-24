import { useEffect, useMemo, useState } from "react";
import { classGoalPlanError } from "../../entities/class-goal-plan/api/class-goal-plan-error";
import type {
  ClassGoalCandidates, ClassGoalPlan, ClassGoalPlanInput, ClassGoalTarget,
} from "../../entities/class-goal-plan/model/class-goal-plan";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { CustomGoalModal } from "./CustomGoalModal";
import { GoalCandidates } from "./GoalCandidates";
import { GoalRow } from "./GoalRow";
import { PlanStatusBar } from "./PlanStatusBar";
import {
  candidateGroups, draftFromCandidate, draftFromPlan, GOAL_LIMIT, goalOrigin, INTRO_LIMIT, sameDraft, sourceKey, toInput, type GoalDraft,
} from "./goal-draft";
import styles from "./ClassGoalPlanEditor.module.css";

type Failure = ReturnType<typeof classGoalPlanError> & { action: "save" | "confirm" };

/** 조작 뒤 초점을 둘 곳. 목표 행은 data-goal-id, 그 밖은 요소 id로 찾는다. */
type FocusTarget = { goal: string } | { id: string };

export function ClassGoalPlanEditor({ target, className, plan, candidates, saving, confirming, notice, onSave, onConfirm, onReload, onDone, onClearNotice }: {
  target: ClassGoalTarget;
  className: string;
  plan: ClassGoalPlan | null;
  candidates: ClassGoalCandidates | null;
  saving: boolean;
  confirming: boolean;
  onSave: (input: ClassGoalPlanInput) => Promise<unknown>;
  onConfirm: (input: ClassGoalTarget & { expectedVersion: number }) => Promise<ClassGoalPlan>;
  onReload: () => void;
  /** 마지막 저장·확정 결과. 상태 바 안에 표시하고 편집하거나 실패하면 지운다. */
  notice: string | null;
  onDone: (message: string) => void;
  onClearNotice: () => void;
}) {
  const saved = useMemo(() => draftFromPlan(plan), [plan]);
  const [draft, setDraft] = useState(saved);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [editing, setEditing] = useState<GoalDraft | "new" | null>(null);
  const confirm = useConfirmation();
  const feedback = useCommandFeedback();
  const groups = useMemo(() => candidateGroups(candidates), [candidates]);
  const origins = draft.goals.map(goal => goalOrigin(goal, groups));
  const dirty = !sameDraft(draft, saved);
  const refreshable = origins.some(origin => origin?.state === "updated");
  const pending = saving || confirming;
  const { confirmDiscard } = useUnsavedChanges(dirty || pending);
  const selected = new Set(draft.goals.flatMap(goal => goal.source ? [sourceKey(goal.source)] : []));
  const full = draft.goals.length >= GOAL_LIMIT;

  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
  useEffect(() => {
    if (!focusTarget) return;
    const frame = requestAnimationFrame(() => {
      const element = "goal" in focusTarget
        ? document.querySelector<HTMLElement>(`[data-goal-id="${CSS.escape(focusTarget.goal)}"]`)
        : document.getElementById(focusTarget.id);
      element?.focus({ preventScroll: true });
      element?.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusTarget]);
  // 같은 대상이라도 새 객체로 넣어 다시 초점을 옮긴다.
  const focus = (next: FocusTarget) => setFocusTarget({ ...next });

  const change = (goals: GoalDraft[]) => { setDraft(current => ({ ...current, goals })); setFailure(null); onClearNotice(); };
  const add = (goal: GoalDraft) => { change([...draft.goals, goal]); focus({ goal: goal.id }); };
  const remove = (index: number) => {
    const neighbor = draft.goals[index + 1] ?? draft.goals[index - 1];
    change(draft.goals.filter((_, i) => i !== index));
    focus(neighbor ? { goal: neighbor.id } : { id: "class-goal-empty" });
  };
  const move = (index: number, offset: -1 | 1) => {
    const goals = [...draft.goals];
    [goals[index], goals[index + offset]] = [goals[index + offset], goals[index]];
    change(goals);
  };
  const fail = (cause: unknown, action: Failure["action"]) => {
    feedback?.handled(cause);
    onClearNotice();
    const next = { ...classGoalPlanError(cause), action };
    setFailure(next);
    // 목표 행 오류는 상단 요약을 알리고 첫 오류 행으로, 그 밖의 실패는 상단 안내로 초점을 옮긴다.
    const first = next.kind === "input" ? draft.goals[Math.min(...next.goalIndexes)] : undefined;
    focus(first ? { goal: first.id } : { id: "class-goal-failure" });
  };
  const save = async () => {
    if (pending) return;
    setFailure(null);
    try {
      await onSave({ ...target, version: plan?.version ?? null, ...toInput(draft) });
      onDone("학습 목표를 저장했어요.");
    } catch (cause) { fail(cause, "save"); }
  };
  const confirmPlan = async () => {
    if (!plan || pending) return;
    const revision = plan.confirmedRevision + 1;
    const accepted = await confirm({
      title: `${className} 학습 목표를 확정할까요?`,
      description: `목표 ${plan.goals.length}개와 수업 소개를 ${revision}차로 확정해요. 확정한 내용은 학기 리포트의 기준이 되고, 고치면 다음 차수로 다시 확정해요.`,
      confirmLabel: `${revision}차로 확정`, destructive: false,
    });
    if (!accepted) return;
    setFailure(null);
    try {
      await onConfirm({ ...target, expectedVersion: plan.version });
      onDone(`${revision}차로 확정했어요.`);
    } catch (cause) { fail(cause, "confirm"); }
  };
  const reload = () => confirmDiscard(onReload, { description: "최신 내용을 불러오면 입력한 내용이 사라져요.", confirmLabel: "최신 내용 불러오기" });
  const errorFor = (index: number) => failure?.goalIndexes.includes(index) ? failure.message : undefined;
  const rowFailure = failure?.kind === "input" && failure.goalIndexes.length > 0;
  const failureText = failure && (rowFailure
    ? `${failure.action === "confirm" ? "확정하지" : "저장하지"} 못했어요. 표시한 목표 ${failure.goalIndexes.length}개를 확인해 주세요.`
    : failure.message);

  return <div className={styles.editor}>
    <PlanStatusBar plan={plan} dirty={dirty} refreshable={refreshable} goalCount={draft.goals.length} notice={notice}
      saving={saving} confirming={confirming} onSave={save} onConfirm={confirmPlan} />
    {failure && <div className={styles.failure} role="alert" id="class-goal-failure" tabIndex={-1}>
      <span>{failureText}</span>
      {(failure.kind === "conflict" || failure.code === "CLASS_GOAL_KEY_UNKNOWN") && <button type="button" className="ghost-button" onClick={reload}>최신 내용 불러오기</button>}
    </div>}
    <div className={styles.layout}>
      <div className={styles.main}>
        <section className={styles.intro}>
          <h3 id="class-goal-intro-label">수업 소개</h3>
          <textarea aria-labelledby="class-goal-intro-label" rows={4} maxLength={INTRO_LIMIT} value={draft.intro} disabled={pending}
            aria-invalid={failure?.introInvalid ? true : undefined}
            placeholder="이번 학기에 무엇을 배우고 만드는지 보호자가 읽을 수 있게 적어 주세요."
            onChange={event => { const intro = event.target.value; setDraft(current => ({ ...current, intro })); setFailure(null); onClearNotice(); }} />
          <small>{draft.intro.length.toLocaleString()} / {INTRO_LIMIT.toLocaleString()}자</small>
        </section>
        <section className={styles.goals} aria-labelledby="class-goal-selected">
          <header><h3 id="class-goal-selected">이번 학기 목표</h3><span>{draft.goals.length} / {GOAL_LIMIT}개</span></header>
          {draft.goals.length === 0
            ? <p className={styles.empty} id="class-goal-empty" tabIndex={-1}>아직 고른 목표가 없어요. 목표 후보에서 고르거나 직접 추가해 주세요.</p>
            : <ol className={styles.list}>{draft.goals.map((goal, index) => <GoalRow key={goal.id} goal={goal} index={index} count={draft.goals.length}
              origin={origins[index]} error={errorFor(index)} disabled={pending}
              onMove={offset => move(index, offset)} onEdit={goal.source ? undefined : () => setEditing(goal)}
              onRemove={() => remove(index)} />)}</ol>}
        </section>
      </div>
      <GoalCandidates groups={groups} selected={selected} full={full} disabled={pending}
        onPick={(set, item) => add(draftFromCandidate(set, item))} onCustom={() => setEditing("new")} />
    </div>
    {editing && <CustomGoalModal initial={editing === "new" ? undefined : editing} onClose={() => setEditing(null)}
      onSubmit={content => {
        if (editing === "new") add({ id: `custom:${Date.now()}`, source: null, weight: 1, ...content });
        else { change(draft.goals.map(goal => goal.id === editing.id ? { ...goal, ...content } : goal)); focus({ goal: editing.id }); }
        setEditing(null);
      }} />}
  </div>;
}
