import { expect, test } from "@playwright/test";
import {
  createStudent,
  getStudentDetail,
  getAllStudentDirectoryItems,
  getStudents,
  getStudentOperations,
  replaceStudentGuardians,
  updateStudentProfile,
  type StudentRequester,
} from "../../src/entities/student/api/student-directory-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";

const enrollment = { enrollmentId: 501, enrollmentStatus: "ENROLLED", classId: 601, className: "토요 파이썬", courseId: 701, courseName: "Python C1", instructorId: 801, instructorName: "Young" };
const progress = { progressId: 901, courseId: 701, stageId: 1001, stageName: "C1 반복문" };
const directoryItem = { studentId: 401, name: "동명이인", grade: "초5", status: "ACTIVE", primaryGuardianRelationId: 301, primaryGuardianId: 201, primaryGuardianName: "김보호", primaryGuardianPhone: "010-****-5678", activeEnrollments: [enrollment], progressSummaries: [progress], feedbackStatus: "DRAFT", latestMemo: null };
const detail = { studentId: 401, name: "동명이인", birthDate: "2014-01-02", schoolName: "예시초", grade: "초5", phone: "010-0000-2222", email: null, address: "서울", memo: "내부 메모", status: "ACTIVE", guardians: [{ relationId: 301, guardianId: 201, name: "김보호", phone: "010-0000-5678", contactMemo: "문자 우선", relationship: "MOTHER", primary: true }], activeEnrollments: [enrollment], progressSummaries: [progress], tabCounts: { attendance: 3, feedback: 1 } };

test("학생 목록은 서버 pagination/filter와 stable ID를 그대로 보존한다", async () => {
  const paths: string[] = [];
  const requester: StudentRequester = { async request<T>(path: string): Promise<ApiResponse<T>> { paths.push(path); return { data: { items: [directoryItem], page: 2, size: 20, totalElements: 43, totalPages: 3 } as T, status: 200, requestId: "students", headers: new Headers() }; } };
  const result = await getStudents(requester, { keyword: "동명이인", grade: "초5", status: "ACTIVE", instructorId: "801", stageId: "1001", page: 2 });
  expect(result).toMatchObject({ page: 2, totalElements: 43, totalPages: 3, items: [{ id: "401", primaryGuardian: { relationId: "301", guardianId: "201" }, enrollments: [{ id: "501", classId: "601", instructor: { id: "801" } }], progresses: [{ id: "901", stage: { id: "1001" } }] }] });
  const url = new URL(paths[0], "http://local");
  expect(Object.fromEntries(url.searchParams)).toMatchObject({ keyword: "동명이인", grade: "초5", status: "ACTIVE", instructorId: "801", stageId: "1001", page: "2", size: "20" });
});

test("운영기록 학생 후보는 size 100으로 모든 페이지를 조회하고 stable ID 중복을 제거한다", async () => {
  const paths: string[] = [];
  const requester: StudentRequester = {
    async request<T>(path): Promise<ApiResponse<T>> {
      paths.push(path);
      const page = Number(new URL(path, "http://local").searchParams.get("page"));
      const item = page === 0 ? directoryItem : { ...directoryItem, studentId: 402, name: "두 번째 학생" };
      return { data: { items: [directoryItem, item], page, size: 100, totalElements: 3, totalPages: 2 } as T, status: 200, requestId: "candidates", headers: new Headers() };
    },
  };

  const result = await getAllStudentDirectoryItems(requester);

  expect(result.map((student) => student.id)).toEqual(["401", "402"]);
  expect(paths.map((path) => Object.fromEntries(new URL(path, "http://local").searchParams))).toEqual([
    expect.objectContaining({ page: "0", size: "100" }),
    expect.objectContaining({ page: "1", size: "100" }),
  ]);
});

test("전체 학생 조회는 엑셀 모드의 검색 조건을 모든 페이지에 유지한다", async () => {
  const paths: string[] = [];
  const requester: StudentRequester = {
    async request<T>(path): Promise<ApiResponse<T>> {
      paths.push(path);
      const page = Number(new URL(path, "http://local").searchParams.get("page"));
      return { data: { items: [directoryItem], page, size: 100, totalElements: 2, totalPages: 2 } as T, status: 200, requestId: "spreadsheet", headers: new Headers() };
    },
  };

  await getAllStudentDirectoryItems(requester, undefined, { keyword: "동명이인", grade: "초5", status: "ACTIVE" });

  expect(paths.map((path) => Object.fromEntries(new URL(path, "http://local").searchParams))).toEqual([
    expect.objectContaining({ keyword: "동명이인", grade: "초5", status: "ACTIVE", page: "0", size: "100" }),
    expect.objectContaining({ keyword: "동명이인", grade: "초5", status: "ACTIVE", page: "1", size: "100" }),
  ]);
});

test("학생 상세는 nullable PII를 추정하지 않고 보호자 관계 ID를 유지한다", async () => {
  const requester: StudentRequester = { async request<T>(path: string): Promise<ApiResponse<T>> { expect(path).toBe("/v1/students/401"); return { data: detail as T, status: 200, requestId: "detail", headers: new Headers() }; } };
  await expect(getStudentDetail(requester, "401")).resolves.toMatchObject({ id: "401", email: null, guardians: [{ relationId: "301", guardianId: "201", relationship: "mother" }] });
});

test("학생 기본정보와 보호자 관계 mutation은 서로 다른 endpoint와 ID를 사용한다", async () => {
  const requests: { path: string; body: unknown }[] = [];
  const requester: StudentRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { requests.push({ path, body: options?.body }); return { data: {} as T, status: 200, requestId: "mutation", headers: new Headers() }; } };
  await updateStudentProfile(requester, { id: "401", name: "변경된 이름", birthDate: null, schoolName: null, grade: "초6", phone: null, email: null, address: null, memo: null, status: "ACTIVE" });
  await replaceStudentGuardians(requester, "401", [{ guardianId: "201", relationship: "FATHER", contactMemo: "전화 우선", primary: true }]);
  expect(requests[0]).toEqual({ path: "/v1/students/401", body: expect.objectContaining({ name: "변경된 이름", status: "ACTIVE" }) });
  expect(requests[1]).toEqual({ path: "/v1/students/401/guardians", body: { guardians: [{ guardianId: 201, name: undefined, phone: undefined, contactMemo: "전화 우선", relationship: "FATHER", primary: true }] } });
});

test("보호자명은 선택이며 null·빈 이름을 받아 표시 이름으로 바꾸고 빈 입력은 null로 보낸다", async () => {
  const guardianRows = [
    { ...detail.guardians[0], name: null },
    { ...detail.guardians[0], relationId: 302, guardianId: 202, name: "", relationship: "FATHER", primary: false },
    { ...detail.guardians[0], relationId: 303, guardianId: 203, name: "대표보호자(이름 미확인)", relationship: "OTHER", primary: false },
  ];
  const requests: unknown[] = [];
  const requester: StudentRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    if (options?.body) { requests.push(options.body); return { data: { studentId: 402 } as T, status: 201, requestId: "write", headers: new Headers() }; }
    const data = path.startsWith("/v1/students?") ? { items: [{ ...directoryItem, primaryGuardianName: null, primaryGuardianRelationship: "MOTHER" }], page: 0, size: 20, totalElements: 1, totalPages: 1 } : { ...detail, guardians: guardianRows };
    return { data: data as T, status: 200, requestId: "read", headers: new Headers() };
  } };
  const student = await getStudentDetail(requester, "401");
  expect(student.guardians.map((guardian) => [guardian.name, guardian.displayName])).toEqual([[null, "어머니"], [null, "아버지"], ["대표보호자(이름 미확인)", "보호자"]]);
  const list = await getStudents(requester, { page: 0 });
  expect(list.items[0].primaryGuardian).toMatchObject({ name: null, displayName: "어머니" });
  await createStudent(requester, { name: "신규학생", birthDate: null, schoolName: null, grade: "초5", phone: null, email: null, address: null, memo: null, status: "ACTIVE", classId: "601", initialStageId: null, guardians: [{ name: " ", phone: "010-0000-3333", relationship: "MOTHER", primary: true }] });
  await replaceStudentGuardians(requester, "401", [{ guardianId: "201", name: "", phone: "010-0000-5678", relationship: "MOTHER", primary: true }]);
  expect(requests).toEqual([
    expect.objectContaining({ guardians: [expect.objectContaining({ name: null, phone: "010-0000-3333" })] }),
    { guardians: [expect.objectContaining({ guardianId: 201, name: null, phone: "010-0000-5678" })] },
  ]);
});

test("학생 온보딩은 실제 반과 보호자 관계를 stable ID 계약으로 전송한다", async () => {
  const requests: { path: string; method?: string; body: unknown }[] = [];
  const requester: StudentRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, method: options?.method, body: options?.body });
    return { data: { studentId: 402 } as T, status: 201, requestId: "onboarding", headers: new Headers() };
  } };
  const studentId = await createStudent(requester, { name: "신규학생", birthDate: null, schoolName: null, grade: "초5", phone: null, email: null, address: null, memo: null, status: "ACTIVE", classId: "601", initialStageId: "1001", guardians: [{ name: "신규보호자", phone: "010-0000-3333", relationship: "MOTHER", primary: true }] });
  expect(studentId).toBe("402");
  expect(requests[0]).toEqual({ path: "/v1/students", method: "POST", body: expect.objectContaining({ classId: 601, initialStageId: 1001, guardians: [expect.objectContaining({ relationship: "MOTHER", primary: true })] }) });
});

test("학생 운영기록은 학생별 endpoint와 서버 pagination을 사용한다", async () => {
  const requester: StudentRequester = { async request<T>(path): Promise<ApiResponse<T>> {
    expect(path).toBe("/v1/students/401/operations?page=0&size=20");
    return { data: { items: [{ operationLogId: 701, createdAt: "2026-08-21T04:00:00Z", category: "CONSULTATION", authorAccountId: 1, authorName: "관리자", mentionedAccounts: [], confirmedByAccounts: [], body: "보호자 상담" }], page: 0, size: 20, totalElements: 1, totalPages: 1 } as T, status: 200, requestId: "operations", headers: new Headers() };
  } };
  await expect(getStudentOperations(requester, "401")).resolves.toMatchObject({ totalElements: 1, items: [{ id: "701", author: { id: "1", name: "관리자" }, body: "보호자 상담" }] });
});

test("보호자 문자 수신 동의 상태는 알려진 값만 읽고 없거나 모르는 값은 null로 둔다", async () => {
  const guardians = [
    { ...detail.guardians[0], smsConsentStatus: "OPTED_OUT" },
    { ...detail.guardians[0], relationId: 302, guardianId: 202, primary: false, smsConsentStatus: "LATER_VALUE" },
    { ...detail.guardians[0], relationId: 303, guardianId: 203, primary: false },
  ];
  const requester: StudentRequester = { async request<T>(): Promise<ApiResponse<T>> { return { data: { ...detail, guardians } as T, status: 200, requestId: "detail", headers: new Headers() }; } };
  const result = await getStudentDetail(requester, "401");
  expect(result.guardians.map((guardian) => guardian.smsConsentStatus)).toEqual(["OPTED_OUT", null, null]);
});
