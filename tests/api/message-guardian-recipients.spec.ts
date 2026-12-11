import { expect, test } from "@playwright/test";
import { allGuardiansPlan, primaryGuardianPlan, type StudentGuardianRelation } from "../../src/entities/messages/message-guardian-recipients";

const relation = (relationId: string, primary: boolean): StudentGuardianRelation => ({ relationId, label: primary ? "어머니" : "아버지", primary });

test("대표 보호자 범위는 학생마다 관계 id 없이 한 명을 보내고 대표 보호자가 없는 학생은 제외해 센다", () => {
  const plan = primaryGuardianPlan([{ id: "1", primaryGuardian: "어머니" }, { id: "2", primaryGuardian: null }, { id: "3", primaryGuardian: "아버지" }]);
  expect(plan.recipients).toEqual([{ studentId: "1", guardianRelationId: null }, { studentId: "3", guardianRelationId: null }]);
  expect(plan).toMatchObject({ guardianCount: 2, studentCount: 2, missingStudentCount: 1 });
});

test("등록된 보호자 모두 범위는 관계마다 수신자를 만들고 실제 보호자 수를 센다", () => {
  const relations = new Map([["1", [relation("11", true), relation("12", false)]], ["2", []], ["3", [relation("31", true)]]]);
  const plan = allGuardiansPlan(["1", "2", "3"], relations);
  expect(plan.recipients).toEqual([{ studentId: "1", guardianRelationId: "11" }, { studentId: "1", guardianRelationId: "12" }, { studentId: "3", guardianRelationId: "31" }]);
  expect(plan).toMatchObject({ guardianCount: 3, studentCount: 2, missingStudentCount: 1 });
});
