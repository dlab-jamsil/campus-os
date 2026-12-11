import { ApiError, isApiError } from "../../../shared/api/api-error";

const historyLabels: Record<string, string> = {
  enrollments: "수강", attendances: "출결", class_sessions: "진행한 수업",
  academic_classes: "반", campus_settings: "기본 학기 설정", consultation_leads: "상담 대상",
  consultation_notes: "상담 메모", consultation_contacts: "상담 연락", consultation_privacy_audits: "상담 개인정보 열람·변경",
  student_conversion: "학생 전환", message_campaigns: "문자 발송", message_deliveries: "문자 발송",
  student_certifications: "자격증 취득", assessment_assignments: "평가 배정", assessment_attempts: "평가 응시",
  lesson_unit_progress: "학습 진도", lesson_unit_submissions: "코드 제출", lesson_question_answers: "문항 답변",
  lesson_unit_visits: "학습 방문", lesson_tutoring_sessions: "학습 상담", classroom_works: "교실 작품", portfolio_works: "포트폴리오 작품",
  classroom_purchases: "교실 구매", classroom_profiles: "교실 활동", curriculum_course_bindings: "커리큘럼 과정 연결", curriculum_contest_bindings: "커리큘럼 대회 연결",
  student_external_accounts: "외부 계정", student_external_account_changes: "외부 계정 변경",
};

/** Only allowlisted labels are displayed; API details are untrusted. */
export function deletionError(cause: unknown): unknown {
  if (!isApiError(cause) || cause.status !== 409 || !cause.details || typeof cause.details !== "object") return cause;
  const details = cause.details as Record<string, unknown>;
  if (details.code !== "DELETE_HISTORY_EXISTS") return cause;
  const labels = Array.isArray(details.blockingHistory)
    ? [...new Set(details.blockingHistory.filter((value): value is string => typeof value === "string").map((value) => historyLabels[value] ?? "연결된 이력"))] : [];
  return new ApiError({ kind: cause.kind, status: cause.status, requestId: cause.requestId, details: cause.details, cause,
    message: `${labels.length ? labels.join(", ") : "연결된 이력"} 때문에 완전 삭제할 수 없습니다. 사용 안 함으로 바꾸기를 이용해 주세요. 상태 변경이 없는 항목은 그대로 보존해 주세요.` });
}
