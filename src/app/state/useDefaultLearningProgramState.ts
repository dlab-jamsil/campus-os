import { useCallback, useEffect, useRef, useState } from "react";
import type { CourseRequester } from "../../entities/course/api/course-roadmap-repository";
import { getDefaultLearningProgram, setDefaultLearningProgram, type DefaultLearningProgram } from "../../entities/course/api/default-learning-program-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

export function useDefaultLearningProgramState(requester: CourseRequester | null, canManage: boolean, scopeKey: string | null) {
  const [data, setData] = useState<DefaultLearningProgram | null>(null);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const scopeRef = useRef({ requester, scopeKey });
  scopeRef.current = { requester, scopeKey };
  const retry = useCallback(() => setRetryKey((key) => key + 1), []);
  useEffect(() => {
    setData(null); setError(null);
    if (!requester || !canManage) { setLoading(false); return; }
    const controller = new AbortController(); setLoading(true);
    getDefaultLearningProgram(requester, controller.signal)
      .then((saved) => { if (!controller.signal.aborted) setData(saved); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("기본 로드맵을 불러오지 못했습니다.")); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [canManage, requester, retryKey, scopeKey]);
  const command = useAsyncCommand(async (programId: string | null): Promise<void> => {
    if (!requester || !canManage || !data) throw new Error("기본 로드맵의 최신 정보와 관리자 권한이 필요합니다.");
    const isCurrent = () => scopeRef.current.requester === requester && scopeRef.current.scopeKey === scopeKey;
    try {
      const saved = await setDefaultLearningProgram(requester, { ...data, programId });
      if (isCurrent()) { setData(saved); setError(null); }
    } catch (cause) {
      if (isCurrent() && isApiError(cause) && cause.status === 409) retry();
      throw cause;
    }
  });
  return { query: { data, isLoading, error, retry }, command };
}
