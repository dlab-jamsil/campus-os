import { useCallback, useEffect, useRef, useState } from "react";
import { changeStudentLifecycle, getSeatHolds, getStudentLifecycle, type LifecycleInput, type StudentLifecycle } from "../../entities/student/api/student-lifecycle-repository";
import type { StudentRequester } from "../../entities/student/api/student-directory-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

export function useStudentLifecycleState(requester: StudentRequester | null, studentId: string | null, canManage: boolean, onChanged: () => void) {
  const [data, setData] = useState<StudentLifecycle | null>(null);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  const current = useRef({ requester, studentId }); current.current = { requester, studentId };
  const loadedRequester = useRef(requester);
  const retry = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    const sameRequester = loadedRequester.current === requester;
    loadedRequester.current = requester;
    setData((previous) => requester && sameRequester && previous?.studentId === studentId ? previous : null); setError(null);
    if (!requester || !studentId) { setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true);
    getStudentLifecycle(requester, studentId, controller.signal).then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((cause: unknown) => { if (!controller.signal.aborted && !(isApiError(cause) && cause.kind === "aborted")) setError(cause instanceof Error ? cause : new Error("재원 상태를 불러오지 못했습니다.")); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [requester, studentId, revision]);
  const change = useAsyncCommand(async (input: LifecycleInput) => {
    if (!requester || !canManage || studentId !== input.studentId) throw new Error("재원 상태를 변경할 권한이 없습니다.");
    const result = await changeStudentLifecycle(requester, input);
    if (current.current.requester === requester && current.current.studentId === input.studentId) {
      setData(result); setError(null); onChanged();
    }
  });
  const seatHolds = useCallback((classId: string, from: string, to: string, signal?: AbortSignal) => {
    if (!requester || !canManage) return Promise.reject(new Error("반의 자리 유지 정보를 조회할 권한이 없습니다."));
    return getSeatHolds(requester, classId, from, to, signal);
  }, [canManage, requester]);
  return { query: { data: data?.studentId === studentId ? data : null, isLoading, error, retry }, change, seatHolds, canManage };
}
