import { deleteAccount, type AccountDeletionTarget } from "../../entities/account/api/account-deletion-repository";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StudentAccountPage, StudentAccountSecret, StudentAccountStatus } from "../../entities/account/api/student-account-mapper";
import {
  getStudentAccounts,
  issuePendingStudentAccounts,
  reissueStudentTemporaryPassword,
  updateStudentAccount,
  type StudentAccountListQuery,
  type StudentAccountRequester,
  type ReissueStudentTemporaryPasswordInput,
  type UpdateStudentAccountInput,
} from "../../entities/account/api/student-account-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

const emptyPage: StudentAccountPage = {
  items: [],
  page: 0,
  size: 20,
  totalElements: 0,
  totalPages: 0,
};

const getValidStudentAccountPage = async (
  requester: StudentAccountRequester,
  query: StudentAccountListQuery,
) => {
  const requestedPage = query.page ?? 0;
  const result = await getStudentAccounts(requester, query);
  const validPage = result.totalPages === 0
    ? 0
    : Math.min(requestedPage, result.totalPages - 1);

  if (validPage === requestedPage || result.totalPages === 0) {
    return { page: validPage, result };
  }

  const corrected = await getStudentAccounts(requester, { ...query, page: validPage });
  return { page: validPage, result: corrected };
};

export function useStudentAccountState(
  onNotify: (message: string) => void,
  requester: StudentAccountRequester | null,
  onDeleted: () => void,
  detailRequester: StudentAccountRequester | null,
) {
  const [pageResult, setPageResult] = useState(emptyPage);
  const [keyword, setKeywordState] = useState("");
  const [status, setStatusState] = useState<StudentAccountStatus | undefined>();
  const [secretDialog, setSecretDialog] = useState<StudentAccountSecret | null>(null);
  const [page, setPageState] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const latestQuery = useRef({ keyword, status, page });
  latestQuery.current = { keyword, status, page };

  const setKeyword = useCallback((value: string) => {
    setKeywordState(value);
    setPageState(0);
  }, []);
  const setStatus = useCallback((value?: StudentAccountStatus) => {
    setStatusState(value);
    setPageState(0);
  }, []);
  const setPage = useCallback((value: number) => setPageState(Math.max(0, value)), []);
  const retry = useCallback(() => setRetryKey((value) => value + 1), []);
  const dismissSecretDialog = useCallback(() => setSecretDialog(null), []);

  const refresh = useCallback(async () => {
    if (!requester) return emptyPage;
    const query = latestQuery.current;
    const { page: validPage, result } = await getValidStudentAccountPage(requester, query);
    if (validPage !== query.page) {
      latestQuery.current = { ...query, page: validPage };
      setPageState(validPage);
    }
    setPageResult(result);
    return result;
  }, [requester]);

  useEffect(() => {
    if (!requester) {
      setPageResult(emptyPage);
      setError(null);
      setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);
    getValidStudentAccountPage(requester, { keyword, status, page, signal: controller.signal })
      .then(({ page: validPage, result }) => {
        if (controller.signal.aborted) return;
        if (validPage !== page) {
          latestQuery.current = { keyword, status, page: validPage };
          setPageState(validPage);
        }
        setPageResult(result);
      })
      .catch((cause: unknown) => {
        if (isApiError(cause) && cause.kind === "aborted") return;
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause : new Error("학생 계정 목록을 불러오지 못했습니다."));
        }
      })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [keyword, page, requester, retryKey, status]);

  const issuePending = useAsyncCommand(async (_input: void) => {
    if (!requester) throw new Error("학생 계정 API에 연결되어 있지 않습니다.");
    const issued = await issuePendingStudentAccounts(requester);
    if (issued.items.length > 0) setSecretDialog({ kind: "issued-accounts", accounts: issued.items });
    const issuedById = new Map(issued.items.map((item) => [item.accountId, item]));
    setPageResult((current) => ({
      ...current,
      items: current.items.map((item) => {
        const updated = issuedById.get(item.id);
        return updated ? { ...item, status: updated.status, statusLabel: "사용 중", version: updated.version } : item;
      }),
    }));
    onNotify(issued.issuedCount > 0
      ? `${issued.issuedCount}개 학생 계정을 발급했습니다.`
      : "새로 발급할 학생 계정이 없습니다.");
    globalThis.setTimeout(() => {
      void refresh().catch(() => {
        onNotify("계정은 발급했습니다. 임시 비밀번호를 먼저 전달하고 목록은 나중에 다시 확인해 주세요.");
      });
    }, 0);
    return issued;
  });

  const mutationRequester = requester ?? detailRequester;
  const update = useAsyncCommand(async (input: UpdateStudentAccountInput) => {
    if (!mutationRequester) throw new Error("학생 계정 API에 연결되어 있지 않습니다.");
    let saved;
    try {
      saved = await updateStudentAccount(mutationRequester, input);
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) {
        try {
          await refresh();
        } catch {
          // Keep the actionable version-conflict error even if the recovery reload is unavailable.
        }
      }
      throw cause;
    }
    setPageResult((current) => ({ ...current, items: current.items.map((item) => item.id === saved.id ? saved : item) }));
    try {
      await refresh();
    } catch {
      onNotify(`${saved.studentName} 학생 계정은 저장했습니다. 목록은 나중에 다시 확인해 주세요.`);
      throw new Error("계정은 저장했지만 최신 목록을 다시 확인하지 못했습니다. 저장된 값은 화면에 반영했습니다.");
    }
    onNotify(`${saved.studentName} 학생 계정을 저장했습니다.`);
    return saved;
  });

  const reissueTemporaryPassword = useAsyncCommand(async (input: ReissueStudentTemporaryPasswordInput) => {
    if (!mutationRequester) throw new Error("학생 계정 API에 연결되어 있지 않습니다.");
    let result;
    try {
      result = await reissueStudentTemporaryPassword(mutationRequester, input);
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) {
        try {
          await refresh();
        } catch {
          // Keep the actionable version-conflict error even if the recovery reload is unavailable.
        }
      }
      throw cause;
    }
    setSecretDialog({ kind: "temporary-password", account: { ...result, loginId: input.loginId } });
    setPageResult((current) => ({
      ...current,
      items: current.items.map((item) => item.id === result.accountId
        ? { ...item, status: result.status, statusLabel: "사용 중", version: result.version }
        : item),
    }));
    onNotify("임시 비밀번호를 새로 발급했습니다. 지금 안전하게 전달해 주세요.");
    globalThis.setTimeout(() => {
      void refresh().catch(() => {
        onNotify("임시 비밀번호는 발급했습니다. 지금 전달하고 목록은 나중에 다시 확인해 주세요.");
      });
    }, 0);
    return result;
  });

  const remove = useAsyncCommand(async (input: AccountDeletionTarget) => {
    if (!mutationRequester) throw new Error("학생 계정 API에 연결되어 있지 않습니다.");
    try { await deleteAccount(mutationRequester, input); }
    catch (cause) { if (isApiError(cause) && [404, 409].includes(cause.status ?? 0)) retry(); throw cause; }
    setPageResult(current => ({ ...current, items: current.items.filter(item => item.id !== input.accountId), totalElements: Math.max(0, current.totalElements - 1) }));
    setSecretDialog(null); onDeleted(); onNotify("학생 계정을 삭제했습니다. 학생 정보와 학습 기록은 유지됩니다.");
    retry();
  });

  return {
    query: {
      countPending: useCallback(async (signal: AbortSignal) => {
        if (!requester) throw new Error("학생 계정을 조회할 수 없습니다.");
        return (await getStudentAccounts(requester, { status: "issuance-pending", size: 1, signal })).totalElements;
      }, [requester]),
      data: { ...pageResult, filters: { keyword, status } },
      isLoading, isInitialLoading: isLoading && pageResult === emptyPage,
      error,
      retry,
      setKeyword,
      setStatus,
      setPage,
    },
    commands: {
      issuePending, update, reissueTemporaryPassword, remove,
    },
    secretDialog: { data: secretDialog, dismiss: dismissSecretDialog },
  };
}
