import type { ApiClient } from "../../../shared/api/api-client";
import { isApiError } from "../../../shared/api/api-error";
import { asId } from "../../../shared/api/wire-contract";
import type { ClassGoalPlanInput, ClassGoalTarget } from "../model/class-goal-plan";
import { parseCandidates, parseConfirmations, parsePlan } from "./class-goal-plan-dto";

const base = ({ classId, semesterId }: ClassGoalTarget) =>
  `/v1/class-goal-plans/classes/${asId(Number(classId), "classId")}/semesters/${asId(Number(semesterId), "semesterId")}`;

const planMissing = (cause: unknown) => isApiError(cause) && cause.status === 404
  && (cause.details as { code?: unknown } | null)?.code === "CLASS_GOAL_PLAN_NOT_FOUND";

export function classGoalPlanRepository(client: ApiClient) {
  return {
    /** 아직 저장하지 않은 계획은 null. 반 범위 밖(404 CLASS_GOAL_CLASS_NOT_FOUND)은 그대로 던진다. */
    async load(target: ClassGoalTarget, signal?: AbortSignal) {
      try {
        return parsePlan((await client.request(base(target), { signal })).data, target);
      } catch (cause) {
        if (planMissing(cause)) return null;
        throw cause;
      }
    },
    async candidates(target: ClassGoalTarget, signal?: AbortSignal) {
      return parseCandidates((await client.request(`${base(target)}/candidates`, { signal })).data);
    },
    async confirmations(target: ClassGoalTarget, signal?: AbortSignal) {
      return parseConfirmations((await client.request(`${base(target)}/confirmations`, { signal })).data);
    },
    async save({ classId, semesterId, version, intro, goals }: ClassGoalPlanInput) {
      const target = { classId, semesterId };
      // 후보 목표에는 내용을 보내지 않는다. 서버가 저장할 때마다 지표 내용과 revision을 복사한다.
      const body = {
        version, intro,
        goals: goals.map(goal => goal.source
          ? { goalKey: goal.goalKey, source: { setId: asId(Number(goal.source.setId), "setId"), objectiveKey: goal.source.objectiveKey } }
          : {
            goalKey: goal.goalKey, title: goal.title, description: goal.description, weight: goal.weight ?? 1,
            rubric: goal.rubric.map(({ level, label, descriptor }) => ({ level, label, descriptor })),
          }),
      };
      return parsePlan((await client.request(base(target), { method: "PUT", body })).data, target);
    },
    async confirm(target: ClassGoalTarget, expectedVersion: number) {
      const body = { expectedVersion };
      return parsePlan((await client.request(`${base(target)}/confirm`, { method: "POST", body })).data, target);
    },
  };
}
