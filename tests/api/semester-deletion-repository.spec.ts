import { expect, test } from "@playwright/test";
import { deleteAcademicSemester, getSemesterDeletionPreview } from "../../src/entities/schedule/api/semester-deletion-repository";
import type { AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";

const preview = { semesterId: 102, name: "봄학기", version: 7, defaultSemester: false, classCount: 3, sessionCount: 33, enrollmentCount: 8, studentCount: 6, attendanceCount: 12, feedbackCount: 4 };

test("학기 삭제는 서버의 최신 영향과 버전을 사용하고 식별자를 검증한다", async () => {
  const calls: unknown[] = [];
  const requester: AuthenticatedRequester = { async request<T>(path, options) {
    calls.push({ path, options });
    return { data: preview as T, status: 200, headers: new Headers(), requestId: "test" };
  } };
  const result = await getSemesterDeletionPreview(requester, "102");
  expect(result).toEqual({ ...preview, semesterId: "102" });
  await deleteAcademicSemester(requester, { id: result.semesterId, version: result.version, confirmationName: " 봄학기 " });
  expect(calls).toEqual([
    { path: "/v1/academic/semesters/102/deletion-preview", options: undefined },
    { path: "/v1/academic/semesters/102", options: { method: "DELETE", body: { version: 7, confirmationName: "봄학기" } } },
  ]);
  await expect(deleteAcademicSemester(requester, { id: "../101", version: 7, confirmationName: "봄학기" })).rejects.toThrow();
  expect(calls).toHaveLength(2);
});

test("확인 정보가 잘못된 응답은 삭제 가능한 미리보기로 취급하지 않는다", async () => {
  const requester: AuthenticatedRequester = { async request<T>() {
    return { data: { ...preview, defaultSemester: undefined } as T, status: 200, headers: new Headers(), requestId: "test" };
  } };
  await expect(getSemesterDeletionPreview(requester, "102")).rejects.toThrow();
});
