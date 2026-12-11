import { expect, test } from "@playwright/test";
import { replaceCertificationCourses } from "../../src/entities/student/api/certification-learning-data";
import { deleteContestRegistration, saveContestRegistration } from "../../src/entities/contest/contest-registrations";
import type { ContestRequester } from "../../src/entities/contest/contest-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";

test("BE #407 과정 전체 교체는 빈 배열과 공유 version을 전송한다", async () => {
  const requester: ContestRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    expect(path).toBe("/v1/certifications/1201/courses");
    expect(options).toEqual({ method: "PUT", body: { courseIds: [], version: 3 } });
    return { data: { certificationId: 1201, version: 4, courses: [], preparingStudentCount: 2, scope: "CAMPUS" } as T, status: 200, headers: new Headers(), requestId: null };
  } };
  await expect(replaceCertificationCourses(requester, { certificationId: "1201", courseIds: [], version: 3 })).resolves.toMatchObject({ version: 4, courses: [], preparingStudentCount: 2 });
});

test("BE #407 접수 수정은 학생을 바꾸지 않고 결과 null과 삭제 version을 전송한다", async () => {
  const requests: { path: string; method?: string; body?: unknown }[] = [];
  const requester: ContestRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, method: options?.method, body: options?.body });
    return { data: (options?.method === "DELETE" ? undefined : { id: 3101, contestId: 1401, studentId: 4, studentName: "샘플학생01", grade: "초5", registrationStatus: "SUBMITTED", resultRecordId: null, result: null, award: null, version: 2 }) as T, status: 200, headers: new Headers(), requestId: null };
  } };
  await saveContestRegistration(requester, { contestId: "1401", studentId: "4", registrationStatus: "PREPARING", resultRecordId: "4701" });
  await saveContestRegistration(requester, { contestId: "1401", id: "3101", studentId: "4", registrationStatus: "CANCELLED", resultRecordId: null, version: 1 });
  await deleteContestRegistration(requester, { contestId: "1401", id: "3101", version: 2 });
  expect(requests).toEqual([
    { path: "/v1/contests/1401/registrations", method: "POST", body: { studentId: 4, registrationStatus: "PREPARING", resultRecordId: 4701 } },
    { path: "/v1/contests/1401/registrations/3101", method: "PUT", body: { registrationStatus: "CANCELLED", resultRecordId: null, version: 1 } },
    { path: "/v1/contests/1401/registrations/3101?version=2", method: "DELETE", body: undefined },
  ]);
});
