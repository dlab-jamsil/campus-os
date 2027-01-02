import { useEffect, useState } from "react";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import { getPracticeSummary, practicePeriod, type PracticeSummaryData } from "../../entities/student/api/practice-summary-repository";
import { isApiError } from "../../shared/api/api-error";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";

export type PracticeScope = { requester: AuthenticatedRequester; scopeKey: string; ownId: string | null; profileId: string | null };

export function usePracticeSummary(scope: PracticeScope | null, selectedId: string | null) {
  const requester = scope?.requester;
  const studentId = scope?.ownId ?? (scope?.profileId === selectedId ? selectedId : null);
  const today = studentId ? getKoreaDateTimeParts().date : "";
  const [revision, setRevision] = useState(0);
  const key = scope && studentId ? JSON.stringify([scope.scopeKey, studentId, today, revision]) : null;
  const [result, setResult] = useState<{ key: string; requester: AuthenticatedRequester; data: PracticeSummaryData | "failed" | "hidden" }>();
  useEffect(() => {
    if (!key || !studentId || !requester) { setResult(undefined); return; }
    const controller = new AbortController();
    getPracticeSummary(requester, studentId, today, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key, requester, data });
    }).catch(error => {
      if (controller.signal.aborted) return;
      const hidden = isApiError(error) && (error.status === 403 || error.status === 404);
      setResult({ key, requester, data: hidden ? "hidden" : "failed" });
    });
    return () => controller.abort();
  }, [requester, key, studentId, today]);
  const data = result?.key === key && result.requester === requester ? result.data : undefined;
  if (!key || data === "hidden") return null;
  return { ...practicePeriod(today), data, retry: () => setRevision(value => value + 1) };
}
