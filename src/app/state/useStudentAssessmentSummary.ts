import type { AssessmentAssignment } from "../../entities/testing/assessment-models";
import { useCallback, useEffect, useState } from "react";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import { getStudentAssessmentAssignments } from "../../entities/testing/api/assessment-repository";

export function useStudentAssessmentSummary(requester: AuthenticatedRequester | null, studentId: string | null) {
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision(value => value + 1), []);
  const [result, setResult] = useState({ requester, studentId, data: null as AssessmentAssignment[] | null, isLoading: true, error: null as Error | null });
  useEffect(() => {
    if (!requester || !studentId) return;
    const controller = new AbortController();
    setResult({ requester, studentId, data: null, isLoading: true, error: null });
    getStudentAssessmentAssignments(requester, studentId, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ requester, studentId, data, isLoading: false, error: null });
    }).catch(cause => {
      if (!controller.signal.aborted) setResult({ requester, studentId, data: null, isLoading: false, error: cause instanceof Error ? cause : new Error("최근 진단을 불러오지 못했습니다.") });
    });
    return () => controller.abort();
  }, [requester, studentId, revision]);
  return { ...(requester && studentId && result.requester === requester && result.studentId === studentId ? result : { data: null, isLoading: Boolean(requester && studentId), error: null }), retry, enabled: Boolean(requester && studentId) };
}
