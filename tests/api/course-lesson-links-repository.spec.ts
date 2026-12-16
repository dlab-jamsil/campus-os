import { lessonLibraryVisibility } from "../../src/entities/lesson/library-summary";
import { expect, test } from "@playwright/test";
import { getCollectionCourseLinks, getCourseLessonLinks, getLessonLinkOverview, parseCourseLessonLinks, saveCourseLessonLinks, setClassLessonOpening } from "../../src/entities/course/api/course-lesson-links-repository";
import { isContradictoryLink, linkReachesStudents, visibleClassLinks } from "../../src/entities/course/model/lesson-links";
import type { CourseRequester } from "../../src/entities/course/api/course-roadmap-repository";
import type { ApiRequestOptions } from "../../src/shared/api/api-client";
const link = { collectionId: 602, title: "응용", published: true, sequence: 1, studentDefault: false, classOpened: false, openedClassIds: [21, 22], openedClasses: [{ classId: 21, className: "화 16:00반" }, { classId: 22, className: "목 17:00반" }], chapterCount: 3 };
const payload = { courseId: 71, classId: null, version: 9, links: [link, { ...link, collectionId: 601, sequence: 2, studentDefault: true, openedClassIds: [], openedClasses: [] }] };

test("서버 순서와 필수 공개/챕터 필드를 보존하고 전체 배열에 과정 version을 보낸다", async () => {
  const calls: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: CourseRequester = { async request<T>(path: string, options?: ApiRequestOptions) { calls.push({ path, options }); return { data: payload as T, status: 200, requestId: "test", headers: new Headers() }; } };
  const state = await getCourseLessonLinks(requester, "71");
  expect(state.links.map(item => item.collectionId)).toEqual(["602", "601"]);
  expect(state.links[0]).toMatchObject({ openedClassIds: ["21", "22"], openedClasses: [{ classId: "21", className: "화 16:00반" }, { classId: "22", className: "목 17:00반" }], chapterCount: 3 });
  await saveCourseLessonLinks(requester, "71", state.version, [...state.links].reverse());
  await setClassLessonOpening(requester, "21", "602", 10, true);
  expect(calls[1]).toEqual({ path: "/v1/academic/courses/71/lesson-collections", options: { method: "PUT", body: { version: 9, links: [{ collectionId: 601, studentDefault: true }, { collectionId: 602, studentDefault: false }] } } });
  expect(calls[2]).toEqual({ path: "/v1/academic/classes/21/lesson-collections/602/opening", options: { method: "PUT", body: { version: 10, opened: true } } });
});

test("새 계약의 필수 필드 누락은 조용히 보정하지 않는다", () => {
  for (const key of ["openedClassIds", "openedClasses", "chapterCount", "studentDefault", "published"]) {
    const incomplete = { ...link }; delete incomplete[key];
    expect(() => parseCourseLessonLinks({ ...payload, links: [incomplete] })).toThrow();
  }
});

test("미리보기는 다중 과정 수강생 공개와 반 공개를 순서대로 보존하고 게시 전은 제외한다", () => {
  const { links } = parseCourseLessonLinks({ ...payload, links: [...payload.links, { ...link, collectionId: 603, sequence: 3, studentDefault: true, published: false }] });
  expect(visibleClassLinks(links, "21").map(item => item.collectionId)).toEqual(["602", "601"]);
  expect(visibleClassLinks(links, "99").map(item => item.collectionId)).toEqual(["601"]);
});

test("BE #423 과정 연결 개요와 교안 기준 연결은 서버 순서·null 트랙을 보존하고 누락 필드를 거부한다", async () => {
  const paths: string[] = [];
  const respond = (data: unknown): CourseRequester => ({ async request<T>(path: string) { paths.push(path); return { data: data as T, status: 200, requestId: "test", headers: new Headers() }; } });
  const overview = await getLessonLinkOverview(respond({ items: [{ courseId: 72, courseName: "Python C2", track: "파이썬", linkCount: 2, contradictionCount: 1 }, { courseId: 90, courseName: "특강", track: null, linkCount: 0, contradictionCount: 0 }] }));
  expect(overview).toEqual([{ courseId: "72", courseName: "Python C2", track: "파이썬", linkCount: 2, contradictionCount: 1 }, { courseId: "90", courseName: "특강", track: null, linkCount: 0, contradictionCount: 0 }]);
  const links = await getCollectionCourseLinks(respond({ collectionId: 601, items: [{ courseId: 71, courseName: "Python C1", track: "파이썬", sequence: 2, studentDefault: false, openedClasses: [{ classId: 21, className: "화 16:00반" }] }] }), "601");
  expect(links[0]).toEqual({ courseId: "71", courseName: "Python C1", track: "파이썬", sequence: 2, studentDefault: false, openedClasses: [{ classId: "21", className: "화 16:00반" }] });
  expect(paths).toEqual(["/v1/academic/lesson-link-overview", "/v1/lesson-collections/601/course-links"]);
  await expect(getLessonLinkOverview(respond({ items: [{ courseId: 72, courseName: "Python C2", linkCount: 2, contradictionCount: 1 }] }))).rejects.toThrow();
  await expect(getCollectionCourseLinks(respond({ items: [{ courseId: 71, courseName: "C1", track: null, sequence: 1, studentDefault: true }] }), "601")).rejects.toThrow();
});

test("학생에게 보임과 공개 설정 모순을 연결 단위로 판정한다", () => {
  expect(linkReachesStudents({ published: true, studentDefault: false, openedClassIds: ["21"] })).toBe(true);
  expect(linkReachesStudents({ published: true, studentDefault: false, openedClassIds: [] })).toBe(false);
  expect(linkReachesStudents({ published: false, studentDefault: true, openedClassIds: [] })).toBe(false);
  expect(isContradictoryLink({ published: false, studentDefault: true })).toBe(true);
  expect(isContradictoryLink({ published: false, studentDefault: false })).toBe(false);
});

test("과정 연결 없는 전체 학생 공개를 과정별 공개와 구분한다", () => {
  const book = { published: true, allStudents: true, courseLinks: { count: 0, first: null },
    visibility: { studentDefaultLinkCount: 0, openedClassCount: 0, contradiction: false } };
  expect(lessonLibraryVisibility(book).label).toBe("전체 학생 공개");
  expect(lessonLibraryVisibility({ ...book, published: false }).label).not.toBe("전체 학생 공개");
  expect(lessonLibraryVisibility({ ...book, allStudents: false }).label).toBe("—");
});
