import type { ReactNode } from "react";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import type { GuardianRelationInput, StudentProfileInput } from "../../entities/student/api/student-directory-repository";

export type StudentEditControl = {
  /** 현재 학습 위치(읽기 전용). 위치는 커리큘럼 학생 배치에서만 바꾼다. */
  position: ReactNode;
  classes: { id: string; name: string }[];
  onAddClass: (input: { studentId: string; classId: string; effectiveDate: string; idempotencyKey: string }) => Promise<void>;
  onReload: () => void;
};
export const profileDraft = (student: StudentDetail): StudentProfileInput => ({
  id: student.id, name: student.name, birthDate: student.birthDate, schoolName: student.schoolName,
  grade: student.grade, paymentPhone: student.paymentPhone, phone: student.phone, email: student.email, address: student.address, memo: student.memo,
});
export const guardianDraft = (student: StudentDetail): GuardianRelationInput[] => student.guardians.map(guardian => ({
  guardianId: guardian.guardianId, name: guardian.name, phone: guardian.phone, contactMemo: guardian.contactMemo,
  relationship: ({ mother: "MOTHER", father: "FATHER", grandmother: "GRANDMOTHER", grandfather: "GRANDFATHER", sibling: "SIBLING", other: "OTHER" } as const)[guardian.relationship], primary: guardian.primary,
}));
export const relationshipOptions = [ ["MOTHER", "모"], ["FATHER", "부"], ["GRANDMOTHER", "조모"], ["GRANDFATHER", "조부"], ["SIBLING", "형제자매"], ["OTHER", "기타"] ] as const;
