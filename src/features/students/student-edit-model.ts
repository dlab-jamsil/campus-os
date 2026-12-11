import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import type { GuardianRelationInput, StudentProfileInput } from "../../entities/student/api/student-directory-repository";

export type StudentEditControl = {
  stages: { id: string; label: string }[];
  currentStageId: string;
  canUpdateStage: boolean;
  stageLoading: boolean;
  stageError: Error | null;
  classes: { id: string; name: string }[];
  onUpdateStage: (stageId: string) => Promise<void>;
  onAddClass: (input: { studentId: string; classId: string; effectiveDate: string; idempotencyKey: string }) => Promise<void>;
  onReload: () => void;
};
export const profileDraft = (student: StudentDetail): StudentProfileInput => ({
  id: student.id, name: student.name, birthDate: student.birthDate, schoolName: student.schoolName,
  grade: student.grade, phone: student.phone, email: student.email, address: student.address, memo: student.memo,
});
export const guardianDraft = (student: StudentDetail): GuardianRelationInput[] => student.guardians.map(guardian => ({
  guardianId: guardian.guardianId, name: guardian.name, phone: guardian.phone, contactMemo: guardian.contactMemo,
  relationship: ({ mother: "MOTHER", father: "FATHER", grandmother: "GRANDMOTHER", grandfather: "GRANDFATHER", sibling: "SIBLING", other: "OTHER" } as const)[guardian.relationship], primary: guardian.primary,
}));
export const relationshipOptions = [ ["MOTHER", "모"], ["FATHER", "부"], ["GRANDMOTHER", "조모"], ["GRANDFATHER", "조부"], ["SIBLING", "형제자매"], ["OTHER", "기타"] ] as const;
