import { expect, test } from "@playwright/test";
import { deleteLevelUpCondition, getPlacementSummary, parseLevelUpProgress, saveLevelUpCondition } from "../../src/entities/curriculum/api/level-up-repository";
import { parseAssessmentAssignment } from "../../src/entities/testing/api/assessment-dto";
import { latestAssessment } from "../../src/entities/curriculum/placement-summary";
import type { AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";
const condition = { nodeId: "pas1" as const, nextNodeId: "pas2" as const, description: "완료 기준", minCompletedLessonCount: 3, minDiagnosticScorePercent: 70, version: 2, updatedAt: "2026-12-10T08:00:00Z" };
function mock(data: unknown) {
  const calls: { path: string; options: unknown }[] = [];
  const requester: AuthenticatedRequester = { request: async (path, options) => { calls.push({ path, options }); return { data, status: 200, headers: new Headers() } as never; } };
  return { requester, calls };
}
test("조건 CRUD는 생성과 수정 필드 및 삭제 version을 구분한다", async () => {
  const m = mock(condition);
  const { version, updatedAt: _updated, ...input } = condition;
  await saveLevelUpCondition(m.requester, input);
  await saveLevelUpCondition(m.requester, { ...input, version });
  await deleteLevelUpCondition(m.requester, condition);
  expect(m.calls).toEqual([
    { path: "/v1/curriculum/level-up-conditions", options: { method: "POST", body: input, signal: undefined } },
    { path: "/v1/curriculum/level-up-conditions/pas1", options: { method: "PUT", body: { nextNodeId: "pas2", description: "완료 기준", minCompletedLessonCount: 3, minDiagnosticScorePercent: 70, version: 2 }, signal: undefined } },
    { path: "/v1/curriculum/level-up-conditions/pas1?version=2", options: { method: "DELETE", signal: undefined } },
  ]);
});
test("구 BE의 누락 조건과 기준 없는 조건은 null을 유지한다", () => {
  expect(parseLevelUpProgress(undefined)).toBeNull(); expect(parseLevelUpProgress(null)).toBeNull();
  const progress = { condition: { ...condition, minCompletedLessonCount: null, minDiagnosticScorePercent: null }, completedLessonCount: null, completedLessonMet: null, bestDiagnosticScorePercent: null, diagnosticScoreMet: null, quantitativeMet: null };
  expect(parseLevelUpProgress(progress)).toEqual(progress);
  expect(() => parseLevelUpProgress({ ...progress, diagnosticScoreMet: "true" })).toThrow();
});
test("전체 배치 집계는 페이지 없이 다섯 가지 목록 필터를 전달한다", async () => {
  const m = mock({ members: [], studentCount: 100, unplacedCount: 20, nodes: [{ nodeId: "pas1", studentCount: 80 }] });
  expect(await getPlacementSummary(m.requester, { keyword: " 학생 ", status: "ACTIVE", grade: "초4", instructorId: "3", stageId: "91" })).toMatchObject({ studentCount: 100, unplacedCount: 20 });
  const url = new URL(m.calls[0].path, "http://test.invalid");
  expect(Object.fromEntries(url.searchParams)).toEqual({ keyword: "학생", status: "ACTIVE", grade: "초4", instructorId: "3", stageId: "91" });
});
const assignment = { id: 1, assessmentId: 2, assessmentTitle: "기초 진단", assessmentDescription: null, studentId: 4, status: "COMPLETED", assignedAt: "2026-12-01T00:00:00Z", availableFrom: null, dueAt: null, durationMinutes: 30, questionCount: 2, attemptId: 8, attemptStatus: "GRADED", startedAt: null, expiresAt: null, remainingSeconds: 0, version: 1 };
test("확정 진단은 점수와 academic 추천 ID를 보존하며 구 응답은 null이다", () => {
  expect(parseAssessmentAssignment(assignment)).toMatchObject({ score: null, maximumScore: null, recommendedStageId: null, submittedAt: null });
  const parsed = parseAssessmentAssignment({ ...assignment, score: 0, maximumScore: 20, recommendedStageId: 91, recommendedNodeName: "Python AI Studio 1", submittedAt: "2026-12-02T00:00:00Z" });
  expect(latestAssessment([parsed])).toMatchObject({ score: 0, maximumScore: 20, recommendedStageId: "91", recommendedNodeName: "Python AI Studio 1" });
  expect(latestAssessment([{ ...parsed, attemptStatus: "REVIEW_REQUIRED" }])).not.toHaveProperty("score");
  expect(latestAssessment([{ ...parsed, attemptStatus: "REVIEW_REQUIRED" }])).not.toHaveProperty("recommendedNodeName");
});
