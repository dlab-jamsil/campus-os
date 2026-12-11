/**
 * Condition-based message targets (#15). Conditions only narrow the student roster on the client; the send request
 * still uses the existing STUDENT target with explicit studentIds, so the server contract and its scope checks stay.
 */
export type MessageTargetOption = { id: string; label: string };

export type MessageTargetStudent = {
  id: string;
  name: string;
  grade: string;
  /** Primary guardian's relationship to the student (e.g. 어머니), or null when no primary guardian is registered. */
  primaryGuardian: string | null;
  classes: MessageTargetOption[];
  instructors: MessageTargetOption[];
};

export type MessageTargetConditions = { classIds: string[]; grades: string[]; instructorIds: string[] };

export const emptyTargetConditions: MessageTargetConditions = { classIds: [], grades: [], instructorIds: [] };

export const hasTargetConditions = (conditions: MessageTargetConditions) =>
  conditions.classIds.length > 0 || conditions.grades.length > 0 || conditions.instructorIds.length > 0;

/** Same kind is OR, different kinds are AND. No condition matches every student in the roster. */
export function matchTargetStudents(students: MessageTargetStudent[], conditions: MessageTargetConditions) {
  const classIds = new Set(conditions.classIds);
  const grades = new Set(conditions.grades);
  const instructorIds = new Set(conditions.instructorIds);
  return students.filter(student =>
    (classIds.size === 0 || student.classes.some(item => classIds.has(item.id)))
    && (grades.size === 0 || grades.has(student.grade))
    && (instructorIds.size === 0 || student.instructors.some(item => instructorIds.has(item.id))));
}

const gradeOrder = (grade: string) => {
  const stage = ["초", "중", "고"].indexOf(grade.charAt(0));
  const year = Number.parseInt(grade.slice(1), 10);
  return stage < 0 || Number.isNaN(year) ? Number.MAX_SAFE_INTEGER : stage * 10 + year;
};

const uniqueOptions = (items: MessageTargetOption[]) =>
  [...new Map(items.map(item => [item.id, item])).values()].sort((a, b) => a.label.localeCompare(b.label, "ko"));

/** Choices offered for each condition, derived from the roster the signed-in user is allowed to read. */
export function targetConditionOptions(students: MessageTargetStudent[]) {
  return {
    classes: uniqueOptions(students.flatMap(student => student.classes)),
    grades: [...new Set(students.map(student => student.grade))].sort((a, b) => gradeOrder(a) - gradeOrder(b) || a.localeCompare(b, "ko")),
    instructors: uniqueOptions(students.flatMap(student => student.instructors)),
  };
}

export type TargetSelection = { matchAll: boolean; excluded: ReadonlySet<string>; picked: ReadonlySet<string> };

export const initialTargetSelection: TargetSelection = { matchAll: true, excluded: new Set(), picked: new Set() };

/**
 * With conditions and "select all matching" on, every matching student is selected except explicit exclusions.
 * Otherwise only individually picked students that still match are selected.
 */
export function selectedTargetIds(matched: MessageTargetStudent[], conditions: MessageTargetConditions, selection: TargetSelection) {
  const allMode = selection.matchAll && hasTargetConditions(conditions);
  return matched.filter(student => allMode ? !selection.excluded.has(student.id) : selection.picked.has(student.id)).map(student => student.id);
}

export function toggleTargetStudent(selection: TargetSelection, conditions: MessageTargetConditions, studentId: string): TargetSelection {
  if (selection.matchAll && hasTargetConditions(conditions)) {
    const excluded = new Set(selection.excluded);
    if (excluded.has(studentId)) excluded.delete(studentId); else excluded.add(studentId);
    return { ...selection, excluded };
  }
  const picked = new Set(selection.picked);
  if (picked.has(studentId)) picked.delete(studentId); else picked.add(studentId);
  return { matchAll: false, excluded: new Set(), picked };
}

export function setMatchAll(matchAll: boolean): TargetSelection {
  return { matchAll, excluded: new Set(), picked: new Set() };
}

/** Labels in the same order the choices are offered, regardless of click order. */
const joinLabels = (ids: string[], options: MessageTargetOption[]) => options.filter(option => ids.includes(option.id)).map(option => option.label).join("·");

/** Short summary for the send confirmation, e.g. "중1·중2 / 김OO 선생님 담당 / 3명 제외". */
export function summarizeTargetConditions(conditions: MessageTargetConditions, options: ReturnType<typeof targetConditionOptions>, excludedCount: number) {
  const parts = [
    conditions.classIds.length ? joinLabels(conditions.classIds, options.classes) : "",
    conditions.grades.length ? options.grades.filter(grade => conditions.grades.includes(grade)).join("·") : "",
    conditions.instructorIds.length ? `${joinLabels(conditions.instructorIds, options.instructors)} 선생님 담당` : "",
    excludedCount > 0 ? `${excludedCount}명 제외` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" / ") : "개별 선택";
}
