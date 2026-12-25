import { createAiQueries } from "../../entities/campus-settings/api/ai";
import { createMessageIntegration } from "../../entities/campus-settings/api/message-integration";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CampusSettingAudit, CampusSettings } from "../../entities/campus-settings/models";
import {
  getCampusSettingAudits,
  getCampusSettings,
  updateCampusSettings,
  type CampusSettingsRequester,
  type UpdateCampusSettingsInput,
} from "../../entities/campus-settings/api/campus-settings-repository";
import { isApiError } from "../../shared/api/api-error";

type CampusSettingsData = {
  settings: CampusSettings | null;
  audits: CampusSettingAudit[];
};

type CanonicalReloadResult = "complete" | "settings-only" | "stale";

const emptyData: CampusSettingsData = { settings: null, audits: [] };
const asError = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause : new Error(fallback);

export function useCampusSettingsState(
  onNotify: (message: string) => void,
  requester: CampusSettingsRequester | null,
  scopeKey: string | null,
  onSaved?: () => void,
) {
  const [data, setData] = useState<CampusSettingsData>(emptyData);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [reloadWarning, setReloadWarning] = useState<Error | null>(null);
  const [conflictUnresolved, setConflictUnresolved] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [isUpdatePending, setIsUpdatePending] = useState(false);
  const [updateError, setUpdateError] = useState<Error | null>(null);
  const scopeRef = useRef({ key: scopeKey, revision: 0 });
  const renderedScopeRef = useRef<string | null>(null);
  const readGenerationRef = useRef(0);
  const mutationGenerationRef = useRef(0);
  const controllersRef = useRef(new Set<AbortController>());

  if (scopeRef.current.key !== scopeKey) {
    scopeRef.current = { key: scopeKey, revision: scopeRef.current.revision + 1 };
  }

  const isCurrentScope = useCallback((key: string, revision: number) =>
    scopeRef.current.key === key && scopeRef.current.revision === revision, []);

  const startRequest = useCallback(() => {
    const controller = new AbortController();
    controllersRef.current.add(controller);
    return controller;
  }, []);

  const finishRequest = useCallback((controller: AbortController) => {
    controllersRef.current.delete(controller);
  }, []);

  useEffect(() => () => {
    controllersRef.current.forEach((controller) => controller.abort());
    controllersRef.current.clear();
  }, [requester, scopeKey]);

  const retry = useCallback(() => {
    setReloadWarning(null);
    setRetryKey((value) => value + 1);
  }, []);

  const reloadCanonical = useCallback(async (
    activeRequester: CampusSettingsRequester,
    activeScopeKey: string,
    scopeRevision: number,
    signal: AbortSignal,
  ): Promise<CanonicalReloadResult> => {
    const readGeneration = ++readGenerationRef.current;
    const [settingsResult, auditsResult] = await Promise.allSettled([
      getCampusSettings(activeRequester, signal),
      getCampusSettingAudits(activeRequester, 20, signal),
    ]);
    if (signal.aborted || !isCurrentScope(activeScopeKey, scopeRevision)
      || readGenerationRef.current !== readGeneration) return "stale";
    if (settingsResult.status === "rejected") throw settingsResult.reason;

    setData((current) => ({
      settings: settingsResult.value,
      audits: auditsResult.status === "fulfilled" ? auditsResult.value : current.audits,
    }));
    setError(null);
    setConflictUnresolved(false);
    if (auditsResult.status === "rejected") {
      setReloadWarning(asError(auditsResult.reason, "변경 이력을 불러오지 못했습니다."));
      return "settings-only";
    }
    setReloadWarning(null);
    return "complete";
  }, [isCurrentScope]);

  useEffect(() => {
    const scopeChanged = renderedScopeRef.current !== scopeKey;
    renderedScopeRef.current = scopeKey;
    if (!requester || !scopeKey) {
      readGenerationRef.current += 1;
      mutationGenerationRef.current += 1;
      setData(emptyData);
      setError(null);
      setReloadWarning(null);
      setConflictUnresolved(false);
      setIsLoading(false);
      setIsUpdatePending(false);
      setUpdateError(null);
      return;
    }
    const controller = startRequest();
    const scopeRevision = scopeRef.current.revision;
    const readGeneration = ++readGenerationRef.current;
    if (scopeChanged) {
      mutationGenerationRef.current += 1;
      setData(emptyData);
      setConflictUnresolved(false);
      setIsUpdatePending(false);
      setUpdateError(null);
    }
    setIsLoading(true);
    setError(null);
    setReloadWarning(null);
    Promise.allSettled([
      getCampusSettings(requester, controller.signal),
      getCampusSettingAudits(requester, 20, controller.signal),
    ])
      .then(([settingsResult, auditsResult]) => {
        if (controller.signal.aborted || !isCurrentScope(scopeKey, scopeRevision)
          || readGenerationRef.current !== readGeneration) return;
        if (settingsResult.status === "rejected") {
          if (isApiError(settingsResult.reason) && settingsResult.reason.kind === "aborted") return;
          setError(asError(settingsResult.reason, "캠퍼스 설정을 불러오지 못했습니다."));
          return;
        }
        setData({
          settings: settingsResult.value,
          audits: auditsResult.status === "fulfilled" ? auditsResult.value : [],
        });
        setConflictUnresolved(false);
        setUpdateError(null);
        if (auditsResult.status === "rejected") {
          if (isApiError(auditsResult.reason) && auditsResult.reason.kind === "aborted") return;
          setReloadWarning(asError(auditsResult.reason, "변경 이력을 불러오지 못했습니다."));
        }
      })
      .finally(() => {
        finishRequest(controller);
        if (!controller.signal.aborted && isCurrentScope(scopeKey, scopeRevision)
          && readGenerationRef.current === readGeneration) setIsLoading(false);
      });
    return () => {
      controller.abort();
      finishRequest(controller);
    };
  }, [finishRequest, isCurrentScope, requester, retryKey, scopeKey, startRequest]);

  const executeUpdate = useCallback(async (input: UpdateCampusSettingsInput) => {
    if (!requester || !scopeKey) throw new Error("캠퍼스 설정 API에 연결되어 있지 않습니다.");
    const scopeRevision = scopeRef.current.revision;
    const mutationGeneration = ++mutationGenerationRef.current;
    readGenerationRef.current += 1;
    const controller = startRequest();
    const isCurrentMutation = () => isCurrentScope(scopeKey, scopeRevision)
      && mutationGenerationRef.current === mutationGeneration;
    setIsUpdatePending(true);
    setUpdateError(null);
    try {
      let saved: CampusSettings;
      try {
        saved = await updateCampusSettings(requester, input, controller.signal);
      } catch (cause) {
        if (controller.signal.aborted || !isCurrentMutation()) return undefined;
        if (isApiError(cause) && cause.status === 409) {
          setConflictUnresolved(true);
          try {
            await reloadCanonical(requester, scopeKey, scopeRevision, controller.signal);
          } catch (reloadCause) {
            if (controller.signal.aborted || !isCurrentMutation()) return undefined;
            setReloadWarning(asError(reloadCause, "충돌한 최신 설정을 다시 불러오지 못했습니다."));
          }
        }
        if (isCurrentMutation()) setUpdateError(asError(cause, "캠퍼스 설정을 저장하지 못했습니다."));
        throw cause;
      }

      if (controller.signal.aborted || !isCurrentMutation()) return undefined;
      onSaved?.();
      setData((current) => ({
        settings: saved,
        audits: saved.lastChange
          ? [saved.lastChange, ...current.audits.filter((audit) => audit.id !== saved.lastChange?.id)]
          : current.audits,
      }));
      setError(null);
      setReloadWarning(null);
      const reloadResult = await reloadCanonical(requester, scopeKey, scopeRevision, controller.signal)
        .catch((cause: unknown) => {
          if (controller.signal.aborted || !isCurrentMutation()) return "stale" as const;
          setReloadWarning(asError(cause, "최신 설정을 다시 확인하지 못했습니다."));
          return "settings-only" as const;
        });
      if (controller.signal.aborted || !isCurrentMutation() || reloadResult === "stale") return saved;
      onNotify(reloadResult === "complete"
        ? "캠퍼스 설정을 저장했습니다."
        : "설정은 저장했지만 최신 값 일부를 다시 확인하지 못했습니다.");
      return saved;
    } finally {
      finishRequest(controller);
      if (isCurrentMutation()) setIsUpdatePending(false);
    }
  }, [finishRequest, isCurrentScope, onNotify, onSaved, reloadCanonical, requester, scopeKey, startRequest]);

  const ai = useMemo(() => requester && scopeKey ? createAiQueries(requester) : null, [requester, scopeKey]);
  const integration = useMemo(() => requester && scopeKey ? createMessageIntegration(requester) : null, [requester, scopeKey]);
  return {
    query: { data, isLoading, error, reloadWarning, conflictUnresolved, retry },
    commands: { ai, integration, update: { execute: executeUpdate, isPending: isUpdatePending, error: updateError } },
  };
}
