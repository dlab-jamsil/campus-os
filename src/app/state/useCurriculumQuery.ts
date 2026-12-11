import { useCallback, useEffect, useRef, useState } from "react";

/** Board queries never expose a previous account's response while a new scope loads. */
export function useCurriculumQuery<T>(scope: string | null, load: (signal: AbortSignal) => Promise<T>) {
  const current = useRef(scope); current.current = scope;
  const generation = useRef(0);
  const [state, setState] = useState<{ scope: string | null; data: T | null; error: Error | null; isLoading: boolean }>({ scope: null, data: null, error: null, isLoading: false });
  const [retryKey, setRetryKey] = useState(0);
  const retry = useCallback(() => setRetryKey(n => n + 1), []);
  const apply = useCallback((data: T) => { if (scope && current.current === scope) { generation.current++; setState({ scope, data, error: null, isLoading: false }); } }, [scope]);
  useEffect(() => {
    const controller = new AbortController(); const request = ++generation.current;
    if (!scope) { setState({ scope, data: null, error: null, isLoading: false }); return; }
    setState(previous => ({ scope, data: previous.scope === scope ? previous.data : null, error: null, isLoading: true }));
    load(controller.signal).then(data => {
      if (!controller.signal.aborted && current.current === scope && generation.current === request) setState({ scope, data, error: null, isLoading: false });
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted && current.current === scope && generation.current === request) setState(previous => ({ ...previous, error: cause instanceof Error ? cause : new Error("불러오지 못했습니다. 다시 시도해 주세요."), isLoading: false }));
    });
    return () => controller.abort();
  }, [load, scope, retryKey]);
  return { ...(state.scope === scope ? state : { scope, data: null, error: null, isLoading: !!scope }), retry, apply };
}
