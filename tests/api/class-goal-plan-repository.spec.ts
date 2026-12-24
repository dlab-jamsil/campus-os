import { expect, test } from "@playwright/test";
import { classGoalPlanRepository } from "../../src/entities/class-goal-plan/api/class-goal-plan-repository";
import { classGoalPlanError } from "../../src/entities/class-goal-plan/api/class-goal-plan-error";
import { parsePlan } from "../../src/entities/class-goal-plan/api/class-goal-plan-dto";
import { createApiClient } from "../../src/shared/api/api-client";
import { WireContractError } from "../../src/shared/api/wire-contract";
import { classGoalPlanHandler, type ClassGoalMockOptions } from "./fixtures/class-goal-plans";

const target = { classId: "46007", semesterId: "101" };
const custom = { title: "작품을 설명한다", description: "", rubric: [{ level: 1, label: "시작", descriptor: "" }, { level: 2, label: "도달", descriptor: "" }] };

function setup(options: ClassGoalMockOptions = {}) {
  const mock = classGoalPlanHandler(options);
  const client = createApiClient({
    baseUrl: "https://example.test/api",
    fetch: async (url, init) => {
      const { json, status } = mock.handle(new URL(String(url)), init?.method ?? "GET", init?.body as string | undefined);
      return Response.json(json, { status });
    },
  });
  return { api: classGoalPlanRepository(client), mock };
}

test("저장 전 계획은 null이고 후보는 과정 세트와 연결 교안 순서로 읽는다", async () => {
  const { api } = setup();
  expect(await api.load(target)).toBeNull();
  const candidates = await api.candidates(target);
  expect(candidates.courseId).toBe("71");
  expect(candidates.course.items.map(item => item.objectiveKey)).toEqual(["obj-1"]);
  expect(candidates.collections.map(row => [row.collectionId, row.set.items.length])).toEqual([["601", 2], ["602", 0]]);
});

test("후보 목표는 출처만 보내고 직접 추가 목표는 내용을 보내며 확정하면 새 차수를 남긴다", async () => {
  const { api, mock } = setup();
  const first = await api.save({ ...target, version: null, intro: " 반복을 배워요 ", goals: [
    { source: { setId: "9001", objectiveKey: "obj-1" } }, custom,
  ] });
  expect(mock.requests.at(-1)?.body).toEqual({ version: null, intro: " 반복을 배워요 ", goals: [
    { source: { setId: 9001, objectiveKey: "obj-1" } }, { ...custom, weight: 1 },
  ] });
  expect(first).toMatchObject({ status: "DRAFT", version: 1, confirmedRevision: 0, intro: "반복을 배워요" });
  expect(first.goals.map(goal => [goal.goalKey, goal.levels, goal.source?.revision ?? null])).toEqual([["goal-1", 4, 3], ["goal-2", 2, null]]);
  const confirmed = await api.confirm(target, first.version);
  expect(confirmed).toMatchObject({ status: "CONFIRMED", confirmedRevision: 1, version: 2 });
  expect(await api.confirmations(target)).toEqual([expect.objectContaining({ revision: 1, goalCount: 2 })]);

  // 확정 뒤 순서를 바꿔 저장하면 키는 유지되고 초안으로 돌아간다.
  const reordered = await api.save({ ...target, version: confirmed.version, intro: confirmed.intro, goals: [
    { goalKey: "goal-2", ...custom }, { goalKey: "goal-1", source: { setId: "9001", objectiveKey: "obj-1" } },
  ] });
  expect(reordered).toMatchObject({ status: "DRAFT", confirmedRevision: 1 });
  expect(reordered.goals.map(goal => goal.goalKey)).toEqual(["goal-2", "goal-1"]);
  expect((await api.confirm(target, reordered.version)).confirmedRevision).toBe(2);
});

test("충돌·확정 불가·범위 밖 오류를 화면이 쓸 종류와 목표 번호로 바꾼다", async () => {
  const { api } = setup({ passLevel: 3 });
  const saved = await api.save({ ...target, version: null, intro: "", goals: [custom] });
  const conflict = await api.save({ ...target, version: null, intro: "", goals: [] }).catch(cause => cause);
  expect(classGoalPlanError(conflict)).toMatchObject({ kind: "conflict", status: 409 });
  const pass = await api.confirm(target, saved.version).catch(cause => cause);
  expect(classGoalPlanError(pass)).toMatchObject({ kind: "input", code: "CLASS_GOAL_PASS_LEVEL_EXCEEDS_LEVELS", goalIndexes: [0] });
  const outside = await setup().api.load({ classId: "46008", semesterId: "101" }).catch(cause => cause);
  expect(classGoalPlanError(outside)).toMatchObject({ kind: "forbidden", code: "CLASS_GOAL_CLASS_NOT_FOUND" });
  const forbidden = await setup({ forbidden: true }).api.candidates(target).catch(cause => cause);
  expect(classGoalPlanError(forbidden)).toMatchObject({ kind: "forbidden", status: 403 });
});

test("계획 응답의 대상·단계·출처 형식이 계약과 다르면 거부한다", () => {
  const base = { id: 1, classId: 46007, semesterId: 101, courseId: 71, status: "DRAFT", version: 1, intro: "", confirmedRevision: 0, confirmedAt: null, confirmedByName: null, updatedByName: null, updatedAt: null };
  const goal = { goalKey: "goal-1", sequence: 1, title: "목표", description: "", levels: 2, rubric: custom.rubric, weight: 1, lessonIds: [], source: null };
  expect(parsePlan({ ...base, goals: [goal] }, target).goals[0].source).toBeNull();
  expect(() => parsePlan({ ...base, classId: 1, goals: [] }, target)).toThrow(WireContractError);
  expect(() => parsePlan({ ...base, goals: [{ ...goal, levels: 3 }] }, target)).toThrow(WireContractError);
  expect(() => parsePlan({ ...base, goals: [{ ...goal, lessonIds: [301] }] }, target)).toThrow(WireContractError);
  expect(() => parsePlan({ ...base, status: "CONFIRMED", goals: [] }, target)).toThrow(WireContractError);
  expect(() => parsePlan({ ...base, goals: [{ ...goal, source: { type: "COURSE", setId: 1, collectionId: 2, courseId: null, objectiveKey: "a", revision: 1 } }] }, target)).toThrow(WireContractError);
});
