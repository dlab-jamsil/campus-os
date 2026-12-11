// 학원은 보호자 성함을 보통 받지 않는다. 화면에는 실제 이름 → 관계 → "보호자" 순서로 하나만 보여 준다.
export const GUARDIAN_FALLBACK_LABEL = "보호자";

const relationshipLabels: Record<string, string> = {
  MOTHER: "어머니", FATHER: "아버지", GRANDMOTHER: "할머니", GRANDFATHER: "할아버지", SIBLING: "형제자매",
  모: "어머니", 부: "아버지", 조모: "할머니", 조부: "할아버지",
  어머니: "어머니", 아버지: "아버지", 할머니: "할머니", 할아버지: "할아버지", 형제자매: "형제자매",
};

// 이관 데이터의 "대표보호자(이름 미확인)", 화면 기본값 "이름 미등록"은 이름이 없는 것으로 본다.
// 서버가 같은 규칙으로 만든 호칭("어머니", "보호자")도 이름이 아니다(BE #428 문자 수신자).
const placeholderPattern = /이름\s*(미확인|미등록)|^\s*(대표\s*)?보호자\s*$/;
const relationshipWords = new Set(["어머니", "아버지", "할머니", "할아버지", "형제자매"]);

export const isGuardianNamePlaceholder = (name: string | null | undefined) => !name?.trim() || placeholderPattern.test(name) || relationshipWords.has(name.trim());

// 표시용 실제 이름. 비었거나 자리표시 값이면 null이다.
export const guardianRealName = (name: string | null | undefined) => isGuardianNamePlaceholder(name) ? null : name!.trim();

export const guardianRelationshipDisplay = (relationship: string | null | undefined) => {
  const key = relationship?.trim();
  return key ? relationshipLabels[key.toUpperCase()] ?? relationshipLabels[key] ?? null : null;
};

export type GuardianDisplayInput = { name?: string | null; relationship?: string | null };

export const guardianDisplayName = ({ name, relationship }: GuardianDisplayInput) =>
  guardianRealName(name) ?? guardianRelationshipDisplay(relationship) ?? GUARDIAN_FALLBACK_LABEL;

// "김서연 보호자", "김서연 어머니", 실제 이름이 있으면 "김서연 보호자 박지영"처럼 학생과의 관계가 읽히게 붙인다.
// 학생 이름이 없는 기록(삭제된 학생, 이름 스냅샷이 없던 발송)은 학생 자리를 대체 문구로 채운다.
export const STUDENT_FALLBACK_LABEL = "학생 정보 없음";
export const studentGuardianLabel = (studentName: string | null | undefined, guardian: GuardianDisplayInput) => {
  const role = guardianRelationshipDisplay(guardian.relationship) ?? GUARDIAN_FALLBACK_LABEL;
  const name = guardianRealName(guardian.name);
  const student = studentName?.trim() || STUDENT_FALLBACK_LABEL;
  return name ? `${student} ${role} ${name}` : `${student} ${role}`;
};
