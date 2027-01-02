import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { parseStudentDetailDto, parseStudentDirectoryPageDto, parseStudentOperationPageDto, type GuardianRelationshipDto, type StudentStatusDto } from "./student-directory-dto";
import { mapStudentDetail, mapStudentDirectoryItem, mapStudentOperation, type StudentDetail, type StudentDirectoryItem } from "./student-directory-mapper";
import { asId, asRecord } from "../../../shared/api/wire-contract";

export type StudentRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };
export type StudentDirectoryQuery = { keyword?: string; status?: StudentStatusDto; grade?: string; instructorId?: string; stageId?: string; page: number; size?: number; signal?: AbortSignal };
export type StudentProfileInput = Pick<StudentDetail, "name" | "birthDate" | "schoolName" | "grade" | "phone" | "email" | "address" | "memo"> & { id: string; paymentPhone?: string | null; status?: StudentStatusDto; confirmRegistration?: boolean };
export type GuardianRelationInput = { guardianId?: string; name?: string | null; phone?: string; contactMemo?: string | null; relationship: GuardianRelationshipDto; primary: boolean };
export type StudentOnboardingInput = Omit<StudentProfileInput, "id" | "confirmRegistration" | "status"> & { status: StudentStatusDto; classId: string; initialStageId: string | null; firstClassDate?: string; guardians: GuardianRelationInput[] };

export const getStudents = async (requester: StudentRequester, query: StudentDirectoryQuery) => {
  const params = new URLSearchParams({ page: String(query.page), size: String(query.size ?? 20), sort: "name,asc" });
  if (query.keyword?.trim()) params.set("keyword", query.keyword.trim());
  if (query.status) params.set("status", query.status);
  if (query.grade?.trim()) params.set("grade", query.grade.trim());
  if (query.instructorId) params.set("instructorId", query.instructorId);
  if (query.stageId) params.set("stageId", query.stageId);
  const response = await requester.request(`/v1/students?${params.toString()}`, { signal: query.signal });
  const page = parseStudentDirectoryPageDto(response.data);
  return { items: page.items.map(mapStudentDirectoryItem), page: page.page, size: page.size, totalElements: page.totalElements, totalPages: page.totalPages };
};

export const getAllStudentDirectoryItems = async (
  requester: StudentRequester,
  signal?: AbortSignal,
  filters: Pick<StudentDirectoryQuery, "keyword" | "status" | "grade" | "instructorId" | "stageId"> = {},
): Promise<StudentDirectoryItem[]> => {
  const first = await getStudents(requester, { ...filters, page: 0, size: 100, signal });
  const remaining = await Promise.all(
    Array.from({ length: Math.max(first.totalPages - 1, 0) }, (_, index) =>
      getStudents(requester, { ...filters, page: index + 1, size: 100, signal }),
    ),
  );
  const uniqueStudents = new Map(
    [first, ...remaining]
      .flatMap((page) => page.items)
      .map((student) => [student.id, student]),
  );
  return [...uniqueStudents.values()];
};

export const getStudentDetail = async (requester: StudentRequester, id: string, signal?: AbortSignal) => {
  const response = await requester.request(`/v1/students/${encodeURIComponent(id)}`, { signal });
  return mapStudentDetail(parseStudentDetailDto(response.data));
};

// 연락이 필요할 때만 대표 보호자 번호를 조회한다. 서버가 계정 권한에 따라 가린 값을 줄 수 있다.
export const getPrimaryGuardianPhone = async (requester: StudentRequester, studentId: string) => {
  const detail = await getStudentDetail(requester, studentId);
  const guardian = detail.guardians.find((item) => item.primary) ?? detail.guardians[0];
  return guardian?.phone ?? null;
};

export const getStudentOperations = async (requester: StudentRequester, id: string, signal?: AbortSignal) => {
  const response = await requester.request(`/v1/students/${encodeURIComponent(id)}/operations?page=0&size=20`, { signal });
  const result = parseStudentOperationPageDto(response.data);
  return { items: result.items.map(mapStudentOperation), totalElements: result.totalElements };
};

// 보호자명은 선택 입력이다. 입력란을 비우면 null로 보내고, 값을 다루지 않은 요청(undefined)은 그대로 생략한다.
const optionalName = (name: string | null | undefined) => name === undefined ? undefined : name?.trim() || null;

export const createStudent = async (requester: StudentRequester, input: StudentOnboardingInput) => {
  const response = await requester.request(`/v1/students`, { method: "POST", body: {
    name: input.name, birthDate: input.birthDate, schoolName: input.schoolName, grade: input.grade,
    ...(input.paymentPhone != null ? { paymentPhone: input.paymentPhone.trim() } : {}),
    phone: input.phone, email: input.email, address: input.address, memo: input.memo, status: input.status,
    classId: Number(input.classId), initialStageId: input.initialStageId ? Number(input.initialStageId) : null,
    ...(input.firstClassDate ? { firstClassDate: input.firstClassDate } : {}),
    guardians: input.guardians.map((guardian) => ({ name: optionalName(guardian.name), phone: guardian.phone,
      contactMemo: guardian.contactMemo, relationship: guardian.relationship, primary: guardian.primary })),
  } });
  return String(asId(asRecord(response.data).studentId, "response.studentId"));
};

export const updateStudentProfile = async (requester: StudentRequester, input: StudentProfileInput) => {
  await requester.request(`/v1/students/${encodeURIComponent(input.id)}`, { method: "PUT", body: {
    name: input.name, birthDate: input.birthDate, schoolName: input.schoolName, grade: input.grade,
    ...(input.paymentPhone != null ? { paymentPhone: input.paymentPhone.trim() } : {}),
    phone: input.phone, email: input.email, address: input.address, memo: input.memo,
    ...(input.status !== undefined ? { status: input.status === "TEMPORARY" ? "ACTIVE" : input.status } : {}),
    ...(input.confirmRegistration && { confirmRegistration: true }),
  } });
};

export const replaceStudentGuardians = async (requester: StudentRequester, studentId: string, guardians: GuardianRelationInput[]) => {
  await requester.request(`/v1/students/${encodeURIComponent(studentId)}/guardians`, { method: "PUT", body: { guardians: guardians.map((guardian) => ({
    guardianId: guardian.guardianId ? Number(guardian.guardianId) : null,
    name: optionalName(guardian.name),
    phone: guardian.phone,
    contactMemo: guardian.contactMemo,
    relationship: guardian.relationship,
    primary: guardian.primary,
  })) } });
};
