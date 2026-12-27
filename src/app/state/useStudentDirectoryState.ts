import { useCallback, useEffect, useRef, useState } from "react";
import { studentLabels, type StudentLabeler } from "../../entities/student/student-label";
import { changeEnrollments } from "../../entities/schedule/api/student-assignment-repository";
import {
  createStudent,
  getAllStudentDirectoryItems,
  getStudentDetail,
  getStudentOperations,
  getStudents,
  replaceStudentGuardians,
  updateStudentProfile,
  type GuardianRelationInput,
  type StudentProfileInput,
  type StudentOnboardingInput,
  type StudentRequester,
} from "../../entities/student/api/student-directory-repository";
import type { StudentDetail, StudentDirectoryItem, StudentOperation } from "../../entities/student/api/student-directory-mapper";
import type { StudentStatusDto } from "../../entities/student/api/student-directory-dto";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";
import { updateSmsConsent } from "../../entities/messages/api/message-repository";
import type { SmsConsentStatus } from "../../entities/guardian/sms-consent";
import { getFeedbackContactHistory, getFeedbackDeliveryHistory } from "../../entities/feedback/api/feedback-repository";
import type { FeedbackContact, FeedbackDeliveryHistory } from "../../entities/feedback/api/feedback-mapper";

const emptyPage = { labelStudent: studentLabels([]), items: [] as StudentDirectoryItem[], page: 0, size: 20, totalElements: 0, totalPages: 0 };

export function useStudentDirectoryState(onNotify: (message: string) => void, requester: StudentRequester | null, isStudentDirectoryPage: boolean) {
  const labels = useRef<StudentLabeler | null>(null);
  const [pageResult, setPageResult] = useState(emptyPage);
  const [keyword, setKeywordState] = useState("");
  const [grade, setGradeState] = useState("");
  const [selectedStatus, setStatusState] = useState<StudentStatusDto | undefined>("ACTIVE");
  const status = isStudentDirectoryPage ? selectedStatus : undefined;
  const [page, setPageState] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<StudentDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => { labels.current = null; }, [requester, retryKey]);
  const [operationRetryKey, setOperationRetryKey] = useState(0);
  const [operations, setOperations] = useState<{ items: StudentOperation[]; totalElements: number }>({ items: [], totalElements: 0 });
  const [operationsLoading, setOperationsLoading] = useState(false);
  const [operationsError, setOperationsError] = useState<Error | null>(null);
  const [messageHistory, setMessageHistory] = useState<FeedbackDeliveryHistory[]>([]);
  const [contactHistory, setContactHistory] = useState<FeedbackContact[]>([]);
  const [spreadsheetItems, setSpreadsheetItems] = useState<StudentDirectoryItem[]>([]);
  const [spreadsheetDetails, setSpreadsheetDetails] = useState<Record<string, StudentDetail>>({});
  const [spreadsheetLoading, setSpreadsheetLoading] = useState(false);
  const [spreadsheetError, setSpreadsheetError] = useState<Error | null>(null);
  const spreadsheetControllerRef = useRef<AbortController | null>(null);
  const selectionRef = useRef(selectedId);
  selectionRef.current = selectedId;
  const refreshRef = useRef<() => Promise<void>>(async () => undefined);

  const setKeyword = useCallback((next: string) => { setKeywordState(next); setPageState(0); }, []);
  const setGrade = useCallback((next: string) => { setGradeState(next); setPageState(0); }, []);
  const setStatus = useCallback((next?: StudentStatusDto) => {
    if (next === status) return;
    spreadsheetControllerRef.current?.abort();
    setSpreadsheetItems([]);
    setPageResult(emptyPage);
    setStatusState(next);
    setPageState(0);
  }, [status]);
  const setPage = useCallback((next: number) => setPageState(Math.max(0, next)), []);
  const select = useCallback((id: string | null) => { setSelectedId(id); setDetail(null); setError(null); }, []);
  const retry = useCallback(() => setRetryKey((key) => key + 1), []);
  const loadSpreadsheet = useCallback(async (filters: { keyword: string; grade: string; status?: StudentStatusDto }) => {
    if (!requester) return;
    spreadsheetControllerRef.current?.abort();
    const controller = new AbortController();
    spreadsheetControllerRef.current = controller;
    setSpreadsheetItems([]);
    setSpreadsheetDetails({});
    setSpreadsheetLoading(true);
    setSpreadsheetError(null);
    try {
      const allItems = await getAllStudentDirectoryItems(requester, controller.signal, filters);
      if (controller.signal.aborted) return;
      setSpreadsheetItems(allItems);
      const results = await Promise.allSettled(allItems.map((item) => getStudentDetail(requester, item.id, controller.signal)));
      if (controller.signal.aborted) return;
      const loaded = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      setSpreadsheetDetails(Object.fromEntries(loaded.map((item) => [item.id, item])));
      if (results.some((result) => result.status === "rejected")) setSpreadsheetError(new Error("일부 학생의 상세 정보를 불러오지 못했습니다."));
    } catch (cause) {
      if (isApiError(cause) && cause.kind === "aborted") return;
      if (!controller.signal.aborted) setSpreadsheetError(cause instanceof Error ? cause : new Error("엑셀 모드 정보를 불러오지 못했습니다."));
    } finally {
      if (!controller.signal.aborted) setSpreadsheetLoading(false);
    }
  }, [requester]);

  useEffect(() => {
    if (!requester) {
      spreadsheetControllerRef.current?.abort();
      setPageResult(emptyPage); setDetail(null); setError(null); setIsLoading(false); setDetailLoading(false);
      setSpreadsheetItems([]); setSpreadsheetDetails({}); setSpreadsheetError(null); setSpreadsheetLoading(false);
      return;
    }
    const controller = new AbortController();
    const load = async () => {
      setIsLoading(true); setError(null);
      try {
        const result = await getStudents(requester, { keyword, grade, status, page, signal: controller.signal });
        // Compare against the authorized directory, even when a filter or page hides the other student.
        const complete = !keyword && !grade && !status && result.totalPages <= 1;
        const labelStudent = complete ? studentLabels(result.items)
          : labels.current ?? await getAllStudentDirectoryItems(requester, controller.signal).then(studentLabels, () => null);
        if (!controller.signal.aborted) {
          labels.current = labelStudent;
          setPageResult({ ...result, labelStudent: labelStudent ?? emptyPage.labelStudent });
        }
      } catch (cause) {
        if (isApiError(cause) && cause.kind === "aborted") return;
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("학생 목록을 불러오지 못했습니다."));
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };
    refreshRef.current = () => { labels.current = null; return load(); };
    void load();
    return () => controller.abort();
  }, [grade, keyword, page, requester, retryKey, status]);

  useEffect(() => {
    if (!requester || !selectedId) return;
    const controller = new AbortController();
    setDetailLoading(true); setError(null);
    getStudentDetail(requester, selectedId, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setDetail(result); })
      .catch((cause: unknown) => {
        if (isApiError(cause) && cause.kind === "aborted") return;
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("학생 상세를 불러오지 못했습니다."));
      })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [requester, retryKey, selectedId]);

  useEffect(() => {
    if (!requester || !selectedId) { setContactHistory([]); return; }
    const controller = new AbortController();
    getFeedbackContactHistory(requester, selectedId, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setContactHistory(result.items); })
      .catch((cause: unknown) => { if (!(isApiError(cause) && cause.kind === "aborted") && !controller.signal.aborted) setContactHistory([]); });
    return () => controller.abort();
  }, [requester, retryKey, selectedId]);

  useEffect(() => {
    if (!requester || !selectedId) {
      setOperations({ items: [], totalElements: 0 }); setOperationsError(null); setOperationsLoading(false);
      return;
    }
    const controller = new AbortController();
    setOperationsLoading(true); setOperationsError(null);
    getStudentOperations(requester, selectedId, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setOperations(result); })
      .catch((cause: unknown) => {
        if (isApiError(cause) && cause.kind === "aborted") return;
        if (!controller.signal.aborted) setOperationsError(cause instanceof Error ? cause : new Error("학생 운영기록을 불러오지 못했습니다."));
      })
      .finally(() => { if (!controller.signal.aborted) setOperationsLoading(false); });
    return () => controller.abort();
  }, [operationRetryKey, requester, selectedId]);

  useEffect(() => {
    if (!requester || !selectedId) { setMessageHistory([]); return; }
    const controller = new AbortController();
    getFeedbackDeliveryHistory(requester, selectedId, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setMessageHistory(result.items); })
      .catch((cause: unknown) => { if (!(isApiError(cause) && cause.kind === "aborted") && !controller.signal.aborted) setMessageHistory([]); });
    return () => controller.abort();
  }, [requester, retryKey, selectedId]);

  const create = useAsyncCommand(async (input: StudentOnboardingInput) => {
    if (!requester) throw new Error("학생 API에 연결되어 있지 않습니다.");
    const studentId = await createStudent(requester, input);
    setSelectedId(studentId);
    void refreshRef.current().catch(() => onNotify("학생은 등록했습니다. 목록을 다시 불러와 주세요."));
    onNotify(`${input.name} 학생을 등록했습니다.`);
    return studentId;
  });

  const updateProfile = useAsyncCommand(async (input: StudentProfileInput) => {
    if (!requester) throw new Error("학생 API에 연결되어 있지 않습니다.");
    try { await updateStudentProfile(requester, input); }
    catch (cause) { await recoverConflict(cause, input.id); throw cause; }
    let latest: StudentDetail;
    try { [latest] = await Promise.all([getStudentDetail(requester, input.id), refreshRef.current()]); }
    catch { throw new Error("기본정보는 저장되었지만 최신 학생 정보를 다시 확인하지 못했습니다. 다시 불러와 확인해 주세요."); }
    if (selectionRef.current === latest.id) setDetail(latest);
    onNotify(`${latest.name} 학생 기본정보를 저장했습니다.`);
  });
  const replaceGuardians = useAsyncCommand(async ({ studentId, guardians }: { studentId: string; guardians: GuardianRelationInput[] }) => {
    if (!requester) throw new Error("학생 API에 연결되어 있지 않습니다.");
    try { await replaceStudentGuardians(requester, studentId, guardians); }
    catch (cause) { await recoverConflict(cause, studentId); throw cause; }
    let latest: StudentDetail;
    try { [latest] = await Promise.all([getStudentDetail(requester, studentId), refreshRef.current()]); }
    catch { throw new Error("보호자 관계는 저장되었지만 최신 정보를 다시 확인하지 못했습니다. 다시 불러와 확인해 주세요."); }
    if (selectionRef.current === latest.id) setDetail(latest);
    onNotify(`${latest.name} 학생의 보호자 관계를 저장했습니다.`);
  });

  /** Saves one guardian's consent and keeps the open detail in step. The caller restores its own view when this throws. */
  const changeSmsConsent = useAsyncCommand(async ({ studentId, guardianRelationId, status }: { studentId: string; guardianRelationId: string; status: SmsConsentStatus }) => {
    if (!requester) throw new Error("학생 API에 연결되어 있지 않습니다.");
    const saved = await updateSmsConsent(requester, { guardianRelationId, status });
    if (saved.status === null) {
      // The server answered with a state this screen does not know: read the student again instead of guessing.
      const latest = await getStudentDetail(requester, studentId);
      if (selectionRef.current === studentId) setDetail(latest);
      return null;
    }
    const savedStatus = saved.status;
    if (selectionRef.current === studentId) setDetail((current) => current && current.id === studentId ? { ...current, guardians: current.guardians.map((guardian) => guardian.relationId === saved.guardianRelationId ? { ...guardian, smsConsentStatus: savedStatus } : guardian) } : current);
    return savedStatus;
  });

  async function recoverConflict(cause: unknown, studentId: string) {
    if (!requester || !isApiError(cause) || cause.status !== 409) return;
    try { const latest = await getStudentDetail(requester, studentId); if (selectionRef.current === studentId) setDetail(latest); }
    catch { throw new Error("다른 변경과 충돌했습니다. 최신 학생 정보를 불러오지 못했으니 다시 불러와 확인해 주세요."); }
    throw new Error("다른 변경이 먼저 저장되었습니다. 최신 학생 정보를 다시 읽었습니다. 변경 내용을 확인한 뒤 다시 편집해 주세요.");
  }
  const addClass = useAsyncCommand(async (input: { studentId: string; classId: string; effectiveDate: string; idempotencyKey: string }) => {
    if (!requester) throw new Error("학생 API에 연결되어 있지 않습니다.");
    try { await changeEnrollments(requester, { kind: "add", classId: input.classId, studentIds: [input.studentId], effectiveDate: input.effectiveDate, idempotencyKey: input.idempotencyKey }); }
    catch (cause) { await recoverConflict(cause, input.studentId); throw cause; }
    try { const [latest] = await Promise.all([getStudentDetail(requester, input.studentId), refreshRef.current()]); if (selectionRef.current === input.studentId) setDetail(latest); }
    catch { throw new Error("반 추가는 저장되었지만 최신 정보를 확인하지 못했습니다. 다시 불러와 확인해 주세요."); }
    onNotify("학생의 수강 반을 추가했습니다.");
  });

  return {
    query: { data: { ...pageResult, detail, selectedId, filters: { keyword, grade, status } }, isLoading, isInitialLoading: isLoading && pageResult === emptyPage, detailLoading, error, retry, select, setKeyword, setGrade, setStatus, setPage,
      spreadsheet: { data: { items: spreadsheetItems, details: spreadsheetDetails }, isLoading: spreadsheetLoading, error: spreadsheetError, load: loadSpreadsheet },
      operations: { data: operations, isLoading: operationsLoading, error: operationsError, retry: () => setOperationRetryKey((key) => key + 1) }, messageHistory, contactHistory },
    commands: { create, updateProfile, replaceGuardians, addClass, changeSmsConsent },
  };
}
