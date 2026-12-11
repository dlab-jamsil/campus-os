import { useCallback, useEffect, useState } from "react";
import type { LoadMyLearning, MyLearning } from "../../entities/lesson/my-learning";

/** 학생 교안 목록의 진도. 불러오는 중, 실패, 결과를 구분해 "진도 확인 중…"에 멈추지 않게 합니다. */
export function useMyLearning(load: LoadMyLearning | undefined, revision: unknown) {
  const [data, setData] = useState<MyLearning | null>(null);
  const [loading, setLoading] = useState(Boolean(load));
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    if (!load) { setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setError("");
    load(controller.signal)
      .then(next => { if (!controller.signal.aborted) setData(next); })
      .catch(() => { if (!controller.signal.aborted) setError("진도를 불러오지 못했습니다."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [load, revision, retryKey]);
  const retry = useCallback(() => setRetryKey(value => value + 1), []);
  return { data, loading, error, retry };
}
