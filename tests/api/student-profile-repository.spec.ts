import { expect, test } from "@playwright/test";
import type { AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";
import { getStudentParentLink } from "../../src/entities/student/api/student-parent-link-repository";
import { getStudentProfileRecords } from "../../src/entities/student/api/student-profile-repository";

function client(respond: (path: string) => unknown): AuthenticatedRequester {
  return { async request<T>(path: string): Promise<ApiResponse<T>> { return { data: respond(path) as T, status: 200, headers: new Headers(), requestId: "test" }; } };
}

test("보호자 링크는 다음 페이지의 학생을 찾아 상태만 반환한다", async () => {
  const paths: string[] = [];
  const result = await getStudentParentLink(client(path => {
    paths.push(path);
    return path.includes("page=0")
      ? { items: [{ studentId: 1, link: null }], total: 101, page: 0, size: 100 }
      : { items: [{ studentId: 4, link: { status: "LOCKED", expiresAt: "2026-12-30T00:00:00Z", lastVerifiedAt: null, token: "must-not-retain" } }], total: 101, page: 1, size: 100 };
  }), "4");
  expect(paths).toEqual(["/v1/parent-links?page=0&size=100", "/v1/parent-links?page=1&size=100"]);
  expect(result).toEqual({ status: "LOCKED", expiresAt: "2026-12-30T00:00:00Z", lastVerifiedAt: null });
  expect(await getStudentParentLink(client(() => ({ items: [], total: 0, page: 0, size: 100 })), "4")).toBeNull();
});

test("학생 기록은 nullable 담당자와 날짜·페이지 계약을 유지한다", async () => {
  const result = await getStudentProfileRecords(client(path => {
    expect(path).toBe("/v1/students/4/attendance?page=1&size=20");
    return { items: [{ attendanceId: 9, courseName: "Python", instructorName: null, sessionDate: "2026-12-05", startsAt: "10:00:00", status: "PRESENT" }], page: 1, size: 20, totalElements: 21, totalPages: 2 };
  }), "4", "attendance", 1);
  expect(result.items[0]).toEqual({ id: "9", course: "Python", author: null, date: "2026-12-05", body: "10:00", status: "PRESENT" });
  expect(result.page).toBe(1);
  await expect(getStudentProfileRecords(client(() => ({ items: [{ noteId: 1, recordedAt: "bad", courseName: "Python", authorName: null, body: "노트" }], page: 0, size: 20, totalElements: 1, totalPages: 1 })), "4", "class-notes", 0)).rejects.toThrow();
});
