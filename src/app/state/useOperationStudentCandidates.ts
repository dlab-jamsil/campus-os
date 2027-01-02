import { useCallback, useEffect, useState } from "react";
import {
  getOperationStudentCandidates,
  type OperationRequester,
  type OperationStudentCandidate,
} from "../../entities/operation/api/operation-log-repository";
import { isApiError } from "../../shared/api/api-error";

export function useOperationStudentCandidates(source: OperationRequester | null, lazy = false) {
  const [data, setData] = useState<OperationStudentCandidate[]>([]);
  const [query, setQuery] = useState("");
  const requester = lazy && !query ? null : source;
  const [resolvedQuery, setResolvedQuery] = useState<string>();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!requester) {
      setResolvedQuery(undefined);
      setData([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setError(null);
      void getOperationStudentCandidates(requester, query, controller.signal)
      .then((students) => {
        if (!controller.signal.aborted) setData(students);
      })
      .catch((cause: unknown) => {
        if (isApiError(cause) && cause.kind === "aborted") return;
        if (!controller.signal.aborted) {
          setError(cause instanceof Error
            ? cause
            : new Error("운영기록 학생 후보를 불러오지 못했습니다."));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) { setResolvedQuery(query); setIsLoading(false); }
      });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, requester, retryKey]);

  const retry = useCallback(() => setRetryKey((key) => key + 1), []);

  return {
    data,
    error,
    isLoading: isLoading || (!!requester && resolvedQuery !== query),
    query,
    retry,
    setQuery,
  };
}
