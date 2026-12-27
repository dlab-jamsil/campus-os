import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { assistantFailure, createAssistantRepository, newClientId, type AssistantRequester } from "../../entities/assistant/api/assistant-repository";
import type { AssistantActionCard, AssistantActionState, AssistantEntry, OpsAssistantAccess, AssistantMessageInput, AssistantStatus, AssistantTurn } from "../../entities/assistant/models";
import { isApiError } from "../../shared/api/api-error";

const seed = (card: AssistantActionCard, current?: AssistantActionState): AssistantActionState =>
  current ? { ...current, card: current.outcome ? current.card : card } : { card, pending: null, failure: null, outcome: null, nextActionId: null };

/**
 * 운영 도우미 대화. 관리자와 출결 권한 직원에게만 만든다(서버가 역할·캠퍼스 설정을 다시 확인한다).
 * 대화 원문은 서버에 있고 화면은 앱 메모리에만 들고 있다. 확인이 실행되면 `onExecuted`로 출결 조회를 다시 읽는다.
 */
export function useOpsAssistant(access: { requester: AssistantRequester; scopeKey: string } | null, onExecuted: () => void): OpsAssistantAccess | null {
  const requester = access?.requester ?? null;
  const scopeKey = access?.scopeKey ?? null;
  const repository = useMemo(() => requester && scopeKey ? createAssistantRepository(requester) : null, [requester, scopeKey]);
  const [activeRepository, setActiveRepository] = useState(repository);
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  const [blocked, setBlocked] = useState<OpsAssistantAccess["blocked"]>(null);
  const [entries, setEntries] = useState<AssistantEntry[]>([]);
  const [actions, setActions] = useState<Record<string, AssistantActionState>>({});
  const [selections, setSelections] = useState<Record<string, string>>({});
  const conversation = useRef<string | null>(null);
  const generation = useRef(0);
  const confirmIds = useRef<Record<string, string>>({});
  const executed = useRef(onExecuted);
  executed.current = onExecuted;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  const resetConversation = useCallback(() => {
    generation.current += 1;
    conversation.current = null; confirmIds.current = {};
    setEntries([]); setActions({}); setSelections({});
  }, []);

  useEffect(() => {
    setActiveRepository(repository);
    resetConversation();
  }, [repository, resetConversation]);

  // 권한을 다시 확인해도 이전 대화의 후보나 확인 카드가 되살아나지 않게 한다.
  const blockIfDenied = useCallback(({ kind }: ReturnType<typeof assistantFailure>) => {
    if (kind !== "disabled" && kind !== "forbidden" && kind !== "action-forbidden") return false;
    resetConversation();
    setBlocked(kind);
    return true;
  }, [resetConversation]);

  useEffect(() => {
    setStatus(null); setError(null); setBlocked(null); setLoading(false);
    if (!repository) return;
    const controller = new AbortController();
    setLoading(true);
    repository.status(controller.signal)
      .then(next => { if (!controller.signal.aborted) setStatus(next); })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || (isApiError(cause) && cause.kind === "aborted")) return;
        // 도우미를 쓸 수 없는 계정·서버(403·404)는 버튼을 숨길 뿐 오류로 알리지 않는다.
        if (isApiError(cause) && (cause.status === 403 || cause.status === 404)) { setStatus({ enabled: false, noticeAcknowledged: false }); return; }
        setError(cause instanceof Error ? cause : new Error("도우미 상태를 확인하지 못했어요."));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [repository, revision]);

  const retryStatus = useCallback(() => setRevision(value => value + 1), []);

  const absorbTurn = useCallback((turn: AssistantTurn) => {
    if (turn.action) setActions(current => ({ ...current, [turn.action!.id]: seed(turn.action!, current[turn.action!.id]) }));
  }, []);

  /** 새 제안이 나오면 서버가 이전 제안을 만료한다. 화면의 이전 카드를 서버 상태로 맞춘다. */
  const syncOpenCards = useCallback(async (latestActionId: string | null) => {
    if (!repository || !conversation.current) return;
    const stale = Object.values(actionsRef.current).some(item => item.card.status === "PROPOSED" && !item.outcome && item.card.id !== latestActionId);
    if (!stale) return;
    const run = generation.current;
    const turns = await repository.getConversation(conversation.current).then(value => value.turns).catch((cause: unknown) => {
      if (run === generation.current) blockIfDenied(assistantFailure(cause));
      return null;
    });
    if (!turns || run !== generation.current) return;
    setActions(current => {
      const next = { ...current };
      for (const turn of turns) if (turn.action && next[turn.action.id] && !next[turn.action.id].outcome) next[turn.action.id] = { ...next[turn.action.id], card: turn.action };
      return next;
    });
  }, [blockIfDenied, repository]);

  const deliver = useCallback(async (clientMessageId: string, text: string, input: AssistantMessageInput) => {
    if (!repository) return;
    const run = generation.current;
    const key = `out-${clientMessageId}`;
    setEntries(current => [...current.filter(entry => entry.key !== key), { kind: "outgoing", key, clientMessageId, text, input, state: "sending", failure: null }]);
    try {
      if (!conversation.current) {
        const created = await repository.createConversation();
        if (run !== generation.current) return;
        conversation.current = created.id;
      }
      const turn = await repository.sendMessage(conversation.current, clientMessageId, input);
      if (run !== generation.current) return;
      const userTurn: AssistantTurn = { id: null, role: "USER", clientMessageId, text, choices: null, action: null, notices: [], errorCode: null, fallbackLink: null, createdAt: turn.createdAt };
      setEntries(current => [...current.filter(entry => entry.key !== key), { kind: "turn", key: `user-${clientMessageId}`, turn: userTurn }, { kind: "turn", key: `turn-${turn.id ?? clientMessageId}`, turn }]);
      absorbTurn(turn);
      void syncOpenCards(turn.action?.id ?? null);
    } catch (cause) {
      if (run !== generation.current) return;
      const failure = assistantFailure(cause);
      if (blockIfDenied(failure)) return;
      if (failure.kind === "notice-required") setStatus(current => current && { ...current, noticeAcknowledged: false });
      if (failure.kind === "conversation-gone") conversation.current = null;
      if ("selection" in input && failure.kind === "choice-stale") setSelections(current => ({ ...current, [input.selection.choiceSetId]: "" }));
      setEntries(current => current.map(entry => entry.key === key && entry.kind === "outgoing" ? { ...entry, state: "failed", failure } : entry));
    }
  }, [absorbTurn, blockIfDenied, repository, syncOpenCards]);

  const isSending = entries.some(entry => entry.kind === "outgoing" && entry.state === "sending");
  const send = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;
    void deliver(newClientId(), trimmed, { text: trimmed.slice(0, 1000) });
  }, [deliver, isSending]);
  const choose = useCallback((choiceSetId: string, optionKey: string, label: string) => {
    if (isSending || selections[choiceSetId] !== undefined) return;
    setSelections(current => ({ ...current, [choiceSetId]: label }));
    void deliver(newClientId(), label, { selection: { choiceSetId, optionKey } });
  }, [deliver, isSending, selections]);
  const retry = useCallback((clientMessageId: string) => {
    const entry = entries.find(item => item.kind === "outgoing" && item.clientMessageId === clientMessageId);
    if (!entry || entry.kind !== "outgoing" || isSending) return;
    // 대화가 사라졌으면 새 대화에 새 메시지로 보낸다. 그 밖에는 같은 ID로 다시 보내 중복 처리를 막는다.
    const id = entry.failure?.kind === "conversation-gone" ? newClientId() : clientMessageId;
    setEntries(current => current.filter(item => item.key !== entry.key));
    void deliver(id, entry.text, entry.input);
  }, [deliver, entries, isSending]);

  const patchAction = useCallback((id: string, patch: Partial<AssistantActionState>) => {
    setActions(current => current[id] ? { ...current, [id]: { ...current[id], ...patch } } : current);
  }, []);

  const confirm = useCallback((actionId: string) => {
    const state = actionsRef.current[actionId];
    if (!repository || !state || state.pending) return;
    const run = generation.current;
    // 같은 카드의 재시도는 같은 요청 ID를 쓴다(서버가 한 번만 실행한다).
    const requestId = confirmIds.current[actionId] ??= newClientId();
    patchAction(actionId, { pending: "confirm", failure: null });
    repository.confirmAction(actionId, requestId).then(outcome => {
      if (run !== generation.current) return;
      setActions(current => {
        const next = { ...current, [actionId]: { ...current[actionId], pending: null, failure: null, outcome, card: outcome.action ?? current[actionId].card, nextActionId: outcome.newAction?.id ?? null } };
        if (outcome.newAction) next[outcome.newAction.id] = seed(outcome.newAction, current[outcome.newAction.id]);
        return next;
      });
      if (outcome.status === "EXECUTED") executed.current();
    }).catch((cause: unknown) => {
      if (run !== generation.current) return;
      const failure = assistantFailure(cause);
      if (blockIfDenied(failure)) return;
      if (failure.kind === "action-expired") {
        setActions(current => ({ ...current, [actionId]: { ...current[actionId], pending: null, failure: null, card: { ...current[actionId].card, status: "EXPIRED" } } }));
        return;
      }
      if (failure.kind !== "confirm-retry" && failure.kind !== "network" && failure.kind !== "timeout") delete confirmIds.current[actionId];
      patchAction(actionId, { pending: null, failure });
      if (failure.kind === "action-resolved") executed.current();
    });
  }, [blockIfDenied, patchAction, repository]);

  const cancel = useCallback((actionId: string) => {
    const state = actionsRef.current[actionId];
    if (!repository || !state || state.pending) return;
    const run = generation.current;
    patchAction(actionId, { pending: "cancel", failure: null });
    repository.cancelAction(actionId).then(outcome => {
      if (run !== generation.current) return;
      patchAction(actionId, { pending: null, outcome, card: outcome.action ?? { ...state.card, status: outcome.status } });
    }).catch((cause: unknown) => {
      if (run !== generation.current) return;
      const failure = assistantFailure(cause);
      if (blockIfDenied(failure)) return;
      if (failure.kind === "action-expired") { patchAction(actionId, { pending: null, card: { ...state.card, status: "EXPIRED" } }); return; }
      patchAction(actionId, { pending: null, failure });
      if (failure.kind === "action-resolved") executed.current();
    });
  }, [blockIfDenied, patchAction, repository]);

  const clear = useCallback(async () => {
    if (!repository) return;
    const run = generation.current;
    const id = conversation.current;
    if (id) await repository.deleteConversation(id).catch((cause: unknown) => {
      if (run === generation.current && blockIfDenied(assistantFailure(cause))) throw cause;
      // 이미 지워졌거나 만료된 대화는 지운 것으로 본다.
      if (!(isApiError(cause) && (cause.status === 404 || cause.status === 410))) throw cause;
    });
    if (run !== generation.current) return;
    resetConversation();
  }, [blockIfDenied, repository, resetConversation]);

  const acknowledge = useCallback(async () => {
    if (!repository) throw new Error("도우미를 사용할 수 없어요.");
    const run = generation.current;
    await repository.acknowledgeNotice().catch((cause: unknown) => {
      if (run === generation.current) blockIfDenied(assistantFailure(cause));
      throw cause;
    });
    if (run !== generation.current) return;
    setStatus(current => current && { ...current, noticeAcknowledged: true });
  }, [repository]);

  return useMemo(() => repository && activeRepository === repository ? {
    status: { data: status, isLoading, error, retry: retryStatus },
    blocked, entries, actions, selections, isSending, acknowledge, send, choose, retry, confirm, cancel, clear,
  } : null, [acknowledge, activeRepository, actions, blocked, cancel, choose, clear, confirm, entries, error, isLoading, isSending, repository, retry, retryStatus, selections, send, status]);
}
