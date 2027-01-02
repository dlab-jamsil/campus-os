import { useCallback, useEffect, useState } from "react";
import type { LoadMyLearning, MyLearning } from "../../entities/lesson/my-learning";

/** 학생 교안 목록의 진도. 불러오는 중, 실패, 결과를 구분해 "진도 확인 중…"에 멈추지 않게 합니다. */
export function useMyLearning(load: LoadMyLearning | undefined, revision: unknown) {
  const [result, setResult] = useState<{ load: LoadMyLearning; revision: unknown; retryKey: number; data: MyLearning | null }>();
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    const finish = (data: MyLearning | null) => {
      if (!controller.signal.aborted) setResult({ load, revision, retryKey, data });
    };
    load(controller.signal).then(finish, () => finish(null));
    return () => controller.abort();
  }, [load, revision, retryKey]);
  const retry = useCallback(() => setRetryKey(value => value + 1), []);
  const current = result && result.load === load && result.revision === revision && result.retryKey === retryKey;
  return {
    data: current ? result.data : null,
    loading: Boolean(load && !current),
    error: current && !result.data ? "진도를 불러오지 못했습니다." : "",
    retry,
  };
}
