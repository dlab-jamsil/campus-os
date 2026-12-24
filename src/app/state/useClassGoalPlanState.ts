import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { classGoalPlanRepository } from "../../entities/class-goal-plan/api/class-goal-plan-repository";
import { classGoalPlanError } from "../../entities/class-goal-plan/api/class-goal-plan-error";
import type {
  ClassGoalCandidates, ClassGoalConfirmationSummary, ClassGoalPlan, ClassGoalPlanInput, ClassGoalTarget,
} from "../../entities/class-goal-plan/model/class-goal-plan";
import type { ApiClient } from "../../shared/api/api-client";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

export type ClassGoalPlanAccess = { requester: ApiClient; scopeKey: string };

export type ClassGoalPlanData = {
  plan: ClassGoalPlan | null;
  candidates: ClassGoalCandidates | null;
  confirmations: ClassGoalConfirmationSummary[];
};

const empty: ClassGoalPlanData = { plan: null, candidates: null, confirmations: [] };
const sameTarget = (a: ClassGoalTarget | null, b: ClassGoalTarget | null) => a?.classId === b?.classId && a?.semesterId === b?.semesterId;

/**
 * 수업 × 학기 학습 목표. 관리자와 강사에게만 연결하고 화면이 대상을 열 때만 읽는다.
 * 서버가 담당 여부를 다시 검증하며, 화면 초안은 편집기에 두고 이 훅은 서버 상태만 가진다.
 */
export function useClassGoalPlanState(access: ClassGoalPlanAccess | null) {
  const requester = access?.requester ?? null;
  const scopeKey = access?.scopeKey ?? null;
  const repository = useMemo(() => requester ? classGoalPlanRepository(requester) : null, [requester]);
  const [target, setTarget] = useState<ClassGoalTarget | null>(null);
  const [data, setData] = useState<ClassGoalPlanData>(empty);
  const [state, setState] = useState<{ isLoading: boolean; error: Error | null }>({ isLoading: false, error: null });
  const [retryKey, setRetryKey] = useState(0);
  const targetRef = useRef(target);

  useEffect(() => { targetRef.current = null; setTarget(null); setData(empty); }, [scopeKey]);

  useEffect(() => {
    if (!repository || !target) return;
    const controller = new AbortController();
    setData(empty);
    setState({ isLoading: true, error: null });
    Promise.all([repository.load(target, controller.signal), repository.candidates(target, controller.signal)])
      .then(async ([plan, candidates]) => {
        const confirmations = plan?.confirmedRevision ? await repository.confirmations(target, controller.signal) : [];
        if (controller.signal.aborted) return;
        setData({ plan, candidates, confirmations });
        setState({ isLoading: false, error: null });
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || (isApiError(cause) && cause.kind === "aborted")) return;
        setState({ isLoading: false, error: cause instanceof Error ? cause : new Error("학기 학습 목표를 불러오지 못했어요.") });
      });
    return () => controller.abort();
  }, [repository, target, retryKey]);

  // 대상을 바꾸는 렌더에서 이전 수업의 결과가 보이지 않도록 같은 배치에서 비운다.
  const open = useCallback((next: ClassGoalTarget | null) => {
    if (sameTarget(targetRef.current, next)) return;
    targetRef.current = next;
    setTarget(next);
    setData(empty);
    setState({ isLoading: next !== null, error: null });
  }, []);
  const retry = useCallback(() => setRetryKey(value => value + 1), []);

  const save = useAsyncCommand(async (input: ClassGoalPlanInput) => {
    if (!repository) throw new Error("학기 학습 목표는 담당 선생님과 관리자만 정할 수 있어요.");
    const plan = await repository.save(input);
    if (sameTarget(targetRef.current, plan)) setData(current => ({ ...current, plan }));
    return plan;
  });
  const confirm = useAsyncCommand(async ({ expectedVersion, ...input }: ClassGoalTarget & { expectedVersion: number }) => {
    if (!repository) throw new Error("학기 학습 목표는 담당 선생님과 관리자만 정할 수 있어요.");
    const plan = await repository.confirm(input, expectedVersion);
    // 확정 스냅샷은 서버가 남긴다. 이력은 다시 읽고 실패해도 확정 결과는 유지한다.
    const confirmations = await repository.confirmations(input).catch(() => null);
    if (sameTarget(targetRef.current, plan)) setData(current => ({ ...current, plan, confirmations: confirmations ?? current.confirmations }));
    return plan;
  });

  return useMemo(() => repository ? {
    target, open, retry, error: classGoalPlanError,
    query: { data, isLoading: state.isLoading, error: state.error },
    commands: { save, confirm },
  } : null, [confirm, data, open, repository, retry, save, state, target]);
}

export type ClassGoalPlanState = NonNullable<ReturnType<typeof useClassGoalPlanState>>;
