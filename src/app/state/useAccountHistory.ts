import { useCallback, useEffect, useState } from "react";
import type { ManagedAccountRequester } from "../../entities/account/api/managed-account-repository";
import { getAccountHistory, type AccountHistoryPage } from "../../entities/account/api/account-history-repository";
const empty: AccountHistoryPage = { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
export function useAccountHistory(requester: ManagedAccountRequester | null, scopeKey: string | null) {
  const [enabled, setEnabled] = useState(false);
  const [page, setPage] = useState(0);
  const [data, setData] = useState(empty);
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => { setEnabled(false); setPage(0); setData(empty); }, [scopeKey]);
  useEffect(() => {
    if (!requester || !enabled) { setData(empty); setError(null); setIsLoading(false); return; }
    const controller = new AbortController();
    setIsLoading(true); setError(null);
    getAccountHistory(requester, page, controller.signal).then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch(() => { if (!controller.signal.aborted) setError(new Error("계정 변경 이력을 불러오지 못했습니다.")); })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [requester, enabled, scopeKey, page, revision]);
  return { data, error, isLoading, enabled, setEnabled, setPage, retry };
}
