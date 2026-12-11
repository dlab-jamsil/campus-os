import { expect, test } from "@playwright/test";
import { changeInstructorClasses, changeInstructorStatus, createInstructor, getInstructorClassCandidates, getInstructorProfile, getInstructors, replaceInstructorCapabilities, updateInstructorProfile, type InstructorRequester } from "../../src/entities/teacher/api/instructor-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";

const instructor = { id: 21, campusId: 1, loginId: "young", displayName: "Young", role: "INSTRUCTOR", status: "ACTIVE", capabilities: ["STUDENT_RECORDS"], studentId: null, active: true, locked: false, temporaryPassword: false, version: 3 };

test("강사 목록은 계정 ID와 서버 capability를 도메인 값으로 매핑한다", async () => {
  const requester: InstructorRequester = { async request<T>(path: string): Promise<ApiResponse<T>> { expect(path).toBe("/v1/accounts/instructors"); return { data: [instructor] as T, status: 200, requestId: "list", headers: new Headers() }; } };
  await expect(getInstructors(requester)).resolves.toMatchObject([{ id: "21", campusId: "1", role: "teacher", capabilities: ["student-records"] }]);
});

test("강사 권한 변경은 단일 토글이 아니라 전체 capability 집합을 교체한다", async () => {
  let body: unknown;
  const requester: InstructorRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { expect(path).toBe("/v1/accounts/instructors/21/capabilities"); body = options?.body; return { data: { ...instructor, capabilities: ["STUDENT_RECORDS", "FEEDBACK_WRITE"] } as T, status: 200, requestId: "replace", headers: new Headers() }; } };
  const saved = await replaceInstructorCapabilities(requester, "21", ["student-records", "feedback-write"]);
  expect(body).toEqual({ capabilities: ["STUDENT_RECORDS", "FEEDBACK_WRITE"] });
  expect(saved.capabilities).toEqual(["student-records", "feedback-write"]);
});

test("강사 생성은 임시 비밀번호를 한 번만 포함한 계정을 파싱한다", async () => {
  let body: unknown;
  const requester: InstructorRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { expect(path).toBe("/v1/accounts/instructors"); expect(options?.method).toBe("POST"); body = options?.body; return { data: { account: instructor, temporaryPassword: "TempPass1234" } as T, status: 201, requestId: "create", headers: new Headers() }; } };
  const issued = await createInstructor(requester, { loginId: "young", displayName: "Young" });
  expect(body).toEqual({ loginId: "young", displayName: "Young" });
  expect(issued).toMatchObject({ account: { id: "21", version: 3 }, temporaryPassword: "TempPass1234" });
});

test("강사 비활성화는 현재 account version을 보내고 서버 상태를 반영한다", async () => {
  let body: unknown;
  const requester: InstructorRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { expect(path).toBe("/v1/accounts/instructors/21/status"); expect(options?.method).toBe("PUT"); body = options?.body; return { data: { ...instructor, status: "INACTIVE", active: false, capabilities: [], version: 4 } as T, status: 200, requestId: "status", headers: new Headers() }; } };
  const saved = await changeInstructorStatus(requester, { ...(await getInstructors({ request: async <T>() => ({ data: [instructor] as T, status: 200, requestId: "list", headers: new Headers() }) }))[0] }, false);
  expect(body).toEqual({ active: false, version: 3 });
  expect(saved).toMatchObject({ active: false, capabilities: [], version: 4 });
});

const profile = {
  accountId: 21,
  displayName: "Young",
  phone: "010-1234-5678",
  memo: "토요일 가능",
  employmentStatus: "ACTIVE",
  courses: [{ id: 31, code: "PY", name: "Python" }],
  availabilities: [{ dayOfWeek: "SATURDAY", startsAt: "09:00:00", endsAt: "12:00:00" }],
  version: 2,
};

test("강사 프로필은 과정 ID와 가능 시간을 편집 모델로 매핑한다", async () => {
  const requester: InstructorRequester = { async request<T>(path): Promise<ApiResponse<T>> { expect(path).toBe("/v1/accounts/instructors/21/profile"); return { data: profile as T, status: 200, requestId: "profile", headers: new Headers() }; } };
  await expect(getInstructorProfile(requester, "21")).resolves.toMatchObject({ accountId: "21", courseIds: ["31"], availabilities: [{ startsAt: "09:00", endsAt: "12:00" }], version: 2 });
});

test("강사 프로필 저장은 nullable 연락처와 전체 과정·가능 시간·version을 보낸다", async () => {
  let body: unknown;
  const requester: InstructorRequester = { async request<T>(_path, options): Promise<ApiResponse<T>> { body = options?.body; return { data: { ...profile, phone: null, memo: null, courses: [] } as T, status: 200, requestId: "save-profile", headers: new Headers() }; } };
  await updateInstructorProfile(requester, "21", { phone: "", memo: "", employmentStatus: "ACTIVE", courseIds: [], availabilities: [{ dayOfWeek: "MONDAY", startsAt: "10:00", endsAt: "12:00" }], version: 2 });
  expect(body).toEqual({ phone: null, memo: null, employmentStatus: "ACTIVE", courseIds: [], availabilities: [{ dayOfWeek: "MONDAY", startsAt: "10:00", endsAt: "12:00" }], version: 2 });
});

test("담당 반 후보를 파싱하고 변경 시 class version을 보낸다", async () => {
  const candidate = { id: 41, semesterId: 51, courseId: 31, name: "Python A", instructorId: null, dayOfWeek: "MONDAY", startTime: "10:00:00", room: "A", version: 3 };
  const calls: { path: string; body?: unknown }[] = [];
  const requester: InstructorRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { calls.push({ path, body: options?.body }); return { data: [candidate] as T, status: 200, requestId: "classes", headers: new Headers() }; } };
  await expect(getInstructorClassCandidates(requester, "21")).resolves.toMatchObject([{ id: "41", startTime: "10:00", version: 3 }]);
  await changeInstructorClasses(requester, "21", [{ classId: "41", assigned: true, version: 3 }]);
  expect(calls[1]).toEqual({ path: "/v1/academic/instructors/21/classes", body: { changes: [{ classId: 41, assigned: true, version: 3 }] } });
});
