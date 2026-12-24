import { expect, test } from "@playwright/test";
import { editSlot, resizeRubric, rubricFromSlots, settleSlots, slotsFromRubric } from "../../src/features/class-goal-plan/goal-draft";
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

test("직접 입력한 단계 이름은 4→5→4 왕복에도 남고 손대지 않은 이름만 기본값을 따른다", () => {
  let slots = editSlot(slotsFromRubric([]), 1, { label: "기초" });
  expect(rubricFromSlots(slots, 4).map(row => row.label)).toEqual(["시작", "기초", "능숙", "탁월"]);
  slots = settleSlots(slots);
  expect(rubricFromSlots(slots, 5).map(row => row.label)).toEqual(["시작", "기초", "보통", "능숙", "탁월"]);
  slots = settleSlots(slots);
  expect(rubricFromSlots(slots, 4).map(row => row.label)).toEqual(["시작", "기초", "능숙", "탁월"]);
});

test("단계 수를 줄였다 늘려도(5→3→5) 숨겨진 단계의 입력 이름과 설명을 되살린다", () => {
  let slots = editSlot(slotsFromRubric([]), 3, { label: "스스로 응용" });
  slots = editSlot(slots, 4, { label: "친구를 돕는다", descriptor: "다른 사람에게 설명한다" });
  expect(rubricFromSlots(settleSlots(slots), 3).map(row => row.label)).toEqual(["시작", "보통", "능숙"]);
  const five = rubricFromSlots(settleSlots(slots), 5);
  expect(five.map(row => row.label)).toEqual(["시작", "기초", "보통", "스스로 응용", "친구를 돕는다"]);
  expect(five[4].descriptor).toBe("다른 사람에게 설명한다");
});

test("저장된 직접 목표를 다시 열면 기본 이름과 다른 이름만 입력한 이름으로 본다", () => {
  const saved = rubricFromSlots(editSlot(slotsFromRubric([]), 1, { label: "기초" }), 4);
  const slots = slotsFromRubric(saved);
  expect(slots.map(slot => slot.label)).toEqual([undefined, "기초", undefined, undefined, undefined]);
  expect(rubricFromSlots(settleSlots(slots), 3).map(row => row.label)).toEqual(["시작", "기초", "능숙"]);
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
