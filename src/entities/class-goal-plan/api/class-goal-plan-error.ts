import { isApiError } from "../../../shared/api/api-error";

const messages = new Map(Object.entries({
  AUTHENTICATED_ACCOUNT_REQUIRED: "다시 로그인해 주세요.",
  CLASS_GOAL_PLAN_FORBIDDEN: "학기 학습 목표는 담당 선생님과 관리자만 정할 수 있어요.",
  CLASS_GOAL_CLASS_NOT_FOUND: "담당 수업이 아니거나 찾을 수 없는 수업이에요. 학기 학습 목표는 담당 선생님과 관리자만 정할 수 있어요.",
  CLASS_GOAL_PLAN_VERSION_CONFLICT: "다른 변경이 먼저 저장됐어요. 입력한 내용은 이 화면에 남아 있어요.",
  CLASS_GOAL_KEY_DUPLICATE: "같은 목표가 두 번 들어갔어요.",
  CLASS_GOAL_SOURCE_DUPLICATE: "같은 지표를 두 번 골랐어요.",
  CLASS_GOAL_SOURCE_CONTENT_NOT_ALLOWED: "지표에서 고른 목표의 문구는 바꿀 수 없어요. 직접 추가로 만들어 주세요.",
  CLASS_GOAL_CONTENT_REQUIRED: "직접 추가한 목표에는 제목과 채점 단계가 필요해요.",
  OBJECTIVE_RUBRIC_LEVEL_INVALID: "채점 단계는 1부터 차례대로 입력해 주세요.",
  CLASS_GOAL_SOURCE_NOT_FOUND: "더 이상 고를 수 없는 지표예요. 목록에서 빼고 다시 골라 주세요.",
  CLASS_GOAL_KEY_UNKNOWN: "목록이 바뀌었어요. 최신 내용을 불러와 다시 정해 주세요.",
  CLASS_GOAL_SOURCE_CHANGED: "이미 고른 목표의 출처는 바꿀 수 없어요. 빼고 새로 추가해 주세요.",
  CLASS_GOAL_PLAN_EMPTY: "목표를 하나 이상 넣은 뒤 확정해 주세요.",
  CLASS_GOAL_PASS_LEVEL_EXCEEDS_LEVELS: "리포트 양식의 도달 기준보다 채점 단계가 적은 목표가 있어요. 단계가 더 많은 목표로 바꿔 주세요.",
}));

export type ClassGoalErrorKind = "forbidden" | "conflict" | "input" | "other";

/** 서버 메시지는 `goals[1].levels: ...`처럼 경로로 시작한다. 화면은 경로의 목표 번호로 행을 표시한다. */
export function classGoalPlanError(cause: unknown) {
  const { status, details } = isApiError(cause) ? cause : { status: undefined, details: null };
  const data = details && typeof details === "object" ? details as Record<string, unknown> : {};
  const code = typeof data.code === "string" ? data.code : "";
  const fields = data.fieldErrors && typeof data.fieldErrors === "object" ? Object.keys(data.fieldErrors) : [];
  if (typeof data.message === "string") fields.push(data.message.split(":")[0]);
  const goalIndexes = [...new Set(fields.map(field => /^goals\[(\d+)\]/.exec(field)?.[1]).filter(Boolean).map(Number))];
  const introInvalid = fields.includes("intro");
  const kind: ClassGoalErrorKind = status === 403 || (status === 404 && code === "CLASS_GOAL_CLASS_NOT_FOUND") ? "forbidden"
    : status === 409 ? "conflict" : status === 400 || status === 422 ? "input" : "other";
  const fallback = status === 403 ? "CLASS_GOAL_PLAN_FORBIDDEN" : status === 401 ? "AUTHENTICATED_ACCOUNT_REQUIRED" : status === 409 ? "CLASS_GOAL_PLAN_VERSION_CONFLICT" : "";
  const message = messages.get(code) ?? messages.get(fallback)
    ?? (kind === "input" ? "입력 내용을 확인해 주세요." : cause instanceof Error && cause.message ? cause.message : "학기 학습 목표를 처리하지 못했어요. 다시 시도해 주세요.");
  return { code, status, kind, message, goalIndexes, introInvalid };
}
