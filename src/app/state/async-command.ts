import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { createCommandFeedback, useCommandFeedback } from "../../shared/lib/command-feedback";
import { deletionError } from "../../entities/deletion/api/deletion-error";
import { isApiError } from "../../shared/api/api-error";

export type QueryState<T> = {
  data: T;
  isLoading: boolean;
  error: Error | null;
};

export type AsyncCommand<Input, Output = void> = {
  execute: (input: Input) => Promise<Output>;
  isPending: boolean;
  error: Error | null;
};

export function readyQuery<T>(data: T): QueryState<T> {
  return { data, isLoading: false, error: null };
}

export function useAsyncCommand<Input, Output = void>(
  handler: (input: Input) => Output | Promise<Output>,
): AsyncCommand<Input, Output> {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const [pendingCount, setPendingCount] = useState(0);
  const sharedFeedback = useCommandFeedback();
  const [localFeedback] = useState(createCommandFeedback);
  const feedback = sharedFeedback ?? localFeedback;
  const [owner] = useState(() => Symbol("command"));
  const attempt = useRef(0);
  const error = useSyncExternalStore(feedback.subscribe, () => feedback.get(owner));
  useEffect(() => () => { attempt.current += 1; feedback.remove(owner); }, [feedback, owner]);

  const execute = useCallback(async (input: Input) => {
    setPendingCount((count) => count + 1);
    const request = ++attempt.current;
    const generation = feedback.generation();
    feedback.clear();
    try {
      return await handlerRef.current(input);
    } catch (original) {
      const cause = deletionError(original);
      const nextError = cause instanceof Error ? cause : new Error("작업을 마치지 못했어요. 잠시 후 다시 시도해 주세요.");
      if (request === attempt.current && !(isApiError(nextError) && nextError.kind === "aborted")) feedback.fail(owner, generation, nextError);
      throw nextError;
    } finally {
      setPendingCount((count) => Math.max(0, count - 1));
    }
  }, [feedback, owner]);

  return { execute, isPending: pendingCount > 0, error };
}
