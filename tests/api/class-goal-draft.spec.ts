import { expect, test } from "@playwright/test";
import { resizeRubric } from "../../src/features/class-goal-plan/goal-draft";
import { classGoalPlanRepository } from "../../src/entities/class-goal-plan/api/class-goal-plan-repository";
import { createApiClient } from "../../src/shared/api/api-client";
import { classGoalPlanHandler } from "./fixtures/class-goal-plans";

const labels = (levels: number, from = resizeRubric([], 4)) => resizeRubric(from, levels).map(row => row.label);

test("손대지 않은 기본 단계 이름은 새 단계 수의 기본 이름으로 다시 만든다", () => {
  expect(labels(5)).toEqual(["시작", "기초", "보통", "능숙", "탁월"]);
  expect(labels(3)).toEqual(["시작", "보통", "능숙"]);
  expect(labels(2)).toEqual(["도전", "도달"]);
  expect(resizeRubric(resizeRubric(resizeRubric([], 4), 5), 4).map(row => row.label)).toEqual(["시작", "보통", "능숙", "탁월"]);
  expect(new Set(labels(5)).size).toBe(5);
});

test("사용자가 입력한 단계 이름과 설명만 같은 자리에 남긴다", () => {
  const edited = resizeRubric([], 4).map((row, i) => i === 3 ? { ...row, label: "스스로 응용" } : i === 0 ? { ...row, descriptor: "예제를 따라 쓴다" } : row);
  const five = resizeRubric(edited, 5);
  expect(five.map(row => row.label)).toEqual(["시작", "기초", "보통", "스스로 응용", "탁월"]);
  expect(five[0].descriptor).toBe("예제를 따라 쓴다");
  expect(five.map(row => row.level)).toEqual([1, 2, 3, 4, 5]);
  const cleared = resizeRubric(resizeRubric([], 4).map((row, i) => i === 1 ? { ...row, label: " " } : row), 5);
  expect(cleared[1].label).toBe("기초");
});

test("같은 지표를 빼고 새 목표로 다시 넣으면 모의 서버도 새 키를 발급한다", async () => {
  const mock = classGoalPlanHandler();
  const client = createApiClient({ baseUrl: "https://example.test/api", fetch: async (url, init) => {
    const { json, status } = mock.handle(new URL(String(url)), init?.method ?? "GET", init?.body as string | undefined);
    return Response.json(json, { status });
  } });
  const api = classGoalPlanRepository(client);
  const target = { classId: "46007", semesterId: "101" };
  const source = { setId: "9001", objectiveKey: "obj-1" };
  const first = await api.save({ ...target, version: null, intro: "", goals: [{ source }] });
  const same = await api.save({ ...target, version: first.version, intro: "", goals: [{ goalKey: "goal-1", source }] });
  expect(same.version).toBe(first.version);
  const readded = await api.save({ ...target, version: first.version, intro: "", goals: [{ source }] });
  expect(readded).toMatchObject({ version: first.version + 1 });
  expect(readded.goals[0].goalKey).toBe("goal-2");
});
