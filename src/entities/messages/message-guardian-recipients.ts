/**
 * Who receives a student-selection message (#19). Messages always go to guardians: the primary guardian by default,
 * or every registered guardian of each selected student. Both are expressed with the existing STUDENT recipients
 * (`studentId` + optional `guardianRelationId`), so the server contract does not change. CLASS, ABSENT_STUDENTS and
 * ALL targets are resolved by the server to primary guardians only.
 */
import type { MessageRecipientInput } from "./message-models";

export type GuardianScope = "primary" | "all";
export type StudentGuardianRelation = { relationId: string; label: string; primary: boolean };

/** The server accepts at most this many recipients in one campaign. */
export const MAX_MESSAGE_RECIPIENTS = 500;

export const recipientScopeLabels: Record<GuardianScope, string> = { primary: "대표 보호자", all: "등록된 보호자 모두에게" };
export const PRIMARY_ONLY_NOTICE = "받는 사람: 각 학생의 대표 보호자";

export type GuardianRecipientPlan = { recipients: MessageRecipientInput[]; guardianCount: number; studentCount: number; missingStudentCount: number };

/** Primary scope: one recipient per student with a registered primary guardian; the server resolves the relation. */
export function primaryGuardianPlan(students: { id: string; primaryGuardian: string | null }[]): GuardianRecipientPlan {
  const reachable = students.filter(student => student.primaryGuardian !== null);
  return { recipients: reachable.map(student => ({ studentId: student.id, guardianRelationId: null })), guardianCount: reachable.length, studentCount: reachable.length, missingStudentCount: students.length - reachable.length };
}

/** All scope: one recipient per registered guardian relation. Students without any guardian are left out and counted. */
export function allGuardiansPlan(studentIds: string[], relations: ReadonlyMap<string, StudentGuardianRelation[]>): GuardianRecipientPlan {
  const recipients = studentIds.flatMap(studentId => (relations.get(studentId) ?? []).map(relation => ({ studentId, guardianRelationId: relation.relationId })));
  const studentCount = studentIds.filter(studentId => (relations.get(studentId) ?? []).length > 0).length;
  return { recipients, guardianCount: recipients.length, studentCount, missingStudentCount: studentIds.length - studentCount };
}
