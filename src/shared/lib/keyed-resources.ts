import { useCallback, useEffect, useState } from "react";

/**
 * 목록의 각 항목에 딸린 보조 정보를 항목별로 조회합니다.
 * 일부 실패는 해당 키만 `failed`로 남기고 성공한 값은 유지합니다.
 */
export type KeyedResources<T> = { data: Record<string, T>; failed: string[]; isLoading: boolean; retry: () => void };

export function useKeyedResources<T>(scopeKey: string | null, keys: string[], load: ((key: string, signal: AbortSignal) => Promise<T>) | null): KeyedResources<T> {
  const [data, setData] = useState<Record<string, T>>({});
  const [failed, setFailed] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const retry = useCallback(() => setRetryKey((value) => value + 1), []);
  const joined = [...new Set(keys)].join("\n");
  useEffect(() => {
    setData({}); setFailed([]);
    const ids = joined ? joined.split("\n") : [];
    if (!scopeKey || !load || !ids.length) { setIsLoading(false); return; }
    const controller = new AbortController();
    setIsLoading(true);
    void Promise.allSettled(ids.map((id) => load(id, controller.signal))).then((results) => {
      if (controller.signal.aborted) return;
      const loaded: Record<string, T> = {}; const errors: string[] = [];
      results.forEach((result, index) => { if (result.status === "fulfilled") loaded[ids[index]] = result.value; else errors.push(ids[index]); });
      setData(loaded); setFailed(errors); setIsLoading(false);
    });
    return () => controller.abort();
  }, [joined, load, retryKey, scopeKey]);
  return { data, failed, isLoading, retry };
}
