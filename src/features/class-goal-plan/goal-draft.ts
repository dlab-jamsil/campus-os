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

/**
 * 단계 수를 바꾼다. 사용자가 입력한 단계 이름과 설명만 같은 자리에 남기고,
 * 손대지 않은 기본 이름이나 빈 칸은 새 단계 수의 기본 이름으로 다시 채운다.
 * (예: 기본 4단계를 5단계로 바꾸면 4·5단계가 모두 '탁월'이 되지 않는다.)
 */
export function resizeRubric(rubric: RubricDraft[], levels: number): RubricDraft[] {
  const previous = defaultLabels[rubric.length] ?? [];
  return Array.from({ length: levels }, (_, i) => {
    const row = rubric[i];
    const label = row?.label.trim();
    const edited = Boolean(label) && label !== previous[i];
    return { level: i + 1, label: edited ? row!.label : defaultLabels[levels][i], descriptor: row?.descriptor ?? "" };
  });
}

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
