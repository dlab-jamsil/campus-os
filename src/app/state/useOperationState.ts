import { getEnrollmentHistory, type HistoryLoader } from "../../entities/operation/api/enrollment-history";
import { useCallback, useEffect, useRef, useState } from "react";
import { confirmOperationLog, getMentionableAccounts, getOperationLogs, writeOperationLog, type OperationFilters, type OperationRequester, type WriteOperationInput } from "../../entities/operation/api/operation-log-repository";
import type { MentionableAccount, OperationCategory, OperationLog, OperationType } from "../../entities/operation/api/operation-log-mapper";
import { isApiError } from "../../shared/api/api-error";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { useAsyncCommand } from "./async-command";
import { useOperationStudentCandidates } from "./useOperationStudentCandidates";
import { editOperationLog, getOperationHistory, OperationConflictError, type OperationEditInput } from "../../entities/operation/api/operation-log-edit";

const today = () => getKoreaDateTimeParts().date;
const initialFilters: OperationFilters = { from: today(), to: today(), page: 0, size: 20 };
const emptyPage = { items: [] as OperationLog[], pagination: { page: 0, size: 20, totalElements: 0, totalPages: 0 } };

export function useOperationState(onNotify: (message: string) => void, requester: OperationRequester | null) {
  const loadEnrollmentHistory = useCallback<HistoryLoader>((...args) => {
    if (!requester) throw new Error("로그인이 필요합니다.");
    return getEnrollmentHistory(requester, ...args);
  }, [requester]);
  const studentCandidates = useOperationStudentCandidates(requester);
  const filterSearch = useOperationStudentCandidates(requester, !studentCandidates.query);
  const filterStudents = filterSearch.query || studentCandidates.query ? filterSearch
    : { ...studentCandidates, setQuery: filterSearch.setQuery };
  const retryStudentCandidates = studentCandidates.retry;
  const [pageResult, setPageResult] = useState(emptyPage);
  const [mentionables, setMentionables] = useState<MentionableAccount[]>([]);
  const [filters, setFilters] = useState<OperationFilters>(initialFilters);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const refreshRef = useRef<() => Promise<void>>(async () => undefined);

  const load = useCallback(async (target: OperationFilters, signal?: AbortSignal) => {
    if (!requester) return;
    const [logs, accounts] = await Promise.all([getOperationLogs(requester, target, signal), getMentionableAccounts(requester, signal)]);
    if (!signal?.aborted) { setPageResult(logs); setMentionables(accounts); }
  }, [requester]);

  useEffect(() => {
    if (!requester) { setPageResult(emptyPage); setMentionables([]); setError(null); setIsLoading(false); return; }
    const controller = new AbortController();
    const refresh = async () => { setIsLoading(true); setError(null); try { await load(filters, controller.signal); } catch (cause) {
      if (isApiError(cause) && cause.kind === "aborted") return;
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("운영기록을 불러오지 못했습니다."));
      throw cause;
    } finally { if (!controller.signal.aborted) setIsLoading(false); } };
    refreshRef.current = refresh; void refresh().catch(() => undefined); return () => controller.abort();
  }, [filters, load, requester, retryKey]);

  const updateFilters = useCallback((next: Partial<OperationFilters>) => setFilters((current) => ({ ...current, ...next, page: next.page ?? 0 })), []);
  const retry = useCallback(() => {
    setRetryKey((key) => key + 1);
  }, []);
  const add = useAsyncCommand(async (input: WriteOperationInput) => {
    if (!requester) throw new Error("운영기록 API에 연결되어 있지 않습니다.");
    const saved = await writeOperationLog(requester, input);
    try { await refreshRef.current(); } catch { setPageResult((current) => ({ ...current, items: [saved, ...current.items] })); }
    onNotify("운영기록을 저장했습니다.");
    return saved;
  });
  const confirm = useAsyncCommand(async (target: OperationLog) => {
    if (!requester) throw new Error("운영기록 API에 연결되어 있지 않습니다.");
    await confirmOperationLog(requester, target.id);
    try { await refreshRef.current(); onNotify("운영기록을 확인했습니다."); }
    catch { onNotify("확인은 저장했습니다. 최신 확인 상태를 다시 불러와 주세요."); }
  });

  const edit = useAsyncCommand(async (input: OperationEditInput) => {
    if (!requester) throw new Error("운영기록 API에 연결되어 있지 않습니다.");
    const replace = (saved: OperationLog) => setPageResult((current) => ({ ...current, items: current.items.map((row) => row.id === saved.id ? saved : row) }));
    try { const saved = await editOperationLog(requester, input); replace(saved); onNotify("운영기록을 수정했습니다."); return saved; }
    catch (cause) { if (cause instanceof OperationConflictError) replace(cause.current); throw cause; }
  });
  const history = useCallback(async (id: string, page: number) => {
    if (!requester) throw new Error("운영기록 API에 연결되어 있지 않습니다.");
    return getOperationHistory(requester, id, page);
  }, [requester]);

  return {
    query: {
      data: { ...pageResult, mentionables, filters, students: studentCandidates.data },
      isLoading,
      error,
      retry,
      updateFilters,
    },
    filterStudents,
    studentCandidates: {
      error: studentCandidates.error,
      isLoading: studentCandidates.isLoading,
      retry: retryStudentCandidates,
      search: studentCandidates.setQuery,
    },
    history, loadEnrollmentHistory,
    commands: { add, confirm, edit },
  };
}

export type { OperationCategory, OperationType };
