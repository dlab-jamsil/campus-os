import { guardianDraft, profileDraft } from "./student-edit-model";
import type { SendStudentChange } from "../../entities/student/api/student-grid-repository";
import type { StudentDirectoryItem } from "../../entities/student/api/student-directory-mapper";
import type { StudentOnboardingInput } from "../../entities/student/api/student-directory-repository";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";

export const grades = ["초1", "초2", "초3", "초4", "초5", "초6", "중1", "중2", "중3", "고1", "고2", "고3"];
export const blank = () => ({
  name: "", schoolName: "", grade: "", phone: "", email: "", memo: "", paymentPhone: "", guardian: "",
  classId: "", firstClassDate: getKoreaDateTimeParts().date, initialStageId: "", birthDate: "",
  relationship: "MOTHER", contactMemo: "", additional: "", additionalRelationship: "FATHER", additionalMemo: "", status: "ACTIVE",
});
export type Cells = ReturnType<typeof blank>;
export const editFields = ["name", "schoolName", "grade", "guardian", "paymentPhone", "phone", "email", "memo"] as const;
export const createFields = ["name", "grade", "guardian", "classId", "firstClassDate", "relationship", "contactMemo", "paymentPhone", "schoolName", "birthDate", "status", "initialStageId", "additional", "additionalRelationship", "additionalMemo", "memo"] as const;
export const headings: Record<keyof Cells, string> = {
  name: "학생명", schoolName: "학교", grade: "학년", guardian: "대표 보호자 연락처", paymentPhone: "결제 연락처",
  phone: "학생 연락처", email: "학생 이메일", memo: "비고", classId: "최초 반", firstClassDate: "첫 수업일", birthDate: "생년월일",
  relationship: "대표 관계", contactMemo: "대표 연락 메모", initialStageId: "초기 단계", status: "등록 상태",
  additional: "추가 보호자 연락처", additionalRelationship: "추가 관계", additionalMemo: "추가 연락 메모",
};
export const fromStudent = (student: StudentDirectoryItem): Cells => ({
  ...blank(), name: student.name, schoolName: student.schoolName ?? "", grade: student.grade === "학년 미등록" ? "" : student.grade,
  guardian: student.primaryGuardian?.phone === "연락처 미등록" ? "" : student.primaryGuardian?.phone ?? "", phone: student.phone ?? "", email: student.email ?? "",
  paymentPhone: student.paymentPhone ?? "", memo: student.memo ?? "",
});
const phone = (value: string) => /^01[016789]-?\d{3,4}-?\d{4}$/.test(value.trim());
export function validate(row: Cells, before?: Cells) {
  if (!row.name.trim()) return "학생명을 입력하세요.";
  if (!before && (!row.grade || !row.classId || row.firstClassDate < getKoreaDateTimeParts().date)) return "학년, 최초 반과 첫 수업일을 확인하세요.";
  if (row.guardian !== before?.guardian && !phone(row.guardian)) return "대표 보호자 연락처를 확인하세요.";
  if ((row.additional || row.additionalMemo) && !phone(row.additional)) return "추가 보호자 연락처를 확인하세요.";
  if (row.paymentPhone !== before?.paymentPhone && row.paymentPhone && !phone(row.paymentPhone)) return "결제 연락처를 확인하세요.";
  if (row.phone !== before?.phone && row.phone && !phone(row.phone)) return "학생 연락처를 확인하세요.";
  if (row.email !== before?.email && row.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.email)) return "학생 이메일을 확인하세요.";
  return "";
}
export function onboarding(row: Cells): StudentOnboardingInput {
  const guardians = [{ phone: row.guardian, relationship: row.relationship, memo: row.contactMemo }];
  if (row.additional) guardians.push({ phone: row.additional, relationship: row.additionalRelationship, memo: row.additionalMemo });
  return {
    name: row.name.trim(), schoolName: row.schoolName.trim() || null, grade: row.grade, paymentPhone: row.paymentPhone.trim() || null,
    address: null, phone: null, email: null, memo: row.memo.trim() || null, status: row.status === "ACTIVE" ? "ACTIVE" : "WAITING",
    birthDate: (row.birthDate || null) as StudentOnboardingInput["birthDate"], classId: row.classId,
    firstClassDate: row.firstClassDate, initialStageId: row.initialStageId || null,
    guardians: guardians.map((g, i) => ({ name: null, primary: i === 0, phone: g.phone.trim(), contactMemo: g.memo.trim() || null,
      relationship: g.relationship as StudentOnboardingInput["guardians"][number]["relationship"] })),
  };
}

export async function saveChanges(before: Cells, row: Cells, student: StudentDirectoryItem, send: SendStudentChange, profileSaved: () => void) {
  const latest = await send({ kind: "load", id: student.id });
  if (!latest || typeof latest !== "object") throw new Error("학생 정보를 확인할 수 없습니다.");
  const profile = profileDraft(latest);
  const guardians = guardianDraft(latest);
  let profileChanged = false;
  const guardianChanged = before.guardian !== row.guardian;
  const changed = () => new Error("다른 곳에서 정보가 바뀌었습니다. 목록을 다시 확인하세요.");
  if (guardianChanged) {
    const guardian = guardians.find(item => item.primary);
    if (!guardian || guardian.guardianId !== student.primaryGuardian?.guardianId || (guardian.phone ?? "") !== before.guardian) throw changed();
    guardian.phone = row.guardian.trim();
  }
  for (const key of editFields) {
    if (key === "guardian" || row[key] === before[key]) continue;
    if ((profile[key] ?? "") !== before[key]) throw changed();
    if (key === "name") profile.name = row.name.trim();
    else if (key === "paymentPhone") profile.paymentPhone = row.paymentPhone.trim();
    else profile[key] = row[key].trim() || null;
    profileChanged = true;
  }
  if (profileChanged) {
    await send({ kind: "profile", profile });
    profileSaved();
  }
  if (guardianChanged) await send({ kind: "guardians", id: student.id, guardians });
}
