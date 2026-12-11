import { useCallback, useEffect, useMemo, useState } from "react";
import { getLessonCodeRuntimes, type LessonRequester } from "../../entities/lesson/api/lesson-material-repository";
import type { LessonCodeRuntime, LessonCodeRuntimeQuery } from "../../entities/models";

type Access = { requester: LessonRequester; scopeKey: string; active: boolean } | null;
type Connection = { controller: AbortController | null; checkedAt: number };
type State = Omit<LessonCodeRuntimeQuery, "retry"> & { connection: Connection };
const FRESH_FOR_MS = 60_000;

// Give the authenticated screen a paint before warming the remote runner. The
// timer also starts preparation in background tabs where animation frames pause.
function afterPaint(start: () => void, signal: AbortSignal) {
  let frame = 0;
  const cancel = () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  const run = () => { cancel(); signal.removeEventListener("abort", cancel); if (!signal.aborted) start(); };
  const timer = setTimeout(run, 250);
  frame = requestAnimationFrame(() => { frame = requestAnimationFrame(run); });
  signal.addEventListener("abort", cancel, { once: true });
}

export function useLessonRuntimeState(access: Access): LessonCodeRuntimeQuery {
  const requester = access?.requester;
  const scopeKey = access?.scopeKey;
  const connection = useMemo<Connection>(() => ({ controller: null, checkedAt: 0 }), [requester, scopeKey]);
  const [state, setState] = useState<State>({ connection, data: [], error: null, isLoading: Boolean(requester) });
  const prepare = useCallback(() => {
    if (!requester || !scopeKey || connection.controller) return;
    const controller = new AbortController();
    connection.controller = controller;
    setState(current => ({ connection, data: current.connection === connection ? current.data : [], error: null, isLoading: true }));
    afterPaint(() => {
      const finish = (data: LessonCodeRuntime[] | null, error: Error | null) => {
        if (controller.signal.aborted) return;
        connection.checkedAt = Date.now();
        setState(current => ({ connection, data: data ?? (current.connection === connection ? current.data : []), error, isLoading: false }));
      };
      void getLessonCodeRuntimes(requester, controller.signal)
        .then(data => finish(data, null))
        .catch((cause: unknown) => finish(null, cause instanceof Error ? cause : new Error("코드 실행 환경을 확인하지 못했습니다.")))
        .finally(() => { if (connection.controller === controller) connection.controller = null; });
    }, controller.signal);
  }, [connection, requester, scopeKey]);

  useEffect(() => {
    prepare();
    return () => { connection.controller?.abort(); connection.controller = null; };
  }, [connection, prepare]);

  useEffect(() => {
    if (!access?.active) return;
    const refreshIfStale = () => {
      if (document.visibilityState !== "hidden" && Date.now() - connection.checkedAt >= FRESH_FOR_MS) prepare();
    };
    refreshIfStale();
    window.addEventListener("focus", refreshIfStale);
    return () => window.removeEventListener("focus", refreshIfStale);
  }, [access?.active, connection, prepare]);

  // Never expose another account's cached result, including the render before
  // effect cleanup runs. No result is persisted beyond this login session.
  const current = state.connection === connection && requester
    ? state : { data: [], error: null, isLoading: Boolean(requester) };
  return { data: current.data, error: current.error, isLoading: current.isLoading, retry: prepare };
}
