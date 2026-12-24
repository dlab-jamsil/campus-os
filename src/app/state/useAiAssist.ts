import { useCallback, useEffect, useMemo, useState } from "react";
import { createAiAssistRepository, type AiAssistRequester } from "../../entities/ai-assist/api/ai-assist-repository";
import type { AiAssistAccess, AiAssistOutcome, AiAssistStatus, MessageDraftInput } from "../../entities/ai-assist/models";
import { isApiError } from "../../shared/api/api-error";

/**
 * 문자 화면의 작성 도우미 상태. ADMIN·STAFF가 문자 화면을 열었을 때만 상태를 읽는다.
 * 오류 객체에는 서버 메시지·입력 원문을 담지 않으며(저장소가 버린다), 화면 로그도 남기지 않는다.
 */
export function useAiAssist(requester: AiAssistRequester | null, scopeKey: string | null): AiAssistAccess | null {
  const repository = useMemo(() => requester && scopeKey ? createAiAssistRepository(requester) : null, [requester, scopeKey]);
  const [data, setData] = useState<AiAssistStatus | null>(null);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    setData(null); setError(null); setLoading(false);
    if (!repository) return;
    const controller = new AbortController();
    setLoading(true);
    repository.status(controller.signal)
      .then(status => { if (!controller.signal.aborted) setData(status); })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || (isApiError(cause) && cause.kind === "aborted")) return;
        setError(cause instanceof Error ? cause : new Error("작성 도우미 상태를 확인하지 못했어요."));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [repository, revision]);

  const acknowledge = useCallback(async () => {
    if (!repository || !data) throw new Error("작성 도우미 상태를 확인하지 못했어요.");
    await repository.acknowledge(data.noticeVersion);
    setData(current => current && { ...current, noticeAcknowledged: true });
  }, [data, repository]);
  const draftMessage = useCallback((input: MessageDraftInput, signal?: AbortSignal) => {
    if (!repository) return Promise.reject(new Error("작성 도우미를 사용할 수 없어요."));
    return repository.draftMessage(input, signal);
  }, [repository]);
  const recordOutcome = useCallback(async (requestId: number, outcome: AiAssistOutcome) => {
    if (!repository) return;
    await repository.recordOutcome(requestId, outcome).catch(() => undefined);
  }, [repository]);
  const setRemainingToday = useCallback((remaining: number) => {
    setData(current => current && { ...current, remainingToday: remaining });
  }, []);

  return useMemo(() => repository ? {
    status: { data, isLoading, error, retry }, acknowledge, draftMessage, recordOutcome, setRemainingToday,
  } : null, [acknowledge, data, draftMessage, error, isLoading, recordOutcome, repository, retry, setRemainingToday]);
}
