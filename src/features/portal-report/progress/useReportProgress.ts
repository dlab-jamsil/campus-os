import { useEffect, useState } from "react";
import type { ReportPhase } from "../../../entities/report-template/models";
import type { ReportProgress, ReportReviewAccess } from "../../../entities/portal-report/review-models";

export type ReportProgressState = { data: ReportProgress | null; loading: boolean; error: Error | null; reload: () => void };

/** Reads the writing status of one semester and report type, optionally for one class. Counts come from the server. */
export function useReportProgress(access: ReportReviewAccess, semesterId: string | undefined, phase: ReportPhase, classId?: string): ReportProgressState {
  const [data, setData] = useState<ReportProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!semesterId) { setData(null); setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setError(null);
    access.progress({ semesterId, phase, classId, signal: controller.signal })
      .then(next => { if (!controller.signal.aborted) { setData(next); setLoading(false); } })
      .catch((cause: unknown) => { if (!controller.signal.aborted) { setError(cause instanceof Error ? cause : new Error("작성 현황을 불러오지 못했어요.")); setLoading(false); } });
    return () => controller.abort();
  }, [access, semesterId, phase, classId, revision]);
  return { data, loading, error, reload: () => setRevision(value => value + 1) };
}
