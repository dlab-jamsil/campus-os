import { isApiError } from "../../../shared/api/api-error";

const messages = new Map(Object.entries({
  AUTHENTICATED_ACCOUNT_REQUIRED: "다시 로그인해 주세요.",
  OBJECTIVE_KEY_DUPLICATE: "같은 평가지표가 두 번 들어갔어요.",
  OBJECTIVE_RUBRIC_LEVEL_INVALID: "채점 단계는 1부터 차례대로 입력해 주세요.",
  OBJECTIVE_LESSON_DUPLICATE: "지표에 같은 챕터가 두 번 연결돼 있어요. 관리자에게 문의해 주세요.",
  OBJECTIVE_FORBIDDEN: "평가지표를 사용할 권한이 없어요.",
  OBJECTIVE_MATERIALS_EDIT_REQUIRED: "교안 편집 권한이 필요해요.",
  OBJECTIVE_SCHEDULE_EDIT_REQUIRED: "시간표 편집 권한이 필요해요.",
  LESSON_COLLECTION_NOT_FOUND: "교안을 찾을 수 없어요.",
  COURSE_NOT_FOUND: "과정을 찾을 수 없어요.",
  OBJECTIVE_REVISION_NOT_FOUND: "저장 이력을 찾을 수 없어요.",
  OBJECTIVE_SET_VERSION_CONFLICT: "다른 변경이 먼저 저장됐어요. 최신 내용과 비교한 뒤 다시 저장해 주세요.",
  OBJECTIVE_LESSON_NOT_IN_COLLECTION: "지표에 연결된 챕터가 교안에 없어요. 관리자에게 문의해 주세요.",
  OBJECTIVE_LESSON_NOT_ALLOWED: "과정 평가지표에는 챕터를 연결할 수 없어요.",
  OBJECTIVE_KEY_RETIRED: "삭제한 평가지표예요. 새 지표로 추가해 주세요.",
  PAGE_INVALID: "이력 페이지 범위를 확인해 주세요.",
}));

export function objectiveError(cause: unknown) {
  const { status, details } = isApiError(cause) ? cause : { status: undefined, details: null };
  const data = details && typeof details === "object" ? details as Record<string, unknown> : {};
  const code = typeof data.code === "string" ? data.code : "";
  const fields = data.fieldErrors && typeof data.fieldErrors === "object" ? Object.keys(data.fieldErrors) : [];
  if (typeof data.message === "string") fields.push(data.message.split(":")[0]);
  const paths = [...new Set(fields.filter(field => /^items\[\d+\](?:\.\w+(?:\[\d+\])?)*$/.test(field)))];
  const conflict = status === 409 || code === "OBJECTIVE_SET_VERSION_CONFLICT";
  const fallback = status === 403 ? "OBJECTIVE_FORBIDDEN" : status === 401 ? "AUTHENTICATED_ACCOUNT_REQUIRED" : "";
  const message = messages.get(conflict ? "OBJECTIVE_SET_VERSION_CONFLICT" : code) ?? messages.get(fallback)
    ?? (status === 400 || status === 422 ? "평가지표 입력 내용을 확인해 주세요." : "평가지표를 처리하지 못했어요. 다시 시도해 주세요.");
  return { code, status, message, paths, conflict };
}
