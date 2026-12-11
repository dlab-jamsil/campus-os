import { expect, test } from "@playwright/test";
import { emptyTargetConditions, initialTargetSelection, matchTargetStudents, selectedTargetIds, setMatchAll, summarizeTargetConditions, targetConditionOptions, toggleTargetStudent, type MessageTargetStudent } from "../../src/entities/messages/message-target-filter";

const student = (id: string, grade: string, classIds: string[], instructorIds: string[]): MessageTargetStudent => ({
  id, name: `예시${id}`, grade, primaryGuardian: "어머니",
  classes: classIds.map(classId => ({ id: classId, label: `반${classId}` })),
  instructors: instructorIds.map(instructorId => ({ id: instructorId, label: `강사${instructorId}` })),
});
const roster = [student("1", "중1", ["a"], ["t1"]), student("2", "중2", ["b"], ["t2"]), student("3", "초6", ["a", "b"], ["t1", "t2"]), student("4", "중1", ["c"], [])];

test("같은 종류는 OR, 다른 종류는 AND로 학생을 고른다", () => {
  expect(matchTargetStudents(roster, emptyTargetConditions).map(item => item.id)).toEqual(["1", "2", "3", "4"]);
  expect(matchTargetStudents(roster, { classIds: ["a", "c"], grades: [], instructorIds: [] }).map(item => item.id)).toEqual(["1", "3", "4"]);
  expect(matchTargetStudents(roster, { classIds: ["a", "c"], grades: ["중1"], instructorIds: [] }).map(item => item.id)).toEqual(["1", "4"]);
  expect(matchTargetStudents(roster, { classIds: ["a", "c"], grades: ["중1"], instructorIds: ["t1"] }).map(item => item.id)).toEqual(["1"]);
});

test("조건이 있으면 모두 선택이 기본이고 제외·해제·개별 선택이 선택을 바꾼다", () => {
  const conditions = { classIds: ["a"], grades: [], instructorIds: [] };
  const matched = matchTargetStudents(roster, conditions);
  expect(selectedTargetIds(matched, emptyTargetConditions, initialTargetSelection)).toEqual([]);
  expect(selectedTargetIds(matched, conditions, initialTargetSelection)).toEqual(["1", "3"]);
  const excluded = toggleTargetStudent(initialTargetSelection, conditions, "3");
  expect(selectedTargetIds(matched, conditions, excluded)).toEqual(["1"]);
  const cleared = setMatchAll(false);
  expect(selectedTargetIds(matched, conditions, cleared)).toEqual([]);
  expect(selectedTargetIds(matched, conditions, toggleTargetStudent(cleared, conditions, "3"))).toEqual(["3"]);
  // Picking without conditions is individual selection, kept when a condition is added later.
  const picked = toggleTargetStudent(initialTargetSelection, emptyTargetConditions, "1");
  expect(picked.matchAll).toBe(false);
  expect(selectedTargetIds(matched, conditions, picked)).toEqual(["1"]);
});

test("확인 요약은 고른 순서와 무관하게 선택지 순서로 쓰고 제외 수를 붙인다", () => {
  const options = targetConditionOptions(roster);
  expect(options.grades).toEqual(["초6", "중1", "중2"]);
  expect(summarizeTargetConditions({ classIds: ["b", "a"], grades: ["중2", "중1"], instructorIds: ["t1"] }, options, 3)).toBe("반a·반b / 중1·중2 / 강사t1 선생님 담당 / 3명 제외");
  expect(summarizeTargetConditions(emptyTargetConditions, options, 0)).toBe("개별 선택");
});
