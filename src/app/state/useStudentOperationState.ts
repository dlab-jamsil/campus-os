import { useCallback, useEffect, useState } from "react";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import { getOperationSummaries, getReturnAlerts, type OperationQuery } from "../../entities/student/api/student-operation-repository";

function useOperationQuery<T>(requester: AuthenticatedRequester | null, key: string, load: (requester: AuthenticatedRequester, signal: AbortSignal) => Promise<T>): OperationQuery<T> {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ requester: AuthenticatedRequester | null; key: string; data: T | null; error: Error | null; isLoading: boolean }>({ requester: null, key: "", data: null, error: null, isLoading: false });
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    if (!requester || !key) return;
    const controller = new AbortController();
    setResult({ requester, key, data: null, error: null, isLoading: true });
    load(requester, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ requester, key, data, error: null, isLoading: false });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ requester, key, data: null, error: error instanceof Error ? error : new Error("요약을 불러오지 못했습니다."), isLoading: false });
    });
    return () => controller.abort();
  }, [requester, key, revision, load]);
  return { ...(requester && key && result.requester === requester && result.key === key ? result : { data: null, error: null, isLoading: Boolean(requester && key) }), retry };
}

export function useStudentOperationState(requester: AuthenticatedRequester | null, semesterId: string, studentIds: string[], studentId: string | null, listReady: boolean) {
  const ids = studentIds.join(",");
  const listLoader = useCallback((r: AuthenticatedRequester, signal: AbortSignal) => getOperationSummaries(r, semesterId, { studentIds: ids.split(",") }, signal), [semesterId, ids]);
  const detailLoader = useCallback((r: AuthenticatedRequester, signal: AbortSignal) => getOperationSummaries(r, semesterId, { studentId: studentId! }, signal), [semesterId, studentId]);
  return {
    list: useOperationQuery(requester, semesterId && ids && listReady ? `${semesterId}:${ids}` : "", listLoader),
    detail: useOperationQuery(requester, semesterId && studentId ? `${semesterId}:${studentId}` : "", detailLoader),
    semesterId,
  };
}
export function useReturnAlerts(requester: AuthenticatedRequester | null) {
  const load = useCallback((r: AuthenticatedRequester, signal: AbortSignal) => getReturnAlerts(r, signal), []);
  return useOperationQuery(requester, "return-alerts", load);
}
