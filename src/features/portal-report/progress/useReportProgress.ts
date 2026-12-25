import { useEffect, useState } from "react";
import type { ReportPhase } from "../../../entities/report-template/models";
import type { ReportProgress, ReportReviewAccess } from "../../../entities/portal-report/review-models";

/** `classId` is the class the shown data was read for (undefined for all classes), so a stale answer is never mistaken for another filter. */
export type ReportProgressState = { data: ReportProgress | null; classId: string | undefined; loading: boolean; error: Error | null; reload: () => void };

/** Reads the writing status of one semester and report type, optionally for one class. Counts come from the server. */
export function useReportProgress(access: ReportReviewAccess, semesterId: string | undefined, phase: ReportPhase, classId?: string): ReportProgressState {
  const [result, setResult] = useState<{ data: ReportProgress; classId: string | undefined } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!semesterId) { setResult(null); setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setError(null);
    access.progress({ semesterId, phase, classId, signal: controller.signal })
      .then(next => { if (!controller.signal.aborted) { setResult({ data: next, classId }); setLoading(false); } })
      .catch((cause: unknown) => { if (!controller.signal.aborted) { setError(cause instanceof Error ? cause : new Error("작성 현황을 불러오지 못했어요.")); setLoading(false); } });
    return () => controller.abort();
  }, [access, semesterId, phase, classId, revision]);
  return { data: result?.data ?? null, classId: result?.classId, loading, error, reload: () => setRevision(value => value + 1) };
}
