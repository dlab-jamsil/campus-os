import { useEffect, useRef, useState } from "react";
import type { ReportPhase } from "../../../entities/report-template/models";
import type { ReportProgress, ReportReviewAccess } from "../../../entities/portal-report/review-models";

/**
 * `classId` is the class the shown data was read for (undefined for all classes), so a stale answer is never mistaken for another filter.
 * `reload` resolves true only when a read started at or after the call succeeds.
 */
export type ReportProgressState = { data: ReportProgress | null; classId: string | undefined; loading: boolean; error: Error | null; reload: () => Promise<boolean> };

/** Reads the writing status of one semester and report type, optionally for one class. Counts come from the server. */
export function useReportProgress(access: ReportReviewAccess, semesterId: string | undefined, phase: ReportPhase, classId?: string): ReportProgressState {
  const [result, setResult] = useState<{ data: ReportProgress; classId: string | undefined } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  const latestRevision = useRef(0);
  const waiters = useRef<{ revision: number; resolve: (ok: boolean) => void }[]>([]);
  useEffect(() => {
    const settle = (ok: boolean) => {
      const ready = waiters.current.filter(item => item.revision <= revision);
      waiters.current = waiters.current.filter(item => item.revision > revision);
      for (const item of ready) item.resolve(ok);
    };
    if (!semesterId) { setResult(null); setLoading(false); settle(false); return; }
    const controller = new AbortController();
    setLoading(true); setError(null);
    access.progress({ semesterId, phase, classId, signal: controller.signal })
      .then(next => { if (!controller.signal.aborted) { setResult({ data: next, classId }); setLoading(false); settle(true); } })
      .catch((cause: unknown) => { if (!controller.signal.aborted) { setError(cause instanceof Error ? cause : new Error("작성 현황을 불러오지 못했어요.")); setLoading(false); settle(false); } });
    return () => controller.abort();
  }, [access, semesterId, phase, classId, revision]);
  // A filter change aborts the read a caller is waiting for; the new read answers it instead.
  useEffect(() => () => { for (const item of waiters.current) item.resolve(false); waiters.current = []; }, []);
  const reload = () => new Promise<boolean>(resolve => {
    latestRevision.current += 1;
    waiters.current.push({ revision: latestRevision.current, resolve });
    setRevision(latestRevision.current);
  });
  return { data: result?.data ?? null, classId: result?.classId, loading, error, reload };
}
