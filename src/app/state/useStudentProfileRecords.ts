import { useCallback, useEffect, useState } from "react";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import { getStudentProfileRecords, type StudentProfileRecordKind, type StudentProfileRecords } from "../../entities/student/api/student-profile-repository";

const empty: StudentProfileRecords = { items: [], page: 0, totalPages: 0, totalElements: 0 };
export function useStudentProfileRecords(requester: AuthenticatedRequester | null, studentId: string | null, kind: StudentProfileRecordKind) {
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState({ requester, owner: "", data: empty, isLoading: false, error: null as Error | null });
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => setPage(0), [studentId, requester]);
  useEffect(() => {
    if (!requester || !studentId) { setResult({ requester, owner: "", data: empty, isLoading: false, error: null }); return; }
    const controller = new AbortController();
    setResult({ requester, owner: studentId, data: empty, isLoading: true, error: null });
    getStudentProfileRecords(requester, studentId, kind, page, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ requester, owner: studentId, data, isLoading: false, error: null });
    }).catch(cause => {
      if (!controller.signal.aborted) setResult({ requester, owner: studentId, data: empty, isLoading: false, error: cause instanceof Error ? cause : new Error("기록을 불러오지 못했습니다.") });
    });
    return () => controller.abort();
  }, [requester, studentId, kind, page, revision]);
  return { ...(requester && result.requester === requester && result.owner === studentId ? result : { data: empty, isLoading: Boolean(requester && studentId), error: null }), retry, setPage };
}
