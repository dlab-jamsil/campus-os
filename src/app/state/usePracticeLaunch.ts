import { useEffect, useState } from "react";
import { getPythonPracticeIntegration, type PythonPracticeRequester } from "../../entities/integration/api/python-practice-repository";
import type { PythonPracticeIntegration } from "../../entities/integration/models";
import { isApiError } from "../../shared/api/api-error";

export function usePracticeLaunch(session: { requester: PythonPracticeRequester; scopeKey: string } | null) {
  const origin = import.meta.env.VITE_PYTHON_PRACTICE_ORIGIN;
  const [result, setResult] = useState<{ session: typeof session; data: PythonPracticeIntegration | "failed" | null }>();
  useEffect(() => {
    if (!session || !origin) return;
    const controller = new AbortController();
    getPythonPracticeIntegration(session.requester, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ session, data });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ session, data: isApiError(error) && error.status === 404 ? null : "failed" });
    });
    return () => controller.abort();
  }, [session, origin]);
  return session && origin ? { origin, data: result?.session === session ? result.data : undefined } : null;
}
