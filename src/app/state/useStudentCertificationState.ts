import { getStudents } from "../../entities/student/api/student-directory-repository";
import { useCallback, useEffect, useState } from "react";
import type { CertificationMaster, StudentCertification, StudentCertificationCatalogItem } from "../../entities/student/api/student-certification-mapper";
import {
  createCertificationMaster,
  createStudentCertification,
  deleteStudentCertification,
  getCertificationMasters,
  getMyCertificationCatalog,
  getStudentCertifications,
  updateCertificationMaster,
  updateStudentCertification,
  type CertificationRequester,
  type CertificationMasterInput,
  type StudentCertificationInput,
} from "../../entities/student/api/student-certification-repository";
import { getCertificationLearningData, replaceCertificationCourses, type ReplaceCertificationCourses } from "../../entities/student/api/certification-learning-data";
import { isApiError } from "../../shared/api/api-error";
import { useKeyedResources } from "../../shared/lib/keyed-resources";
import { useAsyncCommand } from "./async-command";

type Options = { studentId: string | null; includeInactive: boolean; role: "admin" | "teacher" | "staff" | "student"; canReadMasters: boolean };

export function useStudentCertificationState(
  onNotify: (message: string) => void,
  requester: CertificationRequester | null,
  { studentId, includeInactive, role, canReadMasters }: Options,
) {
  const [records, setRecords] = useState<StudentCertification[]>([]);
  const [masters, setMasters] = useState<CertificationMaster[]>([]);
  const [catalog, setCatalog] = useState<StudentCertificationCatalogItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const retry = useCallback(() => setRetryKey((key) => key + 1), []);
  const loadLearning = useCallback(async (certificationId: string, signal: AbortSignal) => {
    if (!requester) throw new Error("자격증 API에 연결되어 있지 않습니다.");
    return getCertificationLearningData(requester, certificationId, signal);
  }, [requester]);
  const learning = useKeyedResources(requester && canReadMasters && role !== "student" ? role : null, masters.map((master) => master.id), requester ? loadLearning : null);
  const reload = useCallback(async () => {
    if (!requester) return;
    const [recordPage, masterRows, catalogRows] = await Promise.all([
      studentId ? getStudentCertifications(requester, studentId) : Promise.resolve({ items: [] }),
      canReadMasters ? getCertificationMasters(requester, includeInactive) : Promise.resolve([]),
      role === "student" ? getMyCertificationCatalog(requester) : Promise.resolve([]),
    ]);
    setRecords(recordPage.items); setMasters(masterRows); setCatalog(catalogRows);
  }, [canReadMasters, includeInactive, requester, role, studentId]);

  useEffect(() => {
    if (!requester) {
      setRecords([]); setMasters([]); setCatalog([]); setError(null); setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    setIsLoading(true); setError(null);
    Promise.all([
      studentId ? getStudentCertifications(requester, studentId, controller.signal) : Promise.resolve({ items: [] }),
      canReadMasters ? getCertificationMasters(requester, includeInactive, controller.signal) : Promise.resolve([]),
      role === "student" ? getMyCertificationCatalog(requester, controller.signal) : Promise.resolve([]),
    ])
      .then(([recordPage, masterRows, catalogRows]) => {
        if (controller.signal.aborted) return;
        setRecords(recordPage.items); setMasters(masterRows); setCatalog(catalogRows);
      })
      .catch((cause: unknown) => {
        if (isApiError(cause) && cause.kind === "aborted") return;
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("자격증 정보를 불러오지 못했습니다."));
      })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [canReadMasters, includeInactive, requester, retryKey, role, studentId]);

  const refreshAfterMutation = async (successMessage: string) => {
    try { await reload(); }
    catch { throw new Error(`${successMessage} 최신 자격증 정보를 다시 확인하지 못했습니다. 다시 불러와 확인해 주세요.`); }
    onNotify(successMessage);
  };
  const refreshConflict = (cause: unknown) => {
    if (isApiError(cause) && cause.status === 409) { retry(); learning.retry(); }
  };

  const operator = useCallback(() => {
    if (!requester || !canReadMasters || (role !== "admin" && role !== "staff")) throw new Error("학생 자격증 편집 권한이 없습니다.");
    return requester;
  }, [requester, canReadMasters, role]);
  const search = useCallback(async (keyword: string, signal?: AbortSignal) => {
    const page = await getStudents(operator(), { keyword, page: 0, size: 20, signal });
    return { items: page.items, total: page.totalElements };
  }, [operator]);
  const findRecord = useCallback(async (id: string, certificationId: string, signal: AbortSignal) => {
    for (let index = 0; ; index++) {
      const page = await getStudentCertifications(operator(), id, signal, index);
      const record = page.items.find((item) => item.certificationId === certificationId);
      if (record || index + 1 >= page.totalPages) return record ?? null;
    }
  }, [operator]);
  const saveForStudent = useAsyncCommand(async ({ id, record, input }: {
    id: string; record: StudentCertification | null; input: StudentCertificationInput;
  }) => {
    const { status, targetDate, acquiredAt, memo } = input;
    try {
      if (record) await updateStudentCertification(operator(), id, record.id, record.version, { status, targetDate, acquiredAt, memo });
      else await createStudentCertification(operator(), id, input);
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) throw new Error("학생 기록이 변경되었습니다. 학생을 다시 선택해 주세요.");
      throw cause;
    }
    learning.retry();
    onNotify("학생 자격증을 저장했습니다.");
  });
  const createRecord = useAsyncCommand(async (input: StudentCertificationInput) => {
    if (!requester || !studentId) throw new Error("학생 자격증 API에 연결되어 있지 않습니다.");
    try { await createStudentCertification(requester, studentId, input); }
    catch (cause) { refreshConflict(cause); throw cause; }
    await refreshAfterMutation("학생 자격증을 추가했습니다.");
  });
  const updateRecord = useAsyncCommand(async ({ recordId, version, input }: { recordId: string; version: number; input: Omit<StudentCertificationInput, "certificationId"> }) => {
    if (!requester || !studentId) throw new Error("학생 자격증 API에 연결되어 있지 않습니다.");
    try { await updateStudentCertification(requester, studentId, recordId, version, input); }
    catch (cause) { refreshConflict(cause); throw cause; }
    await refreshAfterMutation("학생 자격증을 저장했습니다.");
  });
  const deleteRecord = useAsyncCommand(async ({ recordId, version }: { recordId: string; version: number }) => {
    if (!requester || !studentId) throw new Error("학생 자격증 API에 연결되어 있지 않습니다.");
    try { await deleteStudentCertification(requester, studentId, recordId, version); }
    catch (cause) { refreshConflict(cause); throw cause; }
    await refreshAfterMutation("학생 자격증을 삭제했습니다.");
  });
  const replaceCourses = useAsyncCommand(async (input: ReplaceCertificationCourses) => {
    if (!requester || (role !== "admin" && role !== "staff")) throw new Error("연결 과정을 편집할 권한이 없습니다.");
    try { await replaceCertificationCourses(requester, input); }
    catch (cause) {
      refreshConflict(cause);
      if (isApiError(cause) && cause.status === 409) throw new Error("다른 변경이 먼저 저장되었습니다. 최신 연결 과정을 다시 불러옵니다. 창을 닫고 다시 확인해 주세요.");
      if (isApiError(cause) && cause.status === 422) throw new Error("선택한 과정을 연결할 수 없습니다. 과정 목록을 다시 불러와 선택해 주세요.");
      throw cause;
    }
    learning.retry();
    await refreshAfterMutation("연결 과정을 저장했습니다.");
  });
  const createMaster = useAsyncCommand(async (input: CertificationMasterInput) => {
    if (!requester || (role !== "admin" && role !== "staff")) throw new Error("자격증 편집 권한이 없습니다.");
    await createCertificationMaster(requester, input);
    await refreshAfterMutation("자격증 종류를 추가했습니다.");
  });
  const updateMaster = useAsyncCommand(async (input: CertificationMasterInput & { id: string; active: boolean; version: number }) => {
    if (!requester || (role !== "admin" && role !== "staff")) throw new Error("자격증 편집 권한이 없습니다.");
    try { await updateCertificationMaster(requester, input); }
    catch (cause) { refreshConflict(cause); throw cause; }
    await refreshAfterMutation(input.active ? "자격증 종류를 저장했습니다." : "자격증 종류를 보관했습니다.");
  });

  return {
    query: { data: { records, masters, catalog }, isLoading, error, retry, learning },
    studentEditor: { search, findRecord, saveForStudent },
    commands: { createRecord, updateRecord, deleteRecord, createMaster, updateMaster, replaceCourses },
  };
}
