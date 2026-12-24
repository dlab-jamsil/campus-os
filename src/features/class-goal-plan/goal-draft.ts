import type {
  ClassGoalCandidates, ClassGoalInput, ClassGoalPlan, ClassGoalSource,
} from "../../entities/class-goal-plan/model/class-goal-plan";
import type { ObjectiveItem, ObjectiveSet } from "../../entities/objective/model/objective";

export const GOAL_LIMIT = 30;
export const INTRO_LIMIT = 3000;

export type RubricDraft = { level: number; label: string; descriptor: string };

export type GoalDraft = {
  /** 화면 안에서만 쓰는 키. 저장한 목표는 goalKey와 같다. */
  id: string;
  goalKey?: string;
  source: { setId: string; objectiveKey: string } | null;
  title: string;
  description: string;
  rubric: RubricDraft[];
  weight: number;
  /** 저장한 목표가 복사한 지표 revision. 새로 고른 후보는 아직 없다. */
  copiedRevision?: number;
};

export type PlanDraft = { intro: string; goals: GoalDraft[] };

const defaultLabels: Record<number, string[]> = {
  2: ["도전", "도달"],
  3: ["시작", "보통", "능숙"],
  4: ["시작", "보통", "능숙", "탁월"],
  5: ["시작", "기초", "보통", "능숙", "탁월"],
};

export const MAX_LEVELS = 5;

/**
 * 단계 자리별 입력 기억. `label`은 사용자가 직접 입력한 이름일 때만 있고, 없으면 그 단계 수의 기본 이름을 쓴다.
 * 단계 수를 줄였다 늘려도(4→5→4, 5→3→5) 자리별 입력을 잃지 않도록 항상 5칸을 유지한다.
 */
export type RubricSlot = { label?: string; descriptor: string };

export function slotsFromRubric(rubric: RubricDraft[]): RubricSlot[] {
  const defaults = defaultLabels[rubric.length] ?? [];
  return Array.from({ length: MAX_LEVELS }, (_, i) => {
    const row = rubric[i];
    const label = row?.label.trim();
    return { label: label && label !== defaults[i] ? row!.label : undefined, descriptor: row?.descriptor ?? "" };
  });
}

/** 입력한 이름은 그대로, 손대지 않은 자리는 지금 단계 수의 기본 이름으로 보여 준다. */
export function rubricFromSlots(slots: RubricSlot[], levels: number): RubricDraft[] {
  return Array.from({ length: levels }, (_, i) => ({
    level: i + 1, label: slots[i]?.label ?? defaultLabels[levels][i], descriptor: slots[i]?.descriptor ?? "",
  }));
}

export function editSlot(slots: RubricSlot[], index: number, patch: Partial<RubricSlot>): RubricSlot[] {
  return slots.map((slot, i) => i === index ? { ...slot, ...patch } : slot);
}

/** 단계 수를 바꿀 때 비워 둔 이름은 입력하지 않은 것으로 보고 새 단계 수의 기본 이름으로 되돌린다. */
export const settleSlots = (slots: RubricSlot[]): RubricSlot[] =>
  slots.map(slot => slot.label?.trim() ? slot : { ...slot, label: undefined });

/** 자리별 입력을 유지한 채 단계 수를 바꾼다. 사용자가 입력한 이름만 남고 나머지는 새 척도의 기본 이름이 된다. */
export const resizeRubric = (rubric: RubricDraft[], levels: number) => rubricFromSlots(settleSlots(slotsFromRubric(rubric)), levels);

export function draftFromPlan(plan: ClassGoalPlan | null): PlanDraft {
  return {
    intro: plan?.intro ?? "",
    goals: (plan?.goals ?? []).map(goal => ({
      id: goal.goalKey, goalKey: goal.goalKey,
      source: goal.source && { setId: goal.source.setId, objectiveKey: goal.source.objectiveKey },
      title: goal.title, description: goal.description, weight: goal.weight, copiedRevision: goal.source?.revision,
      rubric: goal.rubric.map(row => ({ ...row })),
    })),
  };
}

export function draftFromCandidate(set: ObjectiveSet, item: ObjectiveItem): GoalDraft {
  return {
    id: `new:${set.id}:${item.objectiveKey}`, source: { setId: set.id!, objectiveKey: item.objectiveKey },
    title: item.title, description: item.description, weight: item.weight, rubric: item.rubric.map(row => ({ ...row })),
  };
}

export function toInput(draft: PlanDraft): { intro: string; goals: ClassGoalInput[] } {
  return {
    intro: draft.intro.trim(),
    goals: draft.goals.map(goal => goal.source
      ? { goalKey: goal.goalKey, source: goal.source }
      : {
        goalKey: goal.goalKey, title: goal.title.trim(), description: goal.description.trim(), weight: goal.weight,
        rubric: goal.rubric.map(row => ({ level: row.level, label: row.label.trim(), descriptor: row.descriptor.trim() })),
      }),
  };
}

export const sameDraft = (a: PlanDraft, b: PlanDraft) => JSON.stringify(toInput(a)) === JSON.stringify(toInput(b));

export type CandidateGroup = { key: string; title: string; note?: string; set: ObjectiveSet };

/** 과정 지표를 먼저, 이어서 과정에 연결한 교안 순서로 보여 준다. */
export function candidateGroups(candidates: ClassGoalCandidates | null): CandidateGroup[] {
  if (!candidates) return [];
  return [
    { key: "course", title: "과정 지표", set: candidates.course },
    ...candidates.collections.map(row => ({
      key: `collection:${row.collectionId}`, title: row.title, note: row.published ? undefined : "미게시 교안", set: row.set,
    })),
  ];
}

export type GoalOrigin = { label: string; state: "current" | "updated" | "missing" };

export function goalOrigin(goal: GoalDraft, groups: CandidateGroup[]): GoalOrigin | null {
  if (!goal.source) return null;
  const group = groups.find(item => item.set.id === goal.source!.setId);
  const item = group?.set.items.find(row => row.objectiveKey === goal.source!.objectiveKey);
  const label = group ? group.title : "지표";
  if (!group || !item) return { label, state: "missing" };
  return { label, state: goal.copiedRevision !== undefined && group.set.revision > goal.copiedRevision ? "updated" : "current" };
}

export const sourceKey = (source: Pick<ClassGoalSource, "setId" | "objectiveKey">) => `${source.setId}:${source.objectiveKey}`;
