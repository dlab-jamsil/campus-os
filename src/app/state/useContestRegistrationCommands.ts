import { useCallback } from "react";
import { getStudents } from "../../entities/student/api/student-directory-repository";
import { createStudentContestRecord, updateStudentContestRecord, getStudentContestRecords, type StudentContestRecord, type StudentContestRecordInput } from "../../entities/student/api/student-contest-record-repository";
import { deleteContestRegistration, saveContestRegistration, type ContestRegistration, type SaveContestRegistration } from "../../entities/contest/contest-registrations";
import type { ContestRequester } from "../../entities/contest/contest-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

export function useContestRegistrationCommands(requester: ContestRequester | null, canManage: boolean, retry: () => void, notify: (message: string) => void) {
  const authorized = useCallback(() => {
    if (!requester || !canManage) throw new Error("접수 명단을 편집할 권한이 없습니다.");
    return requester;
  }, [requester, canManage]);
  const mutation = async (action: () => Promise<unknown>) => {
    try { await action(); }
    catch (cause) {
      if (isApiError(cause) && cause.status === 409) { retry(); throw new Error("다른 변경 또는 중복 접수가 있습니다. 최신 명단을 다시 불러옵니다. 창을 닫고 변경 내용을 확인해 주세요."); }
      if (isApiError(cause) && cause.status === 422) throw new Error("학생 또는 결과 기록을 연결할 수 없습니다. 학생과 결과를 다시 선택해 주세요. 취소한 접수에는 결과를 연결할 수 없습니다.");
      throw cause;
    }
    retry(); notify("접수 명단을 저장했습니다.");
  };
  const saveRegistration = useAsyncCommand((input: SaveContestRegistration) => mutation(() => saveContestRegistration(authorized(), input)));
  const removeRegistration = useAsyncCommand((input: Pick<ContestRegistration, "contestId" | "id" | "version">) => mutation(() => deleteContestRegistration(authorized(), input)));
  const searchRegistrationStudents = useCallback(async (keyword: string, signal?: AbortSignal) => {
    const page = await getStudents(authorized(), { keyword, page: 0, size: 20, signal });
    return { items: page.items.map(({ id, name, grade }) => ({ id, name, grade })), total: page.totalElements };
  }, [authorized]);
  const loadRegistrationResults = useCallback(async (studentId: string, contestId: string, signal?: AbortSignal) =>
    (await getStudentContestRecords(authorized(), studentId, signal)).filter((record) => record.contestId === contestId && record.studentId === studentId), [authorized]);
  const saveResult = useAsyncCommand(async ({ studentId, record, input }: {
    studentId: string; record: StudentContestRecord | null; input: StudentContestRecordInput;
  }) => {
    if (!record) return createStudentContestRecord(authorized(), studentId, input);
    const updated = await updateStudentContestRecord(authorized(), studentId, record.id, record.version, input);
    retry();
    return updated;
  });
  return { saveResult, saveRegistration, removeRegistration, searchRegistrationStudents, loadRegistrationResults };
}
