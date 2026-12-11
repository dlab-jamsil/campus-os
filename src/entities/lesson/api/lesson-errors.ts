import { ApiError } from "../../../shared/api/api-error";

const messages: Record<string, string> = {
  LESSON_QUESTION_NOT_READY: "아직 준비 중인 문제입니다. 다른 문제를 풀어 주세요.",
  LESSON_UPLOAD_NOT_COMPLETED: "이미지 연결을 복구할 수 없습니다. 원본 파일을 다시 추가해 주세요. 다른 작성 내용은 보관됩니다.",
  LESSON_VERSION_CONFLICT: "다른 곳에서 교안이 수정되었습니다. 작성 내용은 보관되어 있으니 최신 교안과 비교한 뒤 다시 저장해 주세요.",
};
const contentErrors = new Set(["CONTENT_BLOCKS_INVALID", "GRADING_RULES_INVALID", "LESSON_QUESTION_INVALID", "LESSON_QUESTIONS_INVALID", "LESSON_MEDIA_INVALID", "LESSON_ATTACHMENT_INVALID", "LESSON_UNIT_INVALID"]);
const validationMessages = new Set([
  "객관식에만 선택지를 지정할 수 있습니다.",
  "문제 내용은 10,000자 이내의 문자열이어야 합니다.",
  "문제 유형을 선택해 주세요.",
  "문제 이미지는 같은 페이지의 학생 공개 이미지 자료를 선택해 주세요.",
  "문제 이미지는 이미지 정보 객체여야 합니다.",
  "문제 이미지에 허용되지 않은 속성이 있습니다.",
  "문제 이미지의 업로드 번호가 올바르지 않습니다.",
  "문제의 진행률 설정이 올바르지 않습니다.",
  "보기 이미지는 객관식 선택지 수에 맞춰 지정해 주세요.",
  "본문 미디어는 같은 페이지에 업로드한 이미지·영상 자료를 선택해 주세요.",
  "선택지는 1,000자 이내의 문자열이어야 합니다.",
  "선택지는 최대 10개입니다.",
  "이미지 설명은 100,000자 이하의 문자열이어야 합니다.",
  "이미지 크기는 20~100 사이의 정수여야 합니다.",
  "정답 규칙 형식이 올바르지 않습니다.",
  "정답 규칙에 연결된 문제를 확인해 주세요.",
  "채점 규칙 항목은 객체여야 합니다.",
  "채점 규칙에 허용되지 않은 속성이 있습니다.",
  "테스트 기대 출력은 100,000자 이하여야 합니다.",
  "테스트 입력은 10,000자 이하여야 합니다.",
  "표 내용은 100,000자 이하여야 합니다.",
  "표는 1~100행과 머리글 설정이 필요합니다.",
  "표는 1~20열이어야 합니다.",
  "표의 셀은 5,000자 이하여야 합니다.",
  "표의 열 수를 맞춰 주세요.",
  "허용 정답은 최대 20개이며 대소문자 설정이 필요합니다.",
  "허용 정답이 올바르지 않습니다.",
  "허용되지 않은 정답 설정입니다.",
  "이미지 자르기 영역이 원본 범위를 벗어났습니다.",
  "페이지 ID를 확인해 주세요.",
  "페이지 순서 변경은 챕터 저장을 사용해 주세요."
]);
/** Display only approved lesson validation messages; unknown server details stay private. */
export function rethrowLessonError(cause: unknown): never {
  if (!(cause instanceof ApiError) || !cause.details || typeof cause.details !== "object") throw cause;
  const details = cause.details as Record<string, unknown>;
  const code = typeof details.code === "string" ? details.code : "";
  let message = Object.prototype.hasOwnProperty.call(messages, code) ? messages[code] : undefined;
  if (!message && contentErrors.has(code) && cause.status === 400 && typeof details.message === "string" && validationMessages.has(details.message)) message = details.message;
  if (!message) throw cause;
  throw new ApiError({ kind: cause.kind, status: cause.status, requestId: cause.requestId, details: cause.details, cause, message });
}
