import { useCallback } from "react";
import { isApiError } from "../../shared/api/api-error";
import { mutateWorkflow, readWorkflow, WorkflowConflictError, type WorkflowMutation, type WorkflowSnapshot, type WorkflowTarget } from "../../entities/feedback/api/feedback-workflow";
import type { FeedbackRequester } from "../../entities/feedback/api/feedback-repository";
import { useAsyncCommand } from "./async-command";

export function useFeedbackWorkflow(requester: FeedbackRequester | null, synchronize: (snapshot: WorkflowSnapshot) => void) {
  const read = useCallback(async (input: WorkflowTarget) => {
    if (!requester) throw new Error("피드백 API에 연결되어 있지 않습니다.");
    const snapshot = await readWorkflow(requester, input);
    synchronize(snapshot);
    return snapshot;
  }, [requester, synchronize]);
  const mutate = useAsyncCommand(async (input: WorkflowMutation) => {
    if (!requester) throw new Error("피드백 API에 연결되어 있지 않습니다.");
    try { await mutateWorkflow(requester, input); }
    catch (cause) {
      if (isApiError(cause) && cause.status === 409) {
        const details = cause.details;
        const code = details && typeof details === "object" && "code" in details && typeof details.code === "string" ? details.code : undefined;
        throw new WorkflowConflictError(await read(input), code);
      }
      throw cause;
    }
    try { return await read(input); }
    catch { throw new Error("변경은 저장됐지만 최신 상태를 불러오지 못했습니다. 상태를 다시 불러와 주세요."); }
  });
  return { read, mutate };
}
