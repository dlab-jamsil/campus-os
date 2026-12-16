import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { parseAudits, parseDraft, parsePlacement, parsePublished, parseTimetable } from "../../src/entities/curriculum/api/curriculum-parser";
import { getPublishedCurriculum, publishCurriculum, saveCurriculumBatch, saveCurriculumDraft } from "../../src/entities/curriculum/api/curriculum-repository";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";
import type { AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";

const seed = () => JSON.parse(readFileSync(new URL("./fixtures/curriculum-v12.json", import.meta.url), "utf8"));
test("v12의 11개 과정, 원본 좌표·분기·합류·점선과 nullable 상세를 읽는다", () => {
  const draft = parseDraft(seed());
  expect(draft.content.courses).toHaveLength(11); expect(draft.publishedRevision).toBeNull();
  expect(draft.layout.arrows).toContainEqual({ from: "ais2", to: "m4", fromSide: "right", toSide: "left", dashed: true, label: "블록·레고 로봇으로 가볍게" });
  expect(draft.layout.arrows.filter(a => a.to === "m4").map(a => a.from)).toEqual(["ais2", "pas3"]);
  expect(draft.content.courses.find(c => c.id === "pas1")?.stages).toBeNull();
});
test("잘못된 고정 ID·튜플·nullable 누락·unsafe 숫자는 거부한다", () => {
  const malformed = seed(); malformed.content.courses[0].stages[0].goals[0] = ["제목만"];
  expect(() => parseDraft(malformed)).toThrow();
  const missing = seed(); delete missing.content.courses[3].subtitle; expect(() => parseDraft(missing)).toThrow();
  const duplicate = seed(); duplicate.content.courses[0].id = "pas1"; expect(() => parseDraft(duplicate)).toThrow();
  const unsafe = seed(); unsafe.bindings = [{ nodeId: "pas1", courseIds: [Number.MAX_SAFE_INTEGER + 1], contestIds: [] }]; expect(() => parseDraft(unsafe)).toThrow();
});
test("공개 응답은 초안 binding과 학생 이력을 화면 모델에 넘기지 않는다", () => {
  const source = { ...seed(), bindings: [{ nodeId: "pas1", courseIds: [71], contestIds: [] }], history: ["internal"], linkedContests: [] };
  expect(parsePublished(source)).not.toHaveProperty("bindings"); expect(parsePublished(source)).not.toHaveProperty("history");
});
test("초안 저장·게시·원자적 학생 배치는 실제 경로와 revision·numeric ID를 사용한다", async () => {
  const requests: { path: string; options?: ApiRequestOptions }[] = [];
  const r: AuthenticatedRequester = { async request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> { requests.push({ path, options }); return { data: (path.endsWith("batch") ? [] : path.includes("public") ? { ...seed(), linkedContests: [] } : seed()) as T, status: 200, headers: new Headers(), requestId: "curriculum" }; } };
  const draft = parseDraft(seed());
  await saveCurriculumDraft(r, { revision: 0, content: draft.content, bindings: [{ nodeId: "pas1", courseIds: ["71"], contestIds: ["5"] }] });
  await publishCurriculum(r, { revision: 2, publishedRevision: null });
  await saveCurriculumBatch(r, [{ studentId: "4", placement: { revision: 0, currentNodeId: "pas1", currentStageIndex: null, nextNodeId: "pas2", completedNodeIds: ["intro"] } }]);
  await getPublishedCurriculum(r, "1");
  expect(requests.map(q => q.path)).toEqual(["/v1/curriculum/draft", "/v1/curriculum/publish", "/v1/curriculum/students/batch", "/v1/public/campuses/1/curriculum"]);
  expect(requests[0].options?.body).toMatchObject({ revision: 0, bindings: [{ nodeId: "pas1", courseIds: [71], contestIds: [5] }] });
  expect(requests[0].options?.body).not.toHaveProperty("layout");
  expect(requests[1].options?.body).toEqual({ revision: 2, publishedRevision: null });
  expect(requests[2].options?.body).toMatchObject({ items: [{ studentId: 4, placement: { revision: 0, currentStageIndex: null } }] });
});
test("미배치·빈 시간표·UTC 감사와 기존 stage ID를 보존한다", () => {
  expect(parseTimetable([])).toEqual([]);
  expect(parsePlacement({ studentId: 4, revision: 0, currentNodeId: null, currentStageIndex: null, nextNodeId: null, completedNodeIds: [], legacyCurrentStageId: 91, history: [] })).toMatchObject({ studentId: "4", legacyCurrentStageId: "91", currentNodeId: null });
  expect(parseAudits([{ id: 1, action: "SAVED", revision: 1, previousPublishedRevision: null, actorAccountId: 2, changedAt: "2026-12-02T08:00:00Z" }])[0]).toMatchObject({ action: "SAVED", changedAt: "2026-12-02T08:00:00Z" });
});

test("이전 배치 이력의 빈 완료 목록 때문에 현재 학생 위치를 잃지 않는다", () => {
  const state = { currentNodeId: null, currentStageIndex: null, nextNodeId: null, completedNodeIds: null };
  const item = { ...state, studentId: 4, revision: 1, legacyCurrentStageId: null,
    history: [{ revision: 1, previous: state, current: state, changedAt: "2026-12-16T01:00:00Z" }] };
  expect(parsePlacement({ ...item, completedNodeIds: ["ais1"] })).toMatchObject({
    completedNodeIds: ["ais1"], history: [{ previous: { completedNodeIds: [] }, current: { completedNodeIds: [] } }],
  });
  expect(() => parsePlacement(item)).toThrow();
});
