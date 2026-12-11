import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isApiError } from "../api/api-error";
import { createCommandFeedback, useCommandFeedback } from "../lib/command-feedback";
import styles from "./ActionFeedback.module.css";

/** Keeps failures next to the action, including actions inside a modal. */
export function useActionFeedback() {
  const shared = useCommandFeedback();
  const [local] = useState(createCommandFeedback);
  const feedback = shared ?? local;
  const [owner] = useState(() => Symbol("action"));
  const attempt = useRef(0);
  const error = useSyncExternalStore(feedback.subscribe, () => feedback.get(owner));
  useEffect(() => () => { attempt.current += 1; feedback.remove(owner); }, [feedback, owner]);
  const run = async (action: () => Promise<unknown>) => {
    const request = ++attempt.current;
    const generation = feedback.generation();
    feedback.clear();
    try { await action(); return true; }
    catch (cause) {
      if (request === attempt.current && generation === feedback.generation() && !(isApiError(cause) && cause.kind === "aborted")) {
        feedback.handled(cause);
        feedback.fail(owner, generation, cause instanceof Error ? cause : new Error("작업을 마치지 못했어요. 잠시 후 다시 시도해 주세요."));
      }
      return false;
    }
  };
  return { run, clear: feedback.clear, notice: error ? <p className={styles.error} role="alert">{error.message}</p> : null };
}
