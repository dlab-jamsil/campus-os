import { useEffect, useRef, useState } from "react";
import type { AssessmentAttempt } from "../../entities/testing/assessment-models";

export function useAssessmentClock(attempt: AssessmentAttempt, onRefresh?: () => Promise<AssessmentAttempt>) {
  const [remainingSeconds, setRemainingSeconds] = useState(attempt.remainingSeconds);
  const refresh = useRef(onRefresh); refresh.current = onRefresh;
  const inProgress = attempt.status === "IN_PROGRESS";
  useEffect(() => {
    const initial = attempt.remainingSeconds;
    setRemainingSeconds(initial);
    if (!inProgress || initial === 0) return;

    // A fresh server response can extend the countdown even with the same expiry.
    const started = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((performance.now() - started) / 1000);
      const seconds = Math.max(0, initial - elapsed);
      setRemainingSeconds(seconds);
      if (seconds === 0) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, inProgress]);

  const atZero = inProgress && remainingSeconds === 0;
  const [status, setStatus] = useState<"checking" | "failed" | "expired">("checking");
  const [retryKey, setRetryKey] = useState(0);
  const retry = () => setRetryKey(key => key + 1);

  useEffect(() => {
    if (!inProgress) return;
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (atZero) retry();
      else void refresh.current?.().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [inProgress, atZero]);

  // A server response with zero remaining must not trigger a refresh loop.
  useEffect(() => {
    if (!atZero) {
      setStatus("checking");
      return;
    }
    let cancelled = false;
    let timeout: number | undefined;
    const check = async (canRetry: boolean) => {
      try {
        const result = await refresh.current?.();
        if (!cancelled && !result?.remainingSeconds) setStatus("expired");
      } catch {
        if (cancelled) return;
        if (canRetry) timeout = window.setTimeout(() => void check(false), 1000);
        else setStatus("failed");
      }
    };
    setStatus("checking");
    void check(true);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [atZero, retryKey]);

  return { remainingSeconds, atZero, status, retry };
}
