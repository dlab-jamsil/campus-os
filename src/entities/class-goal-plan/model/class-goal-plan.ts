import type { CourseObjectiveSources, ObjectiveRubricLevel } from "../../objective/model/objective";

export type ClassGoalTarget = { classId: string; semesterId: string };

export type ClassGoalSource = {
  type: "COLLECTION" | "COURSE";
  setId: string;
  collectionId: string | null;
  courseId: string | null;
  objectiveKey: string;
  /** 내용을 복사한 시점의 지표 세트 revision. */
  revision: number;
};

export type ClassGoal = {
  goalKey: string;
  sequence: number;
  title: string;
  description: string;
  levels: 2 | 3 | 4 | 5;
  rubric: ObjectiveRubricLevel[];
  weight: number;
  lessonIds: string[];
  /** 직접 추가한 목표는 null. */
  source: ClassGoalSource | null;
};

export type ClassGoalPlanStatus = "DRAFT" | "CONFIRMED";

export type ClassGoalPlan = ClassGoalTarget & {
  id: string;
  courseId: string;
  status: ClassGoalPlanStatus;
  version: number;
  intro: string;
  goals: ClassGoal[];
  /** 아직 확정하지 않았으면 0. 확정 뒤 수정해도 마지막 확정본을 가리킨다. */
  confirmedRevision: number;
  confirmedAt: string | null;
  confirmedByName: string | null;
  updatedByName: string | null;
  updatedAt: string | null;
};

export type ClassGoalConfirmationSummary = {
  revision: number;
  goalCount: number;
  confirmedByName: string;
  confirmedAt: string;
};

export type ClassGoalCandidates = CourseObjectiveSources;

/** 후보에서 고른 목표는 출처만, 직접 추가한 목표는 내용을 보낸다. 서버가 내용과 revision을 복사한다. */
export type ClassGoalInput =
  | { goalKey?: string; source: { setId: string; objectiveKey: string } }
  | {
    goalKey?: string;
    source?: undefined;
    title: string;
    description: string;
    rubric: { level: number; label: string; descriptor: string }[];
    weight?: number;
  };

export type ClassGoalPlanInput = ClassGoalTarget & {
  /** 처음 저장할 때는 null. */
  version: number | null;
  intro: string;
  goals: ClassGoalInput[];
};
