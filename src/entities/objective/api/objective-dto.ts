import {
  asArray, asBoolean, asId, asNonNegativeInteger, asNullableString, asRecord, asString, WireContractError,
} from "../../../shared/api/wire-contract";
import type {
  CourseObjectiveSources, ObjectiveItem, ObjectiveOwner, ObjectiveRevision, ObjectiveRevisionPage, ObjectiveSet,
} from "../model/objective";

const id = (value: unknown, path: string) => String(asId(value, path));

function parseItem(raw: unknown, index: number): ObjectiveItem {
  const path = `items[${index}]`;
  const item = asRecord(raw, path);
  const levels = item.levels;
  if (levels !== 2 && levels !== 3 && levels !== 4 && levels !== 5) throw new WireContractError(path, "2..5 levels");
  const rubric = asArray(item.rubric, path).map((value, i) => {
    const row = asRecord(value, path);
    if (row.level !== i + 1) throw new WireContractError(path, "levels numbered from 1");
    return { level: i + 1, label: asString(row.label, "label"), descriptor: asString(row.descriptor, "descriptor") };
  });
  if (rubric.length !== levels) throw new WireContractError(path, "rubric length matching levels");
  if (typeof item.weight !== "number" || !(item.weight >= 0.01 && item.weight <= 100)) throw new WireContractError(path, "weight 0.01..100");
  return {
    objectiveKey: asString(item.objectiveKey, "objectiveKey"), title: asString(item.title, "title"),
    sequence: asId(item.sequence, "sequence"), description: asString(item.description, "description"),
    levels, rubric, weight: item.weight, lessonIds: asArray(item.lessonIds, "lessonIds").map(value => id(value, "lessonId")),
  };
}

function snapshot(data: Record<string, unknown>, owner: ObjectiveOwner) {
  const collectionId = data.collectionId === null ? null : id(data.collectionId, "collectionId");
  const courseId = data.courseId === null ? null : id(data.courseId, "courseId");
  if (data.ownerType !== owner.ownerType || courseId !== owner.courseId || collectionId !== owner.collectionId) {
    throw new WireContractError("owner", "requested objective owner");
  }
  const items = asArray(data.items, "items").map(parseItem);
  if (courseId && items.some(item => item.lessonIds.length)) throw new WireContractError("lessonIds", "empty for course");
  return { ...owner, revision: asNonNegativeInteger(data.revision, "revision"), items };
}

export function parseSet(raw: unknown, owner: ObjectiveOwner): ObjectiveSet {
  const data = asRecord(raw);
  const result = snapshot(data, owner);
  if (!result.revision && (data.id !== null || data.version !== null || result.items.length)) {
    throw new WireContractError("revision", "empty initial set");
  }
  return {
    ...result, id: result.revision ? id(data.id, "id") : null,
    version: result.revision ? asNonNegativeInteger(data.version, "version") : null,
    updatedByName: asNullableString(data.updatedByName, "updatedByName"), updatedAt: asNullableString(data.updatedAt, "updatedAt"),
  };
}

const change = (data: Record<string, unknown>) => ({
  changedByName: asString(data.changedByName, "changedByName"), changedAt: asString(data.changedAt, "changedAt"),
});

export function parseRevision(raw: unknown, owner: ObjectiveOwner, revision: number): ObjectiveRevision {
  const data = asRecord(raw);
  if (data.revision !== revision) throw new WireContractError("revision", "requested revision");
  return { ...snapshot(data, owner), ...change(data), setId: id(data.setId, "setId") };
}

export function parseHistory(raw: unknown): ObjectiveRevisionPage {
  const data = asRecord(raw);
  return {
    page: asNonNegativeInteger(data.page, "page"), size: asId(data.size, "size"),
    totalElements: asNonNegativeInteger(data.totalElements, "totalElements"),
    content: asArray(data.content, "content").map(value => {
      const row = asRecord(value);
      return { ...change(row), revision: asId(row.revision, "revision"), itemCount: asNonNegativeInteger(row.itemCount, "itemCount") };
    }),
  };
}

export function parseSources(raw: unknown, courseId: string): CourseObjectiveSources {
  const data = asRecord(raw);
  if (id(data.courseId, "courseId") !== courseId) throw new WireContractError("courseId", "requested course");
  return {
    courseId, course: parseSet(data.course, { ownerType: "COURSE", courseId, collectionId: null }),
    collections: asArray(data.collections, "collections").map(value => {
      const row = asRecord(value);
      const collectionId = id(row.collectionId, "collectionId");
      return {
        collectionId, title: asString(row.title, "title"), published: asBoolean(row.published, "published"),
        sequence: asId(row.sequence, "sequence"), set: parseSet(row.set, { ownerType: "COLLECTION", collectionId, courseId: null }),
      };
    }),
  };
}
