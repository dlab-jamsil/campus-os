import { useCallback, useEffect, useRef, useState } from "react";
import type { MessageCampaign, MessageCampaignPage, MessageTemplate, MessageTemplateInput, UpdateMessageTemplateInput, ImportAlimtalkInput, TemplateBindingInput, ReconcileMessageInput, SendMessageCampaignInput } from "../../entities/messages/message-models";
import { changeTemplateBinding, importAlimtalkTemplate, getTemplateBindingEvents, reconcileMessageDelivery, createMessageTemplate, archiveMessageTemplate, restoreMessageTemplate, deleteMessageTemplate, cancelMessageCampaign, getMessageCampaign, getMessageCampaignPages, getRecentMessageCampaigns, getMessageTemplates, retryMessageDelivery, setMessageDismissal, sendMessageCampaign, updateMessageTemplate, type MessageRequester } from "../../entities/messages/api/message-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

const emptyPage: MessageCampaignPage = { items: [], unreadable: 0, page: 0, size: 20, totalElements: 0, totalPages: 0 };
/** Older pages are appended after the loaded ones; a campaign sent meanwhile shifts server pages, so drop repeats by id. */
const appendOlder = (current: MessageCampaignPage, older: MessageCampaignPage): MessageCampaignPage => {
  const known = new Set(current.items.map((item) => item.id));
  return { ...older, items: [...current.items, ...older.items.filter((item) => !known.has(item.id))], unreadable: current.unreadable + older.unreadable, totalElements: Math.max(older.totalElements, current.totalElements) };
};
const asError = (cause: unknown, fallback: string) => cause instanceof Error ? cause : new Error(fallback);
const partialLoadError = (campaignResult: PromiseSettledResult<MessageCampaignPage>, templateResult: PromiseSettledResult<MessageTemplate[]>) => {
  if (campaignResult.status === "rejected" && templateResult.status === "rejected") return asError(campaignResult.reason, "문자 발송 정보를 불러오지 못했습니다.");
  if (campaignResult.status === "rejected") return asError(campaignResult.reason, "발송 기록을 불러오지 못했습니다.");
  if (templateResult.status === "rejected") return asError(templateResult.reason, "문자 템플릿을 불러오지 못했습니다.");
  return null;
};

export function useMessageState(onNotify: (message: string) => void, requester: MessageRequester | null, scopeKey: string | null, canManageBindings = false) {
  const [page, setPage] = useState(emptyPage);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MessageCampaign | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const generationRef = useRef(0);
  const pageRef = useRef(page); pageRef.current = page;
  const retry = useCallback(() => setRetryKey((key) => key + 1), []);
  const select = useCallback((id: string | null) => { setSelectedId(id); setDetail(null); }, []);

  const reload = useCallback(async () => {
    if (!requester) return;
    const [nextPage, nextTemplates] = await Promise.all([getRecentMessageCampaigns(requester, undefined, pageRef.current.page + 1), getMessageTemplates(requester, undefined, true)]);
    setPage(nextPage); setTemplates(nextTemplates); setError(null);
  }, [requester]);

  useEffect(() => {
    const generation = ++generationRef.current;
    if (!requester || !scopeKey) { setPage(emptyPage); setTemplates([]); setSelectedId(null); setDetail(null); setError(null); setIsLoading(false); return; }
    const controller = new AbortController(); setIsLoading(true); setError(null);
    Promise.allSettled([getRecentMessageCampaigns(requester, controller.signal, pageRef.current.page + 1), getMessageTemplates(requester, controller.signal, true)])
      .then(([campaignResult, templateResult]) => {
        if (controller.signal.aborted || generationRef.current !== generation) return;
        if (campaignResult.status === "fulfilled") setPage(campaignResult.value);
        if (templateResult.status === "fulfilled") setTemplates(templateResult.value);
        const nextError = partialLoadError(campaignResult, templateResult);
        if (nextError && !(isApiError(nextError) && nextError.kind === "aborted")) setError(nextError);
      })
      .finally(() => { if (!controller.signal.aborted && generationRef.current === generation) setIsLoading(false); });
    return () => controller.abort();
  }, [requester, retryKey, scopeKey]);

  useEffect(() => {
    if (!requester || !selectedId) { setDetail(null); setDetailLoading(false); return; }
    const controller = new AbortController(); setDetailLoading(true);
    getMessageCampaign(requester, selectedId, controller.signal)
      .then((result) => { if (!controller.signal.aborted) { setDetail(result); setPage((current) => ({ ...current, items: current.items.map((item) => item.id === result.id ? result : item) })); } })
      .catch((cause: unknown) => { if (!controller.signal.aborted && !(isApiError(cause) && cause.kind === "aborted")) setError(asError(cause, "캠페인 상세를 불러오지 못했습니다.")); })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [requester, retryKey, selectedId]);

  useEffect(() => {
    if (!requester || !selectedId || (detail?.status !== "SENDING" && detail?.status !== "SCHEDULED")) return;
    const delay = detail.status === "SCHEDULED" && detail.scheduledAt ? Math.min(Math.max(new Date(detail.scheduledAt).getTime() - Date.now(), 2_000), 30_000) : 2_000;
    const timer = window.setTimeout(() => {
      getMessageCampaign(requester, selectedId).then((result) => {
        setDetail(result);
        setPage((current) => ({ ...current, items: current.items.map((item) => item.id === result.id ? result : item) }));
      }).catch((cause: unknown) => setError(asError(cause, "발송 상태를 갱신하지 못했습니다.")));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [detail?.scheduledAt, detail?.status, detail?.version, requester, selectedId]);

  const replaceCampaign = (saved: MessageCampaign) => {
    setDetail((current) => current?.id === saved.id ? saved : current);
    setPage((current) => ({ ...current, items: current.items.map((item) => item.id === saved.id ? saved : item) }));
  };
  const send = useAsyncCommand(async (input: SendMessageCampaignInput) => {
    if (!requester) throw new Error("문자 발송 권한이 없습니다.");
    const saved = await sendMessageCampaign(requester, input);
    setPage((current) => ({ ...current, items: [saved, ...current.items.filter((item) => item.id !== saved.id)], totalElements: current.totalElements + (current.items.some((item) => item.id === saved.id) ? 0 : 1) }));
    setSelectedId(saved.id); setDetail(saved); onNotify(saved.status === "SCHEDULED" ? "문자 캠페인을 예약했습니다." : "문자 캠페인을 접수했습니다."); return saved;
  });
  const loadOlder = useAsyncCommand(async (_input: void) => {
    if (!requester) throw new Error("발송 기록 조회 권한이 없습니다.");
    const generation = generationRef.current; const current = pageRef.current;
    if (current.page + 1 >= current.totalPages) return;
    const older = await getMessageCampaignPages(requester, current.page + 1, 1);
    if (generationRef.current !== generation) return;
    setPage((latest) => appendOlder(latest, older));
  });
  const setDismissed = useAsyncCommand(async (input: Parameters<typeof setMessageDismissal>[1]) => {
    if (!requester) throw new Error("문자 기록을 변경할 권한이 없습니다.");
    try {
      await setMessageDismissal(requester, input);
    } catch (error) {
      retry();
      throw error;
    }
    const update = (campaign: MessageCampaign) => ({
      ...campaign,
      recipients: campaign.recipients.map(item => item.id === input.deliveryId && item.version === input.version ? { ...item, dismissed: input.dismissed } : item),
    });
    setPage(current => ({ ...current, items: current.items.map(update) }));
    setDetail(current => current && update(current));
  });
  const retryDelivery = useAsyncCommand(async (input: { campaignId: string; deliveryId: string }) => {
    if (!requester) throw new Error("문자 재시도 권한이 없습니다.");
    await retryMessageDelivery(requester, input.deliveryId);
    const saved = await getMessageCampaign(requester, input.campaignId); setDetail(saved); setPage((current) => ({ ...current, items: current.items.map((item) => item.id === saved.id ? saved : item) })); onNotify("실패한 문자 재시도를 접수했습니다."); return saved;
  });
  const createTemplate = useAsyncCommand(async (input: MessageTemplateInput) => { if (!requester) throw new Error("템플릿 관리 권한이 없습니다."); if (input.channel === "ALIMTALK" && !canManageBindings) throw new Error("관리자만 알림톡 템플릿을 만들 수 있습니다."); const saved = await createMessageTemplate(requester, input); setTemplates((current) => [...current, saved]); onNotify("문자 템플릿을 만들었습니다."); return saved; });
  const updateTemplate = useAsyncCommand(async (input: UpdateMessageTemplateInput) => { if (!requester) throw new Error("템플릿 관리 권한이 없습니다."); if ((input.channel === "ALIMTALK" || templates.find(item => item.id === input.id)?.channel === "ALIMTALK") && !canManageBindings) throw new Error("관리자만 알림톡 템플릿을 수정할 수 있습니다."); try { const saved = await updateMessageTemplate(requester, input); setTemplates((current) => current.map((item) => item.id === saved.id ? saved : item)); onNotify("문자 템플릿을 저장했습니다."); return saved; } catch (cause) { if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined); throw cause; } });
  const requireTemplateManager = (id: string) => { if (!requester) throw new Error("템플릿 관리 권한이 없습니다."); if (templates.find(item => item.id === id)?.channel === "ALIMTALK" && !canManageBindings) throw new Error("관리자만 알림톡 템플릿을 변경할 수 있습니다."); return requester; };
  const archiveTemplate = useAsyncCommand(async (input: { id: string; version: number }) => { const client = requireTemplateManager(input.id); try { await archiveMessageTemplate(client, input.id, input.version); await reload(); onNotify("문자 템플릿을 보관했습니다."); } catch (cause) { if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined); throw cause; } });
  const restoreTemplate = useAsyncCommand(async (input: { id: string; version: number }) => { const client = requireTemplateManager(input.id); try { const saved = await restoreMessageTemplate(client, input.id, input.version); setTemplates((current) => current.map((item) => item.id === saved.id ? saved : item)); onNotify("보관한 템플릿을 다시 사용합니다."); return saved; } catch (cause) { if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined); throw cause; } });
  const deleteTemplate = useAsyncCommand(async (input: { id: string }) => { if (!requester || !canManageBindings) throw new Error("템플릿 삭제는 관리자만 할 수 있습니다."); await deleteMessageTemplate(requester, input.id); setTemplates((current) => current.filter((item) => item.id !== input.id)); onNotify("문자 템플릿을 삭제했습니다."); });
  const cancelCampaign = useAsyncCommand(async (input: { campaignId: string }) => {
    if (!requester) throw new Error("예약 취소 권한이 없습니다.");
    let saved: MessageCampaign;
    try { saved = await cancelMessageCampaign(requester, input.campaignId); }
    catch (cause) {
      // The campaign moved on (sent, sending or canceled elsewhere): show its latest state next to the explanation.
      if (isApiError(cause) && cause.status === 409) await getMessageCampaign(requester, input.campaignId).then(replaceCampaign).catch(() => undefined);
      throw cause;
    }
    replaceCampaign(saved); onNotify("예약을 취소했습니다."); return saved;
  });

  const reconcileDelivery = useAsyncCommand(async (input: ReconcileMessageInput) => {
    if (!requester) throw new Error("확인 기록 권한이 없습니다.");
    await reconcileMessageDelivery(requester, input);
    const saved = await getMessageCampaign(requester, input.campaignId);
    setDetail(saved); setPage(current => ({ ...current, items: current.items.map(item => item.id === saved.id ? saved : item) }));
    onNotify("확인 결과를 기록했습니다."); return saved;
  });
  const bindTemplate = useAsyncCommand(async (input: TemplateBindingInput) => {
    if (!requester || !canManageBindings) throw new Error("관리자만 심사 결과를 기록할 수 있습니다.");
    try {
      const saved = await changeTemplateBinding(requester, input);
      setTemplates(current => current.map(item => item.id === saved.id ? saved : item)); return saved;
    } catch (cause) { if (isApiError(cause) && cause.status === 409) await reload(); throw cause; }
  });
  const importTemplate = useAsyncCommand(async (input: ImportAlimtalkInput) => {
    if (!requester || !canManageBindings) throw new Error("관리자만 승인된 템플릿을 가져올 수 있습니다.");
    const saved = await importAlimtalkTemplate(requester, input);
    setTemplates(current => [...current, saved]); onNotify("승인 템플릿을 연결했습니다."); return saved;
  });
  const loadBindingEvents = useCallback(async (id: string) => {
    if (!requester) throw new Error("이력 조회 권한이 없습니다.");
    return getTemplateBindingEvents(requester, id);
  }, [requester]);
  return { query: { data: { page, templates, selectedId, detail }, isLoading, detailLoading, error, retry, select, loadBindingEvents, hasOlder: page.page + 1 < page.totalPages, loadOlder }, commands: { send, setDismissed, retryDelivery, cancelCampaign, createTemplate, updateTemplate, archiveTemplate, restoreTemplate, deleteTemplate, reconcileDelivery, bindTemplate, importTemplate } };
}
