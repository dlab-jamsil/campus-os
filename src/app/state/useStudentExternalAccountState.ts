import { useCallback, useEffect, useState } from "react";
import type { StudentExternalAccount } from "../../entities/student/api/student-external-account-mapper";
import {
  createStudentExternalAccount,
  deactivateStudentExternalAccount,
  getStudentExternalAccounts,
  updateStudentExternalAccount,
  type StudentExternalAccountInput,
  type StudentExternalAccountRequester,
} from "../../entities/student/api/student-external-account-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

type Options = { studentId: string | null; canManage: boolean };

export function useStudentExternalAccountState(
  onNotify: (message: string) => void,
  requester: StudentExternalAccountRequester | null,
  { studentId, canManage }: Options,
) {
  const [items, setItems] = useState<StudentExternalAccount[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const retry = useCallback(() => setRetryKey((key) => key + 1), []);

  const reload = useCallback(async () => {
    if (!requester || !studentId) return;
    const page = await getStudentExternalAccounts(requester, studentId, canManage);
    setItems(page.items);
  }, [canManage, requester, studentId]);

  useEffect(() => {
    if (!requester || !studentId) {
      setItems([]); setError(null); setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    setItems([]); setIsLoading(true); setError(null);
    getStudentExternalAccounts(requester, studentId, canManage, controller.signal)
      .then((page) => { if (!controller.signal.aborted) setItems(page.items); })
      .catch((cause: unknown) => {
        if (isApiError(cause) && cause.kind === "aborted") return;
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("외부 학습 계정을 불러오지 못했습니다."));
      })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [canManage, requester, retryKey, studentId]);

  const refreshAfterMutation = async (message: string) => {
    try { await reload(); }
    catch { throw new Error(`${message} 최신 계정 정보를 다시 확인하지 못했습니다.`); }
    onNotify(message);
  };
  const refreshConflict = (cause: unknown) => {
    if (isApiError(cause) && cause.status === 409) retry();
  };
  const create = useAsyncCommand(async (input: StudentExternalAccountInput) => {
    if (!requester || !studentId) throw new Error("외부 학습 계정 API에 연결되어 있지 않습니다.");
    await createStudentExternalAccount(requester, studentId, input);
    await refreshAfterMutation("외부 학습 계정을 추가했습니다.");
  });
  const update = useAsyncCommand(async ({ accountId, version, input }: {
    accountId: string;
    version: number;
    input: StudentExternalAccountInput & { active: boolean };
  }) => {
    if (!requester || !studentId) throw new Error("외부 학습 계정 API에 연결되어 있지 않습니다.");
    try { await updateStudentExternalAccount(requester, studentId, accountId, version, input); }
    catch (cause) { refreshConflict(cause); throw cause; }
    await refreshAfterMutation("외부 학습 계정을 저장했습니다.");
  });
  const deactivate = useAsyncCommand(async ({ accountId, version }: { accountId: string; version: number }) => {
    if (!requester || !studentId) throw new Error("외부 학습 계정 API에 연결되어 있지 않습니다.");
    try { await deactivateStudentExternalAccount(requester, studentId, accountId, version); }
    catch (cause) { refreshConflict(cause); throw cause; }
    await refreshAfterMutation("외부 학습 계정을 사용 안 함으로 변경했습니다.");
  });

  return {
    query: { data: { items }, isLoading, error, retry },
    commands: { create, update, deactivate },
  };
}
