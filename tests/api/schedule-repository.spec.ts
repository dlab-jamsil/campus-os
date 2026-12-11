import { expect, test } from "@playwright/test";
import { createAcademicSemester, createScheduleClass, deleteScheduleClass, duplicateSemesterSchedule, getAcademicClasses, getAcademicSemesters, getSchedule, getScheduleClass, updateAcademicSemester, updateClassLearningStage, updateScheduleClass, type AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";

const item = (sessionId: number, date: string) => ({
  sessionId,
  classId: 101,
  className: "토요 파이썬",
  courseId: 201,
  courseName: "Python C1",
  instructorId: 301,
  instructorName: "Young",
  date,
  startsAt: "10:00:00",
  endsAt: "12:00:00",
  room: "LAB 1",
  sessionType: "REGULAR",
  status: "SCHEDULED",
  roster: [],
});

test("시간표 관리 repository는 생성·version 수정·원자 복제 계약을 사용한다", async () => {
  const calls: Array<{ path: string; options: Record<string, unknown> | undefined }> = [];
  const classResponse = { id: 46007, semesterId: 101, courseId: 71, learningStageId: 91, name: "토요 파이썬", instructorId: 2, dayOfWeek: "SATURDAY", startTime: "10:00:00", room: "LAB 1", version: 3 };
  const requester: AuthenticatedRequester = { async request<T>(path, options) {
    calls.push({ path, options: options as Record<string, unknown> | undefined });
    const semester = { id: 101, name: "2026 가을학기", startDate: "2026-08-01", weekCount: 11, excludedDates: [], memo: null, version: 0 };
    const data = path === "/v1/academic/semesters" && options?.method === "POST" ? { ...semester, ...(options.body as object), id: 103 }
      : path === "/v1/academic/semesters" ? [semester]
      : path === "/v1/academic/classes?semesterId=101" ? [classResponse]
      : path === "/v1/academic/classes/46007/learning-stage" ? { ...classResponse, ...(options?.body as object), version: 4 }
      : path === "/v1/academic/semesters/101" ? { ...semester, ...(options?.body as object), version: 1 }
        : path.endsWith("/copies") ? { semester: { ...semester, id: 102, name: "2027 봄학기", startDate: "2027-03-02" }, copiedClassCount: 4, copiedEnrollmentCount: 9, copiedStudentCount: 7, excludedWithdrawnStudentCount: 2 }
          : classResponse;
    return { data: data as T, status: 200, requestId: "request", headers: new Headers() };
  } };

  const input = { semesterId: "101", courseId: "71", learningStageId: "91", name: "토요 파이썬", instructorId: "2", dayOfWeek: "SATURDAY" as const, startTime: "10:00", room: "LAB 1" };
  await createScheduleClass(requester, input);
  const detail = await getScheduleClass(requester, "46007");
  await updateScheduleClass(requester, { ...detail, name: "토요 파이썬 심화" });
  await deleteScheduleClass(requester, detail);
  const [semester] = await getAcademicSemesters(requester);
  const [semesterClass] = await getAcademicClasses(requester, semester.id);
  await updateClassLearningStage(requester, { id: semesterClass.id, learningStageId: "92", version: semesterClass.version });
  await updateAcademicSemester(requester, { ...semester, name: "2026 가을학기 수정" });
  await createAcademicSemester(requester, { name: "2027 여름학기", startDate: "2027-06-01", excludedDates: [], memo: "" });
  const copy = await duplicateSemesterSchedule(requester, { sourceSemesterId: "101", target: { name: "2027 봄학기", startDate: "2027-03-02", excludedDates: [], memo: "" } });

  expect(copy).toMatchObject({ copiedEnrollmentCount: 9, copiedStudentCount: 7, excludedWithdrawnStudentCount: 2 });
  expect(calls.map((call) => call.path)).toEqual(["/v1/academic/classes", "/v1/academic/classes/46007", "/v1/academic/classes/46007", "/v1/academic/classes/46007", "/v1/academic/semesters", "/v1/academic/classes?semesterId=101", "/v1/academic/classes/46007/learning-stage", "/v1/academic/semesters/101", "/v1/academic/semesters", "/v1/academic/semesters/101/copies"]);
  expect(calls[0].options?.body).not.toHaveProperty("capacity");
  expect(calls[0].options?.body).toMatchObject({ courseId: 71, learningStageId: 91 });
  expect(calls[2].options).toMatchObject({ method: "PUT", body: expect.objectContaining({ name: "토요 파이썬 심화", version: 3 }) });
  expect(calls[2].options?.body).not.toHaveProperty("capacity");
  expect(calls[3].options).toMatchObject({ method: "DELETE", body: { version: 3 } });
  expect(calls[6].options).toMatchObject({ method: "PUT", body: { learningStageId: 92, version: 3 } });
  expect(calls[7].options).toMatchObject({ method: "PUT", body: expect.objectContaining({ name: "2026 가을학기 수정", version: 0 }) });
  expect(calls[8].options).toMatchObject({ method: "POST", body: { name: "2027 여름학기", startDate: "2027-06-01", excludedDates: [], memo: null } });
  expect(calls[9].options).toMatchObject({ method: "POST", body: { name: "2027 봄학기", startDate: "2027-03-02", excludedDates: [], memo: null } });
});

test("시간표 repository는 인증 requester와 범위를 사용하고 모든 페이지를 합친다", async () => {
  const paths: string[] = [];
  const requester: AuthenticatedRequester = {
    async request<T>(path: string): Promise<ApiResponse<T>> {
      paths.push(path);
      const page = Number(new URL(path, "http://local").searchParams.get("page"));
      const data = {
        items: [item(page + 1, page === 0 ? "2026-08-22" : "2026-08-29")],
        page,
        size: 100,
        totalElements: 2,
        totalPages: 2,
      } as T;
      return { data, status: 200, requestId: `request-${page}`, headers: new Headers() };
    },
  };

  const result = await getSchedule(requester, {
    from: "2026-08-17",
    to: "2026-11-17",
    scope: "campus",
    semesterId: "101",
  });

  expect(result.sessions.map((session) => session.id)).toEqual(["1", "2"]);
  expect(paths).toHaveLength(2);
  expect(paths[0]).toContain("scope=campus");
  expect(paths[0]).toContain("semesterId=101");
  expect(paths[0]).toContain("size=100");
  expect(paths[1]).toContain("page=1");
});
