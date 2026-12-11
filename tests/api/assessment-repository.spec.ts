import { parseAssessmentAssignment } from "../../src/entities/testing/api/assessment-dto";
import { expect, test } from "@playwright/test";
import {
  getAssessmentDetail,
  getMyAssessmentAssignments,
  assignAssessment,
  getManagedAssessments,
  reviewAssessmentAnswer,
  saveAssessmentAnswer,
  saveAssessmentDraft,
  startAssessment,
  submitAssessment,
  type AssessmentRequester,
} from "../../src/entities/testing/api/assessment-repository";
import type { AssessmentDraftInput } from "../../src/entities/testing/assessment-models";
import type { ApiResponse } from "../../src/shared/api/api-client";

const authorQuestion = {
  id: 301,
  type: "CODE",
  prompt: "두 수를 더하는 함수를 작성하세요.",
  order: 1,
  points: 10,
  starterCode: "def add(a, b):\n    pass",
  referenceAnswer: "def add(a, b):\n    return a + b",
  gradingMethod: "MANUAL",
  options: [],
};
const draftVersion = {
  id: 201,
  number: 2,
  title: "Python 기초 진단",
  description: "현재 수준을 확인합니다.",
  status: "DRAFT",
  targetStageId: 41,
  durationMinutes: 30,
  publishedAt: null,
  version: 4,
  questions: [authorQuestion],
  bands: [{ id: 401, minimumPercentage: 0, recommendedStageId: 41 }],
};
const managed = { id: 101, courseId: 11, title: draftVersion.title, description: draftVersion.description, active: true, version: 7, draft: draftVersion, published: null, versions: [draftVersion] };
const publicDetail = {
  id: 101,
  courseId: 11,
  title: "Python 기초 진단",
  description: "현재 수준을 확인합니다.",
  assessmentVersionId: 202,
  versionNumber: 1,
  durationMinutes: 30,
  questions: [{ id: 302, type: "MULTIPLE_CHOICE", prompt: "변수 이름으로 올바른 것은?", order: 1, points: 5, starterCode: null, gradingMethod: "AUTOMATIC", options: [{ id: 501, content: "student_name", order: 1 }, { id: 502, content: "1student", order: 2 }] }],
};
const attempt = {
  id: 601,
  assessmentId: 101,
  assignmentId: 801,
  studentId: 701,
  status: "IN_PROGRESS",
  score: null,
  maximumScore: null,
  recommendedStageId: null,
  startedAt: "2026-08-26T01:00:00Z",
  expiresAt: "2026-08-26T01:30:00Z",
  remainingSeconds: 1800,
  submittedAt: null,
  version: 3,
  answers: [{ questionId: 302, selectedOptionId: 501, textAnswer: null, codeAnswer: null, gradingStatus: "PENDING", correct: null, awardedPoints: null }],
};
const assignment = { id: 801, assessmentId: 101, assessmentTitle: "Python 기초 진단", assessmentDescription: "현재 수준을 확인합니다.", studentId: 701, status: "ASSIGNED", assignedAt: "2026-08-26T00:30:00Z", availableFrom: null, dueAt: null, durationMinutes: 30, attemptId: null, attemptStatus: null, startedAt: null, expiresAt: null, remainingSeconds: 0, version: 0 };

test("작성자 응답은 정답과 잠금 version을 보존하고 학생 상세에는 정답을 요구하지 않는다", async () => {
  const requester: AssessmentRequester = { async request<T>(path): Promise<ApiResponse<T>> {
    return { data: (path.endsWith("/manage") ? [managed] : publicDetail) as T, status: 200, requestId: "assessment", headers: new Headers() };
  } };

  await expect(getManagedAssessments(requester)).resolves.toMatchObject([{ id: "101", version: 7, draft: { id: "201", version: 4, questions: [{ referenceAnswer: authorQuestion.referenceAnswer }] } }]);
  const detail = await getAssessmentDetail(requester, "101");
  expect(detail.questions[0].options[0]).toEqual({ id: "501", content: "student_name", order: 1 });
  expect(detail.questions[0]).not.toHaveProperty("referenceAnswer");
});

test("초안 저장은 서버 전체 교체 계약과 코드 수동 채점을 사용한다", async () => {
  const requests: { path: string; method?: string; body?: unknown }[] = [];
  const requester: AssessmentRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, method: options?.method, body: options?.body });
    return { data: managed as T, status: 200, requestId: "save", headers: new Headers() };
  } };
  const input: AssessmentDraftInput = {
    courseId: "11",
    title: draftVersion.title,
    description: draftVersion.description,
    targetStageId: "41",
    durationMinutes: 30,
    version: 7,
    draftVersion: 4,
    questions: [{ ...authorQuestion, id: "301", gradingMethod: "AUTOMATIC", options: [] }],
    bands: [{ id: "401", minimumPercentage: 0, recommendedStageId: "41" }],
  };

  await saveAssessmentDraft(requester, "101", input);
  expect(requests).toEqual([{ path: "/v1/assessments/101/draft", method: "PUT", body: {
    courseId: 11,
    title: draftVersion.title,
    description: draftVersion.description,
    targetStageId: 41,
    durationMinutes: 30,
    version: 7,
    draftVersion: 4,
    questions: [{ type: "CODE", prompt: authorQuestion.prompt, order: 1, points: 10, starterCode: authorQuestion.starterCode, referenceAnswer: authorQuestion.referenceAnswer, gradingMethod: "MANUAL", options: [] }],
    bands: [{ minimumPercentage: 0, recommendedStageId: 41 }],
  } }]);
});

test("응시·답안·제출·수동 검토는 stable ID와 최신 version을 전송한다", async () => {
  const requests: { path: string; method?: string; body?: unknown }[] = [];
  const requester: AssessmentRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, method: options?.method, body: options?.body });
    return { data: attempt as T, status: 200, requestId: "attempt", headers: new Headers() };
  } };

  await startAssessment(requester, "101");
  await saveAssessmentAnswer(requester, "601", { questionId: "302", selectedOptionId: "501", version: 3 });
  await submitAssessment(requester, "601", 4, [{ questionId: "302", selectedOptionId: "501", textAnswer: null, codeAnswer: null }]);
  await reviewAssessmentAnswer(requester, { attemptId: "601", questionId: "303", awardedPoints: 8, correct: true, version: 5 });

  expect(requests).toEqual([
    { path: "/v1/assessments/101/attempts", method: "POST", body: undefined },
    { path: "/v1/assessments/attempts/601/answer", method: "PUT", body: { questionId: 302, selectedOptionId: 501, textAnswer: null, codeAnswer: null, version: 3 } },
    { path: "/v1/assessments/attempts/601/submit", method: "POST", body: { version: 4, answers: [{ questionId: 302, selectedOptionId: 501, textAnswer: null, codeAnswer: null }] } },
    { path: "/v1/assessments/attempts/601/answers/303/review", method: "PUT", body: { awardedPoints: 8, correct: true, version: 5 } },
  ]);
});

test("학생별 배정 목록을 읽고 운영자는 시간 범위와 함께 배정한다", async () => {
  const requests: { path: string; method?: string; body?: unknown }[] = [];
  const requester: AssessmentRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, method: options?.method, body: options?.body });
    return { data: (path.endsWith("/mine") ? [assignment] : assignment) as T, status: 200, requestId: "assignment", headers: new Headers() };
  } };
  await expect(getMyAssessmentAssignments(requester)).resolves.toMatchObject([{ id: "801", assessmentId: "101", status: "ASSIGNED" }]);
  await assignAssessment(requester, { assessmentId: "101", studentId: "701", dueAt: "2026-08-27T09:00:00Z" });
  expect(requests).toEqual([
    { path: "/v1/assessments/assignments/mine", method: undefined, body: undefined },
    { path: "/v1/assessments/101/assignments", method: "POST", body: { studentId: 701, availableFrom: null, dueAt: "2026-08-27T09:00:00Z" } },
  ]);
});

for (const fields of [{}, { recommendedNodeId: null, recommendedNodeName: null }, { recommendedNodeId: "pas1", recommendedNodeName: "Python AI Studio 1" }]) {
  test(`배정 추천 과정 nullable 계약 ${JSON.stringify(fields)}`, () => {
    expect(parseAssessmentAssignment({ ...assignment, ...fields })).toMatchObject({
      recommendedNodeId: "recommendedNodeId" in fields ? fields.recommendedNodeId : null,
      recommendedNodeName: "recommendedNodeName" in fields ? fields.recommendedNodeName : null,
    });
  });
}
for (const field of ["recommendedNodeId", "recommendedNodeName"]) {
  test(`배정 ${field}는 문자열 이외의 값을 거부한다`, () => {
    expect(() => parseAssessmentAssignment({ ...assignment, [field]: 123 })).toThrow();
  });
}
