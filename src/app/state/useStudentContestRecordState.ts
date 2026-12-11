import { useCallback, useEffect, useState } from "react";
import { getContests } from "../../entities/contest/contest-repository";
import {
  createStudentContestRecord, deleteStudentContestRecord, getStudentContestRecords, updateStudentContestRecord,
  type ContestRecordRequester, type StudentContestRecord, type StudentContestRecordInput,
} from "../../entities/student/api/student-contest-record-repository";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

export type ContestOption = { id: string; name: string; organizer: string };

/** 선택한 학생의 대회 참가·수상 기록과 연결할 수 있는 등록 대회 목록. */
export function useStudentContestRecordState(onNotify: (message: string) => void, requester: (ContestRecordRequester & AuthenticatedRequester) | null, studentId: string | null) {
  const [records, setRecords] = useState<StudentContestRecord[]>([]);
  const [contests, setContests] = useState<ContestOption[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const retry = useCallback(() => setRetryKey((key) => key + 1), []);

  useEffect(() => {
    if (!requester || !studentId) { setRecords([]); setError(null); setIsLoading(false); return; }
    const controller = new AbortController();
    setIsLoading(true); setError(null);
    getStudentContestRecords(requester, studentId, controller.signal)
      .then((items) => { if (!controller.signal.aborted) setRecords(items); })
      .catch((cause: unknown) => {
        if (isApiError(cause) && cause.kind === "aborted") return;
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("대회 기록을 불러오지 못했습니다."));
      })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [requester, retryKey, studentId]);

  // 등록 대회는 연결을 돕는 선택지일 뿐이라, 불러오지 못해도 대회명 직접 입력으로 기록할 수 있다.
  useEffect(() => {
    if (!requester || !studentId) { setContests([]); return; }
    const controller = new AbortController();
    getContests(requester, controller.signal)
      .then((items) => { if (!controller.signal.aborted) setContests(items.map((item) => ({ id: item.id, name: item.name, organizer: item.organizer }))); })
      .catch(() => { if (!controller.signal.aborted) setContests([]); });
    return () => controller.abort();
  }, [requester, studentId]);

  const reload = async (message: string) => {
    if (!requester || !studentId) return;
    try { setRecords(await getStudentContestRecords(requester, studentId)); }
    catch { throw new Error(`${message} 최신 대회 기록을 다시 확인하지 못했습니다. 다시 불러와 확인해 주세요.`); }
    onNotify(message);
  };
  const run = async (action: () => Promise<unknown>) => {
    try { await action(); }
    catch (cause) { if (isApiError(cause) && cause.status === 409) retry(); throw cause; }
  };
  const require = () => {
    if (!requester || !studentId) throw new Error("대회 기록 API에 연결되어 있지 않습니다.");
    return { requester, studentId };
  };

  const create = useAsyncCommand(async (input: StudentContestRecordInput) => {
    const target = require();
    await run(() => createStudentContestRecord(target.requester, target.studentId, input));
    await reload("대회 기록을 추가했습니다.");
  });
  const update = useAsyncCommand(async ({ recordId, version, input }: { recordId: string; version: number; input: StudentContestRecordInput }) => {
    const target = require();
    await run(() => updateStudentContestRecord(target.requester, target.studentId, recordId, version, input));
    await reload("대회 기록을 저장했습니다.");
  });
  const remove = useAsyncCommand(async ({ recordId, version }: { recordId: string; version: number }) => {
    const target = require();
    await run(() => deleteStudentContestRecord(target.requester, target.studentId, recordId, version));
    await reload("대회 기록을 삭제했습니다.");
  });

  return { query: { data: { records, contests }, isLoading, error, retry }, commands: { create, update, remove } };
}
