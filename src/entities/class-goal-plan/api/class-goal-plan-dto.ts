import {
  asArray, asEnum, asId, asNonNegativeInteger, asNullableString, asRecord, asString, WireContractError,
} from "../../../shared/api/wire-contract";
import { parseSources } from "../../objective/api/objective-dto";
import type {
  ClassGoal, ClassGoalCandidates, ClassGoalConfirmationSummary, ClassGoalPlan, ClassGoalSource, ClassGoalTarget,
} from "../model/class-goal-plan";

const id = (value: unknown, path: string) => String(asId(value, path));
const nullableId = (value: unknown, path: string) => value === null ? null : id(value, path);

function parseSource(raw: unknown, path: string): ClassGoalSource | null {
  if (raw === null) return null;
  const data = asRecord(raw, path);
  const type = asEnum(data.type, ["COLLECTION", "COURSE"] as const, `${path}.type`);
  const collectionId = nullableId(data.collectionId, `${path}.collectionId`);
  const courseId = nullableId(data.courseId, `${path}.courseId`);
  if ((type === "COLLECTION") !== Boolean(collectionId) || (type === "COURSE") !== Boolean(courseId)) {
    throw new WireContractError(path, "owner matching source type");
  }
  return {
    type, collectionId, courseId, setId: id(data.setId, `${path}.setId`),
    objectiveKey: asString(data.objectiveKey, `${path}.objectiveKey`), revision: asId(data.revision, `${path}.revision`),
  };
}

function parseGoal(raw: unknown, index: number): ClassGoal {
  const path = `goals[${index}]`;
  const goal = asRecord(raw, path);
  const levels = goal.levels;
  if (levels !== 2 && levels !== 3 && levels !== 4 && levels !== 5) throw new WireContractError(path, "2..5 levels");
  const rubric = asArray(goal.rubric, `${path}.rubric`).map((value, i) => {
    const row = asRecord(value, `${path}.rubric[${i}]`);
    if (row.level !== i + 1) throw new WireContractError(path, "levels numbered from 1");
    return { level: i + 1, label: asString(row.label, "label"), descriptor: asString(row.descriptor, "descriptor") };
  });
  if (rubric.length !== levels) throw new WireContractError(path, "rubric length matching levels");
  if (typeof goal.weight !== "number" || !(goal.weight >= 0.01 && goal.weight <= 100)) throw new WireContractError(path, "weight 0.01..100");
  if (goal.sequence !== index + 1) throw new WireContractError(path, "sequence in array order");
  const source = parseSource(goal.source, `${path}.source`);
  const lessonIds = asArray(goal.lessonIds, `${path}.lessonIds`).map(value => id(value, "lessonId"));
  if (!source && lessonIds.length) throw new WireContractError(path, "no lessons for a custom goal");
  return {
    goalKey: asString(goal.goalKey, `${path}.goalKey`), sequence: index + 1, title: asString(goal.title, `${path}.title`),
    description: asString(goal.description, `${path}.description`), levels, rubric, weight: goal.weight, lessonIds, source,
  };
}

export function parsePlan(raw: unknown, target: ClassGoalTarget): ClassGoalPlan {
  const data = asRecord(raw);
  const classId = id(data.classId, "classId");
  const semesterId = id(data.semesterId, "semesterId");
  if (classId !== target.classId || semesterId !== target.semesterId) throw new WireContractError("classId", "requested class and semester");
  const confirmedRevision = asNonNegativeInteger(data.confirmedRevision, "confirmedRevision");
  const status = asEnum(data.status, ["DRAFT", "CONFIRMED"] as const, "status");
  if (status === "CONFIRMED" && !confirmedRevision) throw new WireContractError("status", "confirmed revision");
  return {
    id: id(data.id, "id"), classId, semesterId, courseId: id(data.courseId, "courseId"), status,
    version: asNonNegativeInteger(data.version, "version"), intro: asString(data.intro, "intro"),
    goals: asArray(data.goals, "goals").map(parseGoal), confirmedRevision,
    confirmedAt: asNullableString(data.confirmedAt, "confirmedAt"),
    confirmedByName: asNullableString(data.confirmedByName, "confirmedByName"),
    updatedByName: asNullableString(data.updatedByName ?? null, "updatedByName"),
    updatedAt: asNullableString(data.updatedAt ?? null, "updatedAt"),
  };
}

export function parseCandidates(raw: unknown): ClassGoalCandidates {
  const data = asRecord(raw);
  return parseSources(data, id(data.courseId, "courseId"));
}

export function parseConfirmations(raw: unknown): ClassGoalConfirmationSummary[] {
  return asArray(raw, "confirmations").map((value, i) => {
    const row = asRecord(value, `confirmations[${i}]`);
    return {
      revision: asId(row.revision, "revision"), goalCount: asId(row.goalCount, "goalCount"),
      confirmedByName: asString(row.confirmedByName, "confirmedByName"), confirmedAt: asString(row.confirmedAt, "confirmedAt"),
    };
  });
}
