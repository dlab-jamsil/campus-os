import { expect, test } from "@playwright/test";
import { createAnnouncement, getAnnouncements, getDashboard, getNotifications, markNotificationRead, parseDashboard } from "../../src/entities/dashboard/api/dashboard-repository";
import type { AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";

const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "dashboard", headers: new Headers() });

test("운영 홈은 누락되거나 잘못된 집계를 정상 숫자로 표시하지 않는다", () => {
  const dashboard = { role: "ADMIN", date: "2026-08-25", classCount: 0, rosterCount: 0, checkedAttendanceCount: 0, lateCount: 0, absentCount: 0, notArrivedCount: 0, pendingMakeupCount: 0, unconfirmedOperationCount: 0 };
  expect(parseDashboard(dashboard)).toMatchObject({ notArrivedCount: 0 });
  for (const count of [undefined, null, "0", -1, 0.5, NaN]) {
    expect(() => parseDashboard({ ...dashboard, notArrivedCount: count })).toThrow();
  }
});

test("역할별 대시보드 응답은 서버 집계와 nullable 학생 정보를 보존한다", async () => {
  const requester: AuthenticatedRequester = { async request<T>(path) { expect(path).toBe("/v1/dashboard"); return response({ role: "STUDENT", date: "2026-08-25", availableLessonCount: 3, pendingAssessmentCount: 1, classes: [], progress: [], enrolledCourses: [{ classId: 1, className: "토요반", courseId: 2, courseName: "Python C1", lessonCollectionId: 6, lessons: [{ lessonId: 3, title: "반복문" }] }], attendanceNotices: [] }) as ApiResponse<T>; } };
  await expect(getDashboard(requester)).resolves.toMatchObject({ role: "STUDENT", availableLessonCount: 3, enrolledCourses: [{ lessonCollectionId: 6, lessons: [{ lessonId: 3 }] }], attendanceNotices: [] });
});

test("학습 홈 필드가 아직 배포되지 않은 학생 응답은 빈 목록으로 점진 전환한다", async () => {
  const requester: AuthenticatedRequester = { async request<T>() { return response({ role: "STUDENT", date: "2026-08-25", availableLessonCount: 0, pendingAssessmentCount: 0, classes: [], progress: [] }) as ApiResponse<T>; } };
  await expect(getDashboard(requester)).resolves.toMatchObject({ role: "STUDENT", enrolledCourses: [], attendanceNotices: [] });
});

test("알림 조회와 읽음 표시는 사용자별 API 계약을 사용한다", async () => {
  const paths: string[] = [];
  const item = { id: 7, category: "OPERATION", title: "확인 필요", body: "본문", actionPath: null, readAt: null, createdAt: "2026-08-25T01:00:00Z", version: 1 };
  const requester: AuthenticatedRequester = { async request<T>(path, options) { paths.push(`${options?.method ?? "GET"} ${path}`); return response(path.endsWith("/read") ? { ...item, readAt: "2026-08-25T02:00:00Z", version: 2 } : { items: [item], page: 0, size: 20, totalElements: 1, totalPages: 1, unreadCount: 1 }) as ApiResponse<T>; } };
  await expect(getNotifications(requester, true)).resolves.toMatchObject({ unreadCount: 1, items: [{ id: 7 }] });
  await expect(markNotificationRead(requester, 7)).resolves.toMatchObject({ readAt: "2026-08-25T02:00:00Z", version: 2 });
  expect(paths).toEqual(["GET /v1/notifications?unreadOnly=true&page=0&size=20", "PUT /v1/notifications/7/read"]);
});

test("공지 조회와 등록은 캠퍼스 공지 API 계약을 사용한다", async () => {
  const paths: string[] = [];
  const item = { id: 9, title: "수업 안내", content: "10시 시작", audience: "ALL", pinned: true, publishedAt: "2026-08-25T01:00:00Z", expiresAt: null, authorAccountId: 1, authorName: "관리자" };
  const requester: AuthenticatedRequester = { async request<T>(path, options) { paths.push(`${options?.method ?? "GET"} ${path}`); return response(options?.method === "POST" ? item : [item]) as ApiResponse<T>; } };
  await expect(getAnnouncements(requester)).resolves.toMatchObject([{ id: 9, pinned: true }]);
  await expect(createAnnouncement(requester, { title: "수업 안내", content: "10시 시작", audience: "ALL", pinned: true, expiresAt: null })).resolves.toMatchObject({ title: "수업 안내" });
  expect(paths).toEqual(["GET /v1/announcements", "POST /v1/announcements"]);
});

test("알 수 없는 역할과 깨진 알림 목록을 계약 오류로 거부한다", async () => {
  const requester: AuthenticatedRequester = { async request<T>(path) { return response(path === "/v1/dashboard" ? { role: "PARENT", date: "2026-08-25" } : { items: null }) as ApiResponse<T>; } };
  await expect(getDashboard(requester)).rejects.toThrow("지원하지 않는");
  await expect(getNotifications(requester, false)).rejects.toThrow("알림 목록");
});
