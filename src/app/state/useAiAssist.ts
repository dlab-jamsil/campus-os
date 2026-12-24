import { useCallback, useEffect, useMemo, useState } from "react";
import { createAiAssistRepository, type AiAssistRequester } from "../../entities/ai-assist/api/ai-assist-repository";
import type { AiAssistAccess, AiAssistOutcome, AiAssistStatus, MessageDraftInput, ReportDraftInput } from "../../entities/ai-assist/models";
import { isApiError } from "../../shared/api/api-error";

/**
 * 작성 도우미 상태. 문자 화면(ADMIN·STAFF)과 리포트 작성(ADMIN·피드백 작성 강사)에서 각각 만든다.
 * 오류 객체에는 서버 메시지·입력 원문을 담지 않으며(저장소가 버린다), 화면 로그도 남기지 않는다.
 */
export function useAiAssist(requester: AiAssistRequester | null, scopeKey: string | null): AiAssistAccess | null {
  const repository = useMemo(() => requester && scopeKey ? createAiAssistRepository(requester) : null, [requester, scopeKey]);
  const [data, setData] = useState<AiAssistStatus | null>(null);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  const [suspended, setSuspended] = useState<"disabled" | "forbidden" | null>(null);
  // 권한 없음은 꺼짐보다 강하다(버튼 자체를 숨긴다).
  const suspend = useCallback((reason: "disabled" | "forbidden") => setSuspended(current => current === "forbidden" ? current : reason), []);
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    setData(null); setError(null); setLoading(false); setSuspended(null);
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
  const draftReport = useCallback((input: ReportDraftInput, signal?: AbortSignal) => {
    if (!repository) return Promise.reject(new Error("작성 도우미를 사용할 수 없어요."));
    return repository.draftReport(input, signal);
  }, [repository]);
  const recordOutcome = useCallback(async (requestId: number, outcome: AiAssistOutcome) => {
    if (!repository) return;
    await repository.recordOutcome(requestId, outcome).catch(() => undefined);
  }, [repository]);
  const setRemainingToday = useCallback((remaining: number) => {
    setData(current => current && { ...current, remainingToday: remaining });
  }, []);

  return useMemo(() => repository ? {
    status: { data, isLoading, error, retry }, acknowledge, draftMessage, draftReport, recordOutcome, setRemainingToday, suspended, suspend,
  } : null, [acknowledge, data, draftMessage, draftReport, error, isLoading, recordOutcome, repository, retry, setRemainingToday, suspended, suspend]);
}
