import { test, expect } from "@playwright/test";
import { getLessonLearningSummary, getLessonReviewQueue } from "../../src/entities/lesson/api/lesson-learning-summary-repository";
import { cellLabel, heatLevel, riskLabel } from "../../src/features/lessons/learning-display";

const requester = (data: unknown, paths: string[] = []) => ({ request: async <T>(path: string) => { paths.push(path); return { data: data as T, status: 200, headers: new Headers() } as never; } });
const student = { studentId: 7, name: "동명이인", className: "토요반", completedUnitCount: 2, totalUnitCount: 4, progressRate: 0.5, lastLearnedAt: "2026-11-20T03:00:00Z", risk: "STALLED", stalledAt: { chapterId: 201, chapterTitle: "반복문", unitId: 401, unitTitle: "실습" }, pendingReviewCount: 1, chapterProgress: [{ chapterId: 201, completionRate: 0.5, pendingReview: true }] };
const summary = {
  totals: { targetStudentCount: 1, unitCompletionRate: 0.5, learningStudentCount: 1, notStartedCount: 0, pendingReviewCount: 1 },
  chapters: [{ targetStudentCount: 3, inProgressStudentCount: 1, completedStudentCount: 2, chapterId: 201, sequence: 1, title: "반복문", unitCount: 4, practiceCount: 1, quizCount: 1, published: true, completionRate: 0.5, pendingReviewCount: 1 }],
  students: { content: [student], page: 0, size: 25, totalElements: 1, totalPages: 1 },
  attentionStudents: { content: [student], totalElements: 1 },
};

test("학습 현황 요약은 LessonPage 형태와 0~1 비율을 읽고 필터를 쿼리로 보낸다", async () => {
  const paths: string[] = [];
  const result = await getLessonLearningSummary(requester(summary, paths), { collectionId: "601", classId: "46007", query: " 동명 ", sort: "RISK", page: 1, size: 25 });
  expect(paths[0]).toBe("/v1/lesson-collections/601/learning/summary?sort=RISK&page=1&size=25&classId=46007&query=%EB%8F%99%EB%AA%85");
  expect(result.students).toMatchObject({ page: 0, size: 25, totalElements: 1, totalPages: 1 });
  expect(result.students.content[0]).toMatchObject({ studentId: "7", risk: "STALLED", stalledAt: { chapterId: "201", unitId: "401" }, chapterProgress: [{ chapterId: "201", completionRate: 0.5, pendingReview: true }] });
  expect(result.attentionStudents.totalElements).toBe(1);
  expect(result.chapters[0]).toMatchObject({ targetStudentCount: 3, inProgressStudentCount: 1, completedStudentCount: 2 });
});

test("비율이 0~1 밖이면 계약 오류로 거부한다", async () => {
  await expect(getLessonLearningSummary(requester({ ...summary, totals: { ...summary.totals, unitCompletionRate: 55 } }), { collectionId: "601", classId: "", query: "", sort: "NAME", page: 0, size: 25 })).rejects.toThrow();
});

test("검토 대기 큐는 교안과 반 범위로 요청하고 답안 버전을 보존한다", async () => {
  const paths: string[] = [];
  const page = await getLessonReviewQueue(requester({ content: [{ answerId: 81, collectionId: 601, collectionTitle: "파이썬", lessonId: 201, unitId: 401, chapterTitle: "반복문", unitTitle: "실습", answerType: "essay", studentId: 7, studentName: "동명이인", className: "토요반", submittedAt: "2026-12-01T01:00:00Z", version: 3 }], page: 0, size: 5, totalElements: 1, totalPages: 1 }, paths), { collectionId: "601", classId: "", page: 0, size: 5 });
  expect(paths[0]).toBe("/v1/lesson-review-queue?collectionId=601&page=0&size=5");
  // 교안 목록의 처리할 것은 같은 함수로 범위 전체 큐의 첫 답안만 받습니다.
  await getLessonReviewQueue(requester({ content: [], page: 0, size: 1, totalElements: 0, totalPages: 0 }, paths), { collectionId: null, classId: "", page: 0, size: 1 });
  expect(paths.at(-1)).toBe("/v1/lesson-review-queue?page=0&size=1");
  expect(page.content[0]).toMatchObject({ answerId: "81", lessonId: "201", version: 3 });
});

test("진도표 칸은 농도 단계와 같은 내용을 글로도 제공한다", () => {
  expect([0, 0.2, 0.5, 0.8, 1].map(heatLevel)).toEqual([0, 1, 2, 3, 4]);
  expect(cellLabel(0, false)).toBe("시작 전");
  expect(cellLabel(0.5, true)).toBe("50% 완료 · 검토 대기");
  expect(cellLabel(1, false)).toBe("완료");
  expect(riskLabel({ risk: "STALLED", lastLearnedAt: "2026-11-20T00:00:00Z" }, Date.parse("2026-12-08T00:00:00Z"))).toBe("18일째 멈춤");
  expect(riskLabel({ risk: "NOT_STARTED", lastLearnedAt: null })).toBe("미시작");
});
