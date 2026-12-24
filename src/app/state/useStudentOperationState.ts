import { useCallback, useEffect, useState } from "react";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import { getPlannedAbsences } from "../../entities/attendance/api/planned-absence-repository";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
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

// 결석 예정 조회 기간은 서버 상한(양 끝 포함 93일)에 맞춘다.
const plannedAbsenceWindow = () => {
  const from = getKoreaDateTimeParts().date;
  const end = new Date(`${from}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 92);
  return { from, to: end.toISOString().slice(0, 10) };
};

/** 학생 운영 요약에 붙이는 다가올 결석 예정. 출결 변경 권한이 없으면 requester가 null이라 조회하지 않는다. */
export function useStudentPlannedAbsences(requester: AuthenticatedRequester | null, studentId: string | null) {
  const load = useCallback((r: AuthenticatedRequester, signal: AbortSignal) => getPlannedAbsences(r, { ...plannedAbsenceWindow(), studentId: studentId!, status: "ACTIVE", signal }), [studentId]);
  return useOperationQuery(requester, studentId ?? "", load);
}

export function useStudentOperationState(requester: AuthenticatedRequester | null, semesterId: string, studentIds: string[], studentId: string | null, listReady: boolean, plannedAbsenceRequester: AuthenticatedRequester | null = null) {
  const ids = studentIds.join(",");
  const listLoader = useCallback((r: AuthenticatedRequester, signal: AbortSignal) => getOperationSummaries(r, semesterId, { studentIds: ids.split(",") }, signal), [semesterId, ids]);
  const detailLoader = useCallback((r: AuthenticatedRequester, signal: AbortSignal) => getOperationSummaries(r, semesterId, { studentId: studentId! }, signal), [semesterId, studentId]);
  return {
    list: useOperationQuery(requester, semesterId && ids && listReady ? `${semesterId}:${ids}` : "", listLoader),
    detail: useOperationQuery(requester, semesterId && studentId ? `${semesterId}:${studentId}` : "", detailLoader),
    plannedAbsences: useStudentPlannedAbsences(plannedAbsenceRequester, studentId),
    semesterId,
  };
}
export function useReturnAlerts(requester: AuthenticatedRequester | null) {
  const load = useCallback((r: AuthenticatedRequester, signal: AbortSignal) => getReturnAlerts(r, signal), []);
  return useOperationQuery(requester, "return-alerts", load);
}
