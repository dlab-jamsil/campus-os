import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import { asArray, asId, asIsoTime, asNullableString, asRecord, asString } from "../../../shared/api/wire-contract";

export type AdminDashboard = {
  role: "ADMIN" | "STAFF"; date: string; classCount: number; rosterCount: number;
  checkedAttendanceCount: number; lateCount: number; absentCount: number; notArrivedCount: number;
  pendingMakeupCount: number; unconfirmedOperationCount: number;
  classes?: Array<{ sessionId: number; className: string; startsAt: string; endsAt: string; room: string | null }>;
};
export type InstructorDashboard = {
  role: "INSTRUCTOR"; date: string; weekStart: string; weekEnd: string; feedbackTodoCount: number;
  classes: Array<{ sessionId: number; classId: number; className: string; courseId: number; courseName: string;
    sessionDate: string; startsAt: string; endsAt: string; room: string | null; rosterCount: number;
    checkedAttendanceCount: number; memoCount: number }>;
};
export type StudentDashboard = {
  role: "STUDENT"; date: string; availableLessonCount: number; pendingAssessmentCount: number;
  classes: Array<{ sessionId: number; classId: number; className: string; courseId: number; courseName: string;
    startsAt: string; endsAt: string; room: string | null; instructorName: string | null }>;
  progress: Array<{ currentStageId: number | null; currentStageName: string | null; currentCourseId: number | null;
    currentCourseName: string | null; recommendedStageId: number | null; recommendedStageName: string | null;
    recommendedCourseId: number | null; recommendedCourseName: string | null; version: number }>;
  enrolledCourses: Array<{ classId: number; className: string; courseId: number; courseName: string;
    lessonCollectionId: number | null; lessons: Array<{ lessonId: number; title: string }> }>;
  attendanceNotices: Array<{ sessionId: number; sessionDate: string; className: string; attendanceStatus: string;
    makeupStatus: string | null; makeupDate: string | null }>;
};
export type Dashboard = AdminDashboard | InstructorDashboard | StudentDashboard;

export type UserNotification = { id: number; category: string; title: string; body: string; actionPath: string | null; readAt: string | null; createdAt: string; version: number };
export type NotificationPage = { items: UserNotification[]; page: number; size: number; totalElements: number; totalPages: number; unreadCount: number };
export type AnnouncementAudience = "ALL" | "OPERATOR" | "INSTRUCTOR" | "STUDENT";
export type KioskDisplay = { startsAt: string; tag: string; completion: string | null; image: string | null };
export type KioskNotice = Omit<KioskDisplay, "startsAt"> & { title: string; content: string; expiresAt: string };
export type Announcement = { kiosk?: KioskDisplay | null; id: number; title: string; content: string; audience: AnnouncementAudience; pinned: boolean; publishedAt: string; expiresAt: string | null; authorAccountId: number; authorName: string };
export type CreateAnnouncementInput = { kiosk?: KioskDisplay; title: string; content: string; audience: AnnouncementAudience; pinned: boolean; expiresAt: string | null };

const object = (value: unknown, label: string) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} 응답 형식이 올바르지 않습니다.`);
  return value as Record<string, unknown>;
};
const string = (value: unknown, label: string) => { if (typeof value !== "string") throw new Error(`${label} 형식이 올바르지 않습니다.`); return value; };
const number = (value: unknown, label: string) => { if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label} 형식이 올바르지 않습니다.`); return value; };
const nullableString = (value: unknown, label: string) => value === null ? null : string(value, label);
const boolean = (value: unknown, label: string) => { if (typeof value !== "boolean") throw new Error(`${label} 형식이 올바르지 않습니다.`); return value; };

export const parseDashboard = (value: unknown): Dashboard => {
  const dto = object(value, "대시보드");
  const role = string(dto.role, "역할");
  string(dto.date, "기준일");
  if (role === "ADMIN" || role === "STAFF") {
    for (const field of ["classCount", "rosterCount", "checkedAttendanceCount", "lateCount", "absentCount", "notArrivedCount", "pendingMakeupCount", "unconfirmedOperationCount"]) {
      const count = dto[field];
      if (typeof count !== "number" || !Number.isInteger(count) || count < 0) throw new Error("운영 현황을 확인하지 못했습니다. 다시 불러와 주세요.");
    }
    const classes = dto.classes === undefined ? undefined : asArray(dto.classes, "classes").map((value, index) => {
      const path = `classes[${index}]`;
      const item = asRecord(value, path);
      return { sessionId: asId(item.sessionId, path + ".sessionId"), className: asString(item.className, path + ".className"),
        startsAt: asIsoTime(item.startsAt, path + ".startsAt"), endsAt: asIsoTime(item.endsAt, path + ".endsAt"),
        room: asNullableString(item.room, path + ".room") };
    });
    return { ...dto, classes } as AdminDashboard;
  }
  if (role === "INSTRUCTOR") { if (!Array.isArray(dto.classes)) throw new Error("수업 목록 형식이 올바르지 않습니다."); return dto as InstructorDashboard; }
  if (role === "STUDENT") {
    if (!Array.isArray(dto.classes) || !Array.isArray(dto.progress)
      || (dto.enrolledCourses !== undefined && !Array.isArray(dto.enrolledCourses))
      || (dto.attendanceNotices !== undefined && !Array.isArray(dto.attendanceNotices))) {
      throw new Error("학생 대시보드 형식이 올바르지 않습니다.");
    }
    return {
      ...dto,
      enrolledCourses: dto.enrolledCourses ?? [],
      attendanceNotices: dto.attendanceNotices ?? [],
    } as StudentDashboard;
  }
  throw new Error("지원하지 않는 대시보드 역할입니다.");
};

const parseNotification = (value: unknown): UserNotification => {
  const dto = object(value, "알림");
  return { id: number(dto.id, "알림 ID"), category: string(dto.category, "알림 분류"), title: string(dto.title, "알림 제목"),
    body: string(dto.body, "알림 본문"), actionPath: nullableString(dto.actionPath, "이동 경로"), readAt: nullableString(dto.readAt, "확인 시각"),
    createdAt: string(dto.createdAt, "생성 시각"), version: number(dto.version, "버전") };
};
const parseNotificationPage = (value: unknown): NotificationPage => {
  const dto = object(value, "알림 목록");
  if (!Array.isArray(dto.items)) throw new Error("알림 목록 형식이 올바르지 않습니다.");
  return { items: dto.items.map(parseNotification), page: number(dto.page, "페이지"), size: number(dto.size, "페이지 크기"),
    totalElements: number(dto.totalElements, "전체 알림 수"), totalPages: number(dto.totalPages, "전체 페이지 수"), unreadCount: number(dto.unreadCount, "미확인 알림 수") };
};
function noticeFields(dto: Record<string, unknown>) {
  const image = nullableString(dto.image, "공지 이미지");
  return { tag: string(dto.tag, "구분"), completion: nullableString(dto.completion, "완료 안내"),
    image: image?.startsWith("data:image/jpeg;base64,") ? image : null };
}

export async function getKioskNotices(requester: AuthenticatedRequester, signal: AbortSignal): Promise<KioskNotice[]> {
  const response = await requester.request("/v1/announcements/kiosk", { signal });
  return asArray(response.data, "태블릿 공지").map(value => {
    const dto = object(value, "공지");
    return { ...noticeFields(dto), title: string(dto.title, "제목"), content: string(dto.content, "내용"), expiresAt: string(dto.expiresAt, "종료 시각") };
  });
}

const parseAnnouncement = (value: unknown): Announcement => {
  const dto = object(value, "공지");
  const kiosk = dto.kiosk == null ? null : object(dto.kiosk, "태블릿 표시");
  const audience = string(dto.audience, "공지 대상");
  if (!(["ALL", "OPERATOR", "INSTRUCTOR", "STUDENT"] as string[]).includes(audience)) throw new Error("공지 대상 형식이 올바르지 않습니다.");
  return { kiosk: kiosk && { ...noticeFields(kiosk), startsAt: string(kiosk.startsAt, "시작 시각") }, id: number(dto.id, "공지 ID"), title: string(dto.title, "공지 제목"), content: string(dto.content, "공지 내용"),
    audience: audience as AnnouncementAudience, pinned: boolean(dto.pinned, "공지 고정 여부"), publishedAt: string(dto.publishedAt, "게시 시각"),
    expiresAt: nullableString(dto.expiresAt, "만료 시각"), authorAccountId: number(dto.authorAccountId, "작성자 ID"), authorName: string(dto.authorName, "작성자") };
};

export async function getDashboard(requester: AuthenticatedRequester, signal?: AbortSignal) {
  const response = await requester.request("/v1/dashboard", { signal });
  return parseDashboard(response.data);
}
export async function getNotifications(requester: AuthenticatedRequester, unreadOnly: boolean, signal?: AbortSignal) {
  const response = await requester.request(`/v1/notifications?unreadOnly=${unreadOnly}&page=0&size=20`, { signal });
  return parseNotificationPage(response.data);
}
export async function markNotificationRead(requester: AuthenticatedRequester, id: number) {
  const response = await requester.request(`/v1/notifications/${id}/read`, { method: "PUT" });
  return parseNotification(response.data);
}
export async function getAnnouncements(requester: AuthenticatedRequester, signal?: AbortSignal) {
  const response = await requester.request("/v1/announcements", { signal });
  if (!Array.isArray(response.data)) throw new Error("공지 목록 형식이 올바르지 않습니다.");
  return response.data.map(parseAnnouncement);
}
export async function updateAnnouncement(requester: AuthenticatedRequester, id: number, input: CreateAnnouncementInput) {
  const response = await requester.request(`/v1/announcements/${id}`, { method: "PUT", body: input });
  return parseAnnouncement(response.data);
}
export async function createAnnouncement(requester: AuthenticatedRequester, input: CreateAnnouncementInput) {
  const response = await requester.request("/v1/announcements", { method: "POST", body: input });
  return parseAnnouncement(response.data);
}
