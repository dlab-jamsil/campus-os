import type { Lesson, LessonUnit } from "../../models";
import { isApiError } from "../../../shared/api/api-error";
import { parseLessonDto } from "./lesson-material-dto";
import { mapLesson } from "./lesson-material-mapper";
import { lessonBody, saveLessonPage, saveLessonRecord, unitBody, type LessonRequester } from "./lesson-material-repository";

export type SaveLessonDraft = { base: Lesson; lesson: Lesson; unitId?: string };
const signature = (value: unknown): string => JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
const same = (a: unknown, b: unknown) => signature(a) === signature(b);
export const sameLessonUnit = (a: LessonUnit | undefined, b: LessonUnit | undefined) => a && b ? same(unitBody(a), unitBody(b)) : a === b;

/** Compare the actual write contract, allowing only server-generated identities. */
function matchesSaved(expected: Lesson, actual: Lesson) {
  const wanted = lessonBody(expected); const saved = lessonBody(actual);
  saved.units = saved.units.map((unit, index) => {
    const source = wanted.units[index];
    return { ...unit, ...(!source?.id ? { id: undefined } : {}), attachments: unit.attachments.map((attachment, i) => ({
      ...attachment, ...(!source?.attachments[i]?.id ? { id: undefined } : {}),
    })) };
  });
  return same(wanted, saved);
}

/** Rebase only disjoint edits. An overlapping page or order change remains a conflict. */
function rebase(base: Lesson, draft: Lesson, latest: Lesson): Lesson | null {
  const original = lessonBody(base); const wanted = lessonBody(draft); const remote = lessonBody(latest);
  const { units: _a, ...originalMeta } = original;
  const { units: _b, ...wantedMeta } = wanted;
  const { units: _c, ...remoteMeta } = remote;
  // Chapter-wide settings are one write boundary, pages are independent boundaries.
  if (!same(originalMeta, remoteMeta) && !same(wantedMeta, originalMeta) && !same(wantedMeta, remoteMeta)) return null;
  const structure = (lesson: Lesson) => lesson.units?.map(unit => [unit.id, unit.sequence]);
  if (!same(structure(base), structure(latest))) return null;
  const units = draft.units?.map(unit => {
    const before = base.units?.find(item => item.id === unit.id);
    const after = latest.units?.find(item => item.id === unit.id);
    if (!before || !after) return unit;
    if (same(unitBody(before), unitBody(unit))) return after;
    if (same(unitBody(before), unitBody(after)) || same(unitBody(unit), unitBody(after))) return unit;
    return null;
  });
  // A local deletion must not silently remove a remotely edited page.
  if (base.units?.some(unit => !draft.units?.some(item => item.id === unit.id)
    && !same(unitBody(unit), unitBody(latest.units!.find(item => item.id === unit.id)!)))) return null;
  if (units?.some(unit => unit === null)) return null;
  return { ...(same(wantedMeta, originalMeta) ? latest : draft), version: latest.version, units: units as Lesson["units"] };
}

export async function loadSavedLesson(requester: LessonRequester, lessonId: string): Promise<Lesson> {
  const id = Number(lessonId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("교안 식별자가 올바르지 않습니다.");
  return mapLesson(parseLessonDto((await requester.request(`/v1/lessons/${id}`)).data));
}

export async function saveLessonDraft(requester: LessonRequester, { base, lesson, unitId }: SaveLessonDraft): Promise<Lesson> {
  const write = (value: Lesson) => unitId ? saveLessonPage(requester, value, unitId) : saveLessonRecord(requester, value);
  try { return await write(lesson); }
  catch (cause) {
    if (!isApiError(cause) || cause.status !== 409 || (cause.details as { code?: string } | undefined)?.code !== "LESSON_VERSION_CONFLICT") throw cause;
    const latest = await loadSavedLesson(requester, lesson.id);
    // A previous response can be lost even though the database committed the save.
    if (matchesSaved(lesson, latest)) return latest;
    const merged = rebase(base, lesson, latest);
    if (!merged) throw cause;
    return await write(merged); // One guarded retry; a second conflict is surfaced.
  }
}
