import { useCallback, useEffect, useRef, useState } from "react";
import { canCreateStudentAccount, getStudentAccount, issueStudentAccount, createStudentAccount, type StudentAccountRequester } from "../../entities/account/api/student-account-repository";
import type { StudentAccount, StudentAccountSecret } from "../../entities/account/api/student-account-mapper";
import { isApiError } from "../../shared/api/api-error";
import { getAllStudentDirectoryItems } from "../../entities/student/api/student-directory-repository";
import { useAsyncCommand } from "./async-command";

export function useStudentAccountHandoff(requester: StudentAccountRequester | null, creationRequester: StudentAccountRequester | null, studentId: string | null, scopeKey: string | null, onIssued: () => void) {
  const [account, setAccount] = useState<StudentAccount | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [secret, setSecret] = useState<StudentAccountSecret | null>(null);
  const lastAttempt = useRef<string | null>(null);
  const submitting = useRef(false);
  const current = useRef({ studentId, scopeKey });
  current.current = { studentId, scopeKey };
  const retry = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => { setSecret(null); }, [scopeKey]);
  useEffect(() => {
    setAccount(null); setError(null); setMissing(false);
    const reader = requester ?? creationRequester;
    if (!reader || !studentId) { setIsLoading(false); return; }
    const controller = new AbortController();
    setIsLoading(true);
    const load = requester
      ? getStudentAccount(requester, studentId, controller.signal).then(result => { if (!controller.signal.aborted) setAccount(result); })
      : canCreateStudentAccount(reader, studentId, controller.signal).then(available => { if (!controller.signal.aborted) setMissing(available); });
    load.catch((cause: unknown) => {
      if (!controller.signal.aborted) {
        if (requester && isApiError(cause) && cause.status === 404) setMissing(true);
        else setError(new Error("계정 상태를 불러오지 못했습니다. 다시 불러와 주세요."));
      }
    }).finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [requester, creationRequester, studentId, scopeKey, revision]);
  const search = useCallback((keyword: string, signal: AbortSignal) => {
    if (!requester) return Promise.reject(new Error("계정을 관리할 권한이 없습니다."));
    return getAllStudentDirectoryItems(requester, signal, { keyword });
  }, [requester]);
  const create = useAsyncCommand(async (input: { studentId: string; loginId: string }) => {
    const creator = requester ?? creationRequester;
    if (!creator || (!requester && (input.studentId !== studentId || !missing))) throw new Error("계정을 만들 수 없습니다.");
    if (submitting.current) throw new Error("처리 중입니다.");
    submitting.current = true;
    try {
      const issued = await createStudentAccount(creator, input.studentId, input.loginId);
      if (current.current.scopeKey !== scopeKey) return;
      setSecret({ kind: "issued-accounts", accounts: [issued] });
      if (requester) onIssued();
      if (current.current.studentId === input.studentId) retry();
    } finally { submitting.current = false; }
  });
  const issue = useAsyncCommand(async (_: void) => {
    if (!requester || !studentId || !account) throw new Error("계정 상태를 먼저 확인해 주세요.");
    if (submitting.current) return;
    submitting.current = true;
    lastAttempt.current = studentId;
    const target = account; const targetStudentId = studentId;
    try {
      const issued = await issueStudentAccount(requester, account);
      if (current.current.scopeKey !== scopeKey) return;
      setSecret({ kind: "issued-accounts", accounts: [issued] });
      onIssued();
      if (current.current.studentId === targetStudentId) {
        if (target) setAccount({ ...target, status: issued.status, statusLabel: "사용 중", version: issued.version });
        else retry();
      }
    } catch (cause) {
      if (current.current.scopeKey === scopeKey && current.current.studentId === targetStudentId && isApiError(cause) && cause.status === 409) retry();
      throw new Error(isApiError(cause) && cause.status === 409
        ? "계정 상태가 변경되었습니다. 최신 상태를 확인해 주세요."
        : "계정 발급 결과를 확인하지 못했습니다. 상태를 다시 불러온 뒤 발급 전이면 재시도해 주세요.");
    } finally { submitting.current = false; }
  });
  return { creation: { search, create }, canManage: Boolean(requester), canCreate: Boolean(creationRequester), query: { data: account, missing, error, isLoading, retry }, issue: { ...issue, error: lastAttempt.current === studentId ? issue.error : null },
    secretDialog: { data: secret, dismiss: () => setSecret(null) } };
}
