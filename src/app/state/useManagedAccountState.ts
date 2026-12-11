import { deleteAccount } from "../../entities/account/api/account-deletion-repository";
import { useCallback, useEffect, useState } from "react";
import { changeManagedLoginId, createManagedAccount, getManagedAccounts, reissueManagedPassword,
  type CreateManagedAccountInput, type IssuedManagedAccount, type ManagedAccount,
  type ManagedAccountRequester, type ManagedAccountTarget } from "../../entities/account/api/managed-account-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

export function useManagedAccountState(onNotify: (message: string) => void, requester: ManagedAccountRequester | null, scopeKey: string | null, onDeleted: () => void) {
  const [items, setItems] = useState<ManagedAccount[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  const [secret, setSecret] = useState<IssuedManagedAccount | null>(null);
  useEffect(() => { setSecret(null); }, [scopeKey]);
  const retry = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    if (!requester) { setItems([]); setError(null); setIsLoading(false); return; }
    const controller = new AbortController();
    setIsLoading(true); setError(null);
    getManagedAccounts(requester, controller.signal).then((result) => {
      if (!controller.signal.aborted) setItems(result);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("계정 목록을 불러오지 못했습니다."));
    }).finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [requester, revision, scopeKey]);
  const requireRequester = () => {
    if (!requester) throw new Error("계정 관리에 연결되어 있지 않습니다.");
    return requester;
  };
  const remember = (account: ManagedAccount) => setItems((current) => [account, ...current.filter((item) => item.id !== account.id)]);
  const recoverConflict = (cause: unknown): never => {
    if (isApiError(cause) && cause.status === 409) retry();
    throw cause;
  };
  const create = useAsyncCommand(async (input: CreateManagedAccountInput) => {
    const issued = await createManagedAccount(requireRequester(), input);
    setSecret(issued); remember(issued.account); onNotify("계정을 추가했습니다. 임시 비밀번호를 전달해 주세요.");
    return issued.account;
  });
  const update = useAsyncCommand(async (input: ManagedAccountTarget & { loginId: string }) => {
    try {
      const account = await changeManagedLoginId(requireRequester(), input);
      remember(account); onNotify("아이디를 변경했습니다. 변경한 아이디로 다시 로그인해야 합니다.");
      return account;
    } catch (cause) { return recoverConflict(cause); }
  });
  const reissue = useAsyncCommand(async (input: ManagedAccountTarget) => {
    try {
      const issued = await reissueManagedPassword(requireRequester(), input);
      setSecret(issued); remember(issued.account); return issued.account;
    } catch (cause) { return recoverConflict(cause); }
  });
  const remove = useAsyncCommand(async (input: ManagedAccountTarget) => {
    try { await deleteAccount(requireRequester(), input); }
    catch (cause) { if (isApiError(cause) && [404, 409].includes(cause.status ?? 0)) retry(); throw cause; }
    setItems(current => current.filter(item => item.id !== input.accountId));
    setSecret(current => current?.account.id === input.accountId ? null : current);
    retry(); onDeleted(); onNotify("계정을 삭제했습니다. 기존 로그인은 모두 만료됩니다.");
  });
  return { query: { data: items, isLoading, error, retry }, commands: { create, update, reissue, remove },
    secretDialog: { data: secret, dismiss: () => setSecret(null) } };
}
