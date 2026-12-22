import { useCallback, useEffect, useRef, useState } from "react";
import type { AssessmentAnswerInput, AssessmentAssignment, AssessmentAttempt, AssessmentDetail, AssessmentDraftInput, ManagedAssessment } from "../../entities/testing/assessment-models";
import {
  assignAssessment, createAssessment, deactivateAssessment, getAssessmentAttempt, getAssessmentDetail, getAssessmentReviews, getMyAssessmentAssignments,
  getManagedAssessments, publishAssessment, reviewAssessmentAnswer,
  saveAssessmentAnswer, saveAssessmentDraft, startAssessment, submitAssessment, type AssessmentRequester,
} from "../../entities/testing/api/assessment-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

export type AssessmentAccess = { requester: AssessmentRequester | null; scopeKey: string | null; mode: "author" | "student" };
const asError = (cause: unknown, fallback: string) => cause instanceof Error ? cause : new Error(fallback);

export function useTestingState(onNotify: (message: string) => void, access: AssessmentAccess) {
  const { requester, scopeKey, mode } = access;
  const [managed, setManaged] = useState<ManagedAssessment[]>([]);
  const [assignments, setAssignments] = useState<AssessmentAssignment[]>([]);
  const [reviews, setReviews] = useState<AssessmentAttempt[]>([]);
  const [activeDetail, setActiveDetail] = useState<AssessmentDetail | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<AssessmentAttempt | null>(null);
  const activeAttemptRef = useRef<AssessmentAttempt | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const generationRef = useRef(0);
  const retry = useCallback(() => setRetryKey((key) => key + 1), []);
  const storeActiveAttempt = useCallback((attempt: AssessmentAttempt | null) => {
    activeAttemptRef.current = attempt;
    setActiveAttempt(attempt);
  }, []);

  const reload = useCallback(async () => {
    if (!requester) return;
    if (mode === "student") {
      const rows = await getMyAssessmentAssignments(requester);
      setAssignments(rows);
    }
    else {
      const [nextManaged, nextReviews] = await Promise.all([getManagedAssessments(requester), getAssessmentReviews(requester)]);
      setManaged(nextManaged); setReviews(nextReviews);
    }
    setError(null);
  }, [mode, requester]);

  useEffect(() => {
    const generation = ++generationRef.current;
    if (!requester || !scopeKey) {
      setManaged([]); setAssignments([]); setReviews([]); setActiveDetail(null); storeActiveAttempt(null); setIsLoading(false); setError(null);
      return;
    }
    const controller = new AbortController();
    setIsLoading(true); setError(null); setActiveDetail(null); storeActiveAttempt(null);
    const request = mode === "student"
      ? getMyAssessmentAssignments(requester, controller.signal).then(async (assignmentRows) => {
        if (generationRef.current !== generation) return;
        setAssignments(assignmentRows);
        const active = assignmentRows.find((item) => item.status === "IN_PROGRESS" && item.attemptId);
        if (!active?.attemptId) return;
        const [detail, attempt] = await Promise.all([getAssessmentDetail(requester, active.assessmentId, controller.signal), getAssessmentAttempt(requester, active.attemptId, controller.signal)]);
        if (generationRef.current === generation) { setActiveDetail(detail); storeActiveAttempt(attempt); }
      })
      : Promise.all([getManagedAssessments(requester, controller.signal), getAssessmentReviews(requester, controller.signal)]).then(([rows, reviewRows]) => { if (generationRef.current === generation) { setManaged(rows); setReviews(reviewRows); } });
    request.catch((cause: unknown) => {
      if (controller.signal.aborted || (isApiError(cause) && cause.kind === "aborted")) return;
      if (generationRef.current === generation) setError(asError(cause, "진단 테스트를 불러오지 못했습니다."));
    }).finally(() => { if (!controller.signal.aborted && generationRef.current === generation) setIsLoading(false); });
    return () => controller.abort();
  }, [mode, requester, retryKey, scopeKey, storeActiveAttempt]);

  const refreshOnConflict = async (cause: unknown) => {
    if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined);
  };
  const create = useAsyncCommand(async (input: AssessmentDraftInput) => {
    if (!requester || mode !== "author") throw new Error("진단 테스트 작성 권한이 없습니다.");
    const saved = await createAssessment(requester, input);
    setManaged((current) => [saved, ...current]); onNotify("진단 테스트 초안을 만들었습니다."); return saved;
  });
  const saveDraft = useAsyncCommand(async ({ assessmentId, input }: { assessmentId: string; input: AssessmentDraftInput }) => {
    if (!requester || mode !== "author") throw new Error("진단 테스트 작성 권한이 없습니다.");
    try {
      const saved = await saveAssessmentDraft(requester, assessmentId, input);
      setManaged((current) => current.map((item) => item.id === saved.id ? saved : item)); onNotify("진단 테스트 초안을 저장했습니다."); return saved;
    } catch (cause) { await refreshOnConflict(cause); throw cause; }
  });
  const publish = useAsyncCommand(async (input: { assessmentId: string; assessmentVersionId: string; version: number; draftVersion: number }) => {
    if (!requester || mode !== "author") throw new Error("진단 테스트 게시 권한이 없습니다.");
    try {
      const saved = await publishAssessment(requester, input);
      setManaged((current) => current.map((item) => item.id === saved.id ? saved : item)); onNotify("진단 테스트를 게시했습니다."); return saved;
    } catch (cause) { await refreshOnConflict(cause); throw cause; }
  });
  const deactivate = useAsyncCommand(async ({ assessmentId, version }: { assessmentId: string; version: number }) => {
    if (!requester || mode !== "author") throw new Error("진단 테스트 관리 권한이 없습니다.");
    try { await deactivateAssessment(requester, assessmentId, version); await reload(); onNotify("진단 테스트를 보관했습니다."); }
    catch (cause) { await refreshOnConflict(cause); throw cause; }
  });
  const start = useAsyncCommand(async (assessmentId: string) => {
    if (!requester || mode !== "student") throw new Error("진단 테스트 응시 권한이 없습니다.");
    const generation = generationRef.current;
    const attempt = await startAssessment(requester, assessmentId);
    if (generation !== generationRef.current) throw new Error("응시 화면이 변경되었습니다.");
    if (attempt.status !== "IN_PROGRESS") {
      retry();
      throw new Error("응시가 종료되었습니다. 배정 목록을 다시 불러옵니다.");
    }
    setAssignments((rows) => rows.map((row) => row.id === attempt.assignmentId
      ? { ...row, status: "IN_PROGRESS", attemptId: attempt.id, attemptStatus: attempt.status, startedAt: attempt.startedAt, expiresAt: attempt.expiresAt }
      : row));
    const detail = await getAssessmentDetail(requester, assessmentId);
    if (generation !== generationRef.current) throw new Error("응시 화면이 변경되었습니다.");
    setActiveDetail(detail);
    storeActiveAttempt(attempt);
    return { detail, attempt };
  });
  const assign = useAsyncCommand(async (input: { assessmentId: string; studentId: string; availableFrom?: string | null; dueAt?: string | null }) => {
    if (!requester || mode !== "author") throw new Error("진단 테스트 배정 권한이 없습니다.");
    const saved = await assignAssessment(requester, input); onNotify(`${saved.assessmentTitle} 테스트를 배정했습니다.`); return saved;
  });
  const saveAnswer = useAsyncCommand(async (input: AssessmentAnswerInput) => {
    const current = activeAttemptRef.current;
    const generation = generationRef.current;
    if (!requester || mode !== "student" || !current || current.status !== "IN_PROGRESS") throw new Error("진행 중인 응시가 없습니다.");
    try {
      const saved = await saveAssessmentAnswer(requester, current.id, { ...input, version: current.version });
      if (generation !== generationRef.current || activeAttemptRef.current?.id !== current.id) throw new Error("응시 화면이 변경되었습니다.");
      storeActiveAttempt(saved);
      if (saved.status === "EXPIRED") throw new Error("시간이 종료되었습니다. 마지막으로 저장된 답안이 반영됩니다.");
      return saved;
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) {
        const latest = await getAssessmentAttempt(requester, current.id);
        if (generation === generationRef.current && activeAttemptRef.current?.id === current.id) storeActiveAttempt(latest);
      }
      throw cause;
    }
  });
  const submit = useAsyncCommand(async (submittedAnswers?: AssessmentAnswerInput[]) => {
    const currentAttempt = activeAttemptRef.current;
    if (!requester || !currentAttempt) throw new Error("진행 중인 응시가 없습니다.");
    try {
      const saved = await submitAssessment(requester, currentAttempt.id, currentAttempt.version, submittedAnswers);
      storeActiveAttempt(saved); onNotify(saved.status === "GRADED" ? "진단 테스트 채점이 완료되었습니다." : "진단 테스트를 제출했습니다. 코드 답안을 검토하고 있습니다."); return saved;
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) storeActiveAttempt(await getAssessmentAttempt(requester, currentAttempt.id));
      throw cause;
    }
  });
  const refreshAttempt = useCallback(async () => {
    const currentAttempt = activeAttemptRef.current;
    if (!requester || !currentAttempt) throw new Error("진행 중인 응시가 없습니다.");
    const saved = await getAssessmentAttempt(requester, currentAttempt.id);
    // Ignore a late refresh after an answer, submission or navigation changed the attempt.
    if (activeAttemptRef.current === currentAttempt) storeActiveAttempt(saved);
    return saved;
  }, [requester, storeActiveAttempt]);
  const review = useAsyncCommand(async (input: { attemptId: string; questionId: string; awardedPoints: number; correct: boolean | null; version: number }) => {
    if (!requester || mode !== "author") throw new Error("진단 테스트 검토 권한이 없습니다.");
    try {
      const saved = await reviewAssessmentAnswer(requester, input);
      setReviews((current) => saved.status === "GRADED" ? current.filter((item) => item.id !== saved.id) : current.map((item) => item.id === saved.id ? saved : item));
      onNotify(saved.status === "GRADED" ? "응시 검토를 완료했습니다." : "문항 검토를 저장했습니다."); return saved;
    } catch (cause) { if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined); throw cause; }
  });
  const closeAttempt = useCallback(() => { setActiveDetail(null); storeActiveAttempt(null); }, [storeActiveAttempt]);

  return {
    query: { data: { managed, assignments, reviews, activeDetail, activeAttempt }, isLoading, error, retry, closeAttempt, refreshAttempt },
    commands: { create, saveDraft, publish, deactivate, assign, start, saveAnswer, submit, review },
  };
}
