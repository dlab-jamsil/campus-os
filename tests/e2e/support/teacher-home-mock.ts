import type { Page } from "@playwright/test";

export const teacherSession = {
  sessionId: 46009, classId: 46007, className: "토요 파이썬", courseId: 71, courseName: "Python C1", instructorId: 2, instructorName: "Young",
  date: "2026-08-22", startsAt: "10:00:00", endsAt: "12:00:00", room: "LAB 1", sessionType: "REGULAR", status: "SCHEDULED",
  roster: [{ studentId: 4, studentName: "샘플학생01", grade: "초5" }, { studentId: 5, studentName: "이서윤", grade: "초5" }],
};
export const missingSession = { sessionId: 46009, classId: 46007, className: "토요 파이썬", semesterId: 101, instructorId: 2, date: "2026-08-22", startsAt: "10:00:00", endsAt: "12:00:00", timezone: "Asia/Seoul", endedAt: "2026-08-22T03:00:00Z", sessionType: "REGULAR", rosterCount: 2, presentCount: 1, lateCount: 0, absentCount: 0, unconfirmedCount: 1 };
export const classLogResponse = { id: 81, sessionId: 46009, authorAccountId: 2, clientSubmissionId: "11111111-1111-4111-8111-111111111111", progress: "단계 2", body: "저장된 수업 기록", version: 0, operationLogId: null as number | null, studentNotes: [] as Array<{ enrollmentId: number; noteId: number }>, createdAt: "2026-08-22T03:01:00Z", updatedAt: "2026-08-22T03:01:00Z" };
export const classStudentNoteResponse = { id: 100, enrollmentId: 46018, classSessionId: 46009, authorAccountId: 2, authorName: "Young" as string | null, body: "이전에 저장한 학생 메모", recordedAt: "2026-08-22T03:01:00Z", version: 2 };

export async function installTeacherHomeMock(page: Page, options: { namesakeInOtherSession?: boolean; extraStudents?: number; bothUnconfirmed?: boolean; lessonPlan?: boolean; lessonPlanFails?: boolean; lostResponse?: boolean; conflict?: boolean; failAttendance?: boolean; overlapping?: boolean; longName?: boolean; noMissing?: boolean; auto?: boolean; inputSource?: string | null } = {}) {
  const extra = Array.from({ length: options.extraStudents ?? 0 }, (_, index) => ({
    studentId: 100 + index, studentName: `추가학생${index + 1}`, grade: "초5", enrollmentId: 47000 + index,
  }));
  if (!options.auto) await page.addInitScript(() => {
    for (const sessionId of [46009, 46010]) for (const kind of ["start", "end"]) sessionStorage.setItem(`campus-os.teacher-prompt:v1:1:2:${sessionId}:${kind}`, "seen");
  });
  await page.route("**/api/v1/teacher-class-actions/sessions/*/recipients", route => route.fulfill({ json: [] }));
  let saved: typeof classLogResponse | null = null;
  const previousProgress = "Python 기초 · 2강 반복문";
  const storedNotes = new Map<number, typeof classStudentNoteResponse>();
  let firstStatus = options.bothUnconfirmed ? "NOT_ARRIVED" : "PRESENT";
  let status = "NOT_ARRIVED";
  let missingReads = 0;
  const writes: Array<{ method: string; body: Record<string, unknown> }> = [];
  const attendanceWrites: Array<Record<string, unknown>> = [];
  const forbiddenRequests: string[] = [];
  page.on("request", request => {
    if (request.method() !== "GET" && /\/(messages|class-student-notes|operation-logs)(\/|$)/.test(new URL(request.url()).pathname)) forbiddenRequests.push(request.url());
  });
  await page.route("**/api/v1/academic/schedule?*", route => {
    const first = { ...teacherSession, roster: [...teacherSession.roster, ...extra], ...(options.longName ? { courseName: "생성형 인공지능과 파이썬 프로젝트를 함께 만드는 아주 긴 한국어 수업" } : {}) };
    const previous = options.lessonPlan ? [{ ...first, sessionId: 46001, date: "2026-08-15" }] : [];
    return route.fulfill({ json: { items: [...previous, first, ...(options.overlapping ? [{ ...teacherSession, sessionId: 46010, classId: 46008, courseName: "겹치는 별도 수업" }] : [])], page: 0, size: 100, totalElements: (options.overlapping ? 2 : 1) + previous.length, totalPages: 1 } });
  });
  await page.route("**/api/v1/class-logs/missing?*", route => {
    missingReads += 1;
    const items = saved || options.noMissing ? [] : [missingSession];
    return route.fulfill({ json: { items, page: 0, size: 20, totalElements: items.length, totalPages: items.length ? 1 : 0 } });
  });
  // BE #410 반 교안 연결과 교안 목차. lessonPlan이 아니면 연결된 교안이 없는 반이다.
  let planFails = options.lessonPlanFails ?? false;
  await page.route("**/api/v1/academic/classes/46007/lesson-collections", route => {
    if (planFails) return route.fulfill({ status: 503, json: {} });
    const link = (collectionId: number, title: string, sequence: number, published: boolean) => ({ collectionId, title, published, sequence, studentDefault: true, classOpened: false, openedClassIds: [], openedClasses: [], chapterCount: 2 });
    return route.fulfill({ json: { courseId: 71, classId: 46007, version: 3, links: options.lessonPlan || options.lessonPlanFails ? [link(702, "Python 응용", 2, true), link(701, "Python 기초", 1, true), link(703, "준비 중인 교안", 3, false)] : [] } });
  });
  await page.route(/\/api\/v1\/lesson-collections\/70[123]$/, route => {
    const id = Number(new URL(route.request().url()).pathname.split("/").at(-1));
    const chapters = id === 701 ? ["변수와 출력", "반복문", "함수"] : id === 702 ? ["리스트", "파일 다루기"] : ["초안"];
    return route.fulfill({ json: { id, courseId: 71, title: id === 701 ? "Python 기초" : id === 702 ? "Python 응용" : "준비 중인 교안", summary: null, displayOrder: 0, version: 1, published: id !== 703,
      items: chapters.map((title, index) => ({ id: id * 10 + index, sequence: index + 1, lessonId: id * 100 + index, title, audience: "STUDENT" })).reverse() } });
  });
  await page.route("**/api/v1/class-logs/sessions/*", async route => {
    const request = route.request();
    if (request.method() === "GET" && options.lessonPlan && request.url().endsWith("/sessions/46001")) return route.fulfill({ json: { ...classLogResponse, id: 80, sessionId: 46001, progress: previousProgress } });
    if (request.method() === "GET") return saved ? route.fulfill({ json: saved }) : route.fulfill({ status: 404, json: {} });
    const body = request.postDataJSON(); writes.push({ method: request.method(), body });
    if (options.conflict) {
      saved = { ...classLogResponse, clientSubmissionId: "22222222-2222-4222-8222-222222222222", body: "다른 강사가 먼저 남긴 기록" };
      return route.fulfill({ status: 409, json: {} });
    }
    saved = { ...classLogResponse, ...saved, clientSubmissionId: saved?.clientSubmissionId ?? body.clientSubmissionId, progress: body.progress, body: body.body, version: saved ? saved.version + 1 : 0, operationLogId: body.deskHandoff ? 91 : saved?.operationLogId ?? null, studentNotes: body.studentNotes?.map((note: { enrollmentId: number }, index: number) => ({ enrollmentId: note.enrollmentId, noteId: 100 + index })) ?? saved?.studentNotes ?? [] };
    body.studentNotes?.forEach((note: { enrollmentId: number; body: string }, index: number) => storedNotes.set(100 + index, { ...classStudentNoteResponse, id: 100 + index, enrollmentId: note.enrollmentId, body: note.body, version: 0 }));
    if (options.lostResponse && writes.length === 1) return route.abort("connectionfailed");
    return route.fulfill({ status: request.method() === "POST" ? 201 : 200, json: saved });
  });
  await page.route("**/api/v1/class-student-notes/*", route => {
    const note = storedNotes.get(Number(new URL(route.request().url()).pathname.split("/").at(-1)));
    return note ? route.fulfill({ json: note }) : route.fulfill({ status: 404, json: {} });
  });
  const attendanceRow = (studentId: number, studentName: string, state: string, enrollmentId: number) => ({ version: state === "NOT_ARRIVED" ? 0 : 1, attendanceId: state === "NOT_ARRIVED" ? null : enrollmentId + 1, enrollmentId, sessionId: 46009, studentId, studentName, grade: "초5", courseId: 71, courseName: "Python C1", instructorId: 2, instructorName: "Young", scheduledAt: "10:00:00", checkedAt: state === "NOT_ARRIVED" ? null : "2026-08-22T00:57:00Z", status: state, guardianRelationship: "MOTHER", guardianName: "김보호", guardianPhone: "010-****-5678", smsStatus: "NOT_SENT", inputSource: state === "NOT_ARRIVED" ? null : options.inputSource ?? null });
  await page.route("**/api/v1/attendance/today?*", route => {
    const items = [attendanceRow(4, "샘플학생01", firstStatus, 46008), attendanceRow(5, "이서윤", status, 46018), ...extra.map(row => attendanceRow(row.studentId, row.studentName, "NOT_ARRIVED", row.enrollmentId))];
    if (options.namesakeInOtherSession) items.push({ ...attendanceRow(9, "샘플학생01", "NOT_ARRIVED", 46099), sessionId: 46010 });
    const count = (value: string) => items.filter(item => item.status === value).length;
    const summary = {
      totalCount: items.length, checkedCount: count("PRESENT") + count("LATE"), lateCount: count("LATE"),
      notArrivedCount: count("NOT_ARRIVED"), absentCount: count("ABSENT"), smsAttentionCount: 0,
    };
    return route.fulfill({ json: { date: "2026-08-22", items, summary, page: 0, size: 100, totalElements: items.length, totalPages: 1 } });
  });
  await page.route("**/api/v1/attendance/batch", route => {
    const body = route.request().postDataJSON(); attendanceWrites.push(body);
    if (options.failAttendance) return route.fulfill({ status: 500, json: {} });
    for (const item of body.items) {
      if (item.enrollmentId === 46008) firstStatus = body.status;
      if (item.enrollmentId === 46018) status = body.status;
    }
    return route.fulfill({ json: { items: body.items.map((item: { enrollmentId: number; sessionId: number }) => ({ id: item.enrollmentId + 1, enrollmentId: item.enrollmentId, classSessionId: item.sessionId, status: body.status, checkedAt: "2026-08-22T01:01:00Z", modifiedByName: "Young", version: 1 })), changedCount: body.items.length, unchangedCount: 0 } });
  });
  await page.route("**/api/v1/academic/classes/*/roster", route => route.fulfill({ json: { classId: 46007, activeCount: 2 + extra.length, items: [
    ...extra.map(row => ({ ...row, enrollmentVersion: 0, temporary: false, status: "ENROLLED", effectiveFrom: "2026-08-01" })),
    { enrollmentId: 46008, enrollmentVersion: 0, studentId: 4, studentName: "샘플학생01", grade: "초5", temporary: false, status: "ENROLLED", effectiveFrom: "2026-08-01" },
    { enrollmentId: 46018, enrollmentVersion: 0, studentId: 5, studentName: "이서윤", grade: "초5", temporary: false, status: "ENROLLED", effectiveFrom: "2026-08-01" },
    { enrollmentId: 46028, enrollmentVersion: 0, studentId: 6, studentName: "휴원학생", grade: "초6", temporary: false, status: "PAUSED", effectiveFrom: "2026-08-01" },
  ] } }));
  await page.route("**/api/v1/students/6/lifecycle", route => route.fulfill({ json: { studentId: 6, status: "PAUSED", version: 1, enrollments: [], history: [], periods: [{ id: 1, kind: "PAUSE", startDate: "2026-08-15", returnDate: "2026-09-01", endDate: null, state: "ACTIVE", enrollments: [{ classId: 46007 }] }] } }));
  return { restoreLessonPlan: () => { planFails = false; }, writes, attendanceWrites, forbiddenRequests, setAttendance: (value: string) => { status = value; }, missingReads: () => missingReads,
    setSavedLog: (value: typeof classLogResponse) => { saved = value; }, setStoredNote: (value: typeof classStudentNoteResponse) => { storedNotes.set(value.id, value); } };
}
