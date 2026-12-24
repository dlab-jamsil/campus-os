import { isApiError } from "../../shared/api/api-error";
import { parseApiErrorDto } from "../../shared/api/wire-contract";

/** 학기 피드백 본문 작성·문자 발송은 3단계 리포트로 통합되어 서버가 410 FEEDBACK_SMS_RETIRED로 거절한다(백엔드 #542). */
export class FeedbackSmsRetiredError extends Error {
  constructor() {
    super("학기 피드백 문자는 학기별 리포트로 바뀌었어요. 학기 피드백 메뉴의 포털 리포트 탭에서 리포트를 공개한 뒤 리포트 안내 탭에서 보호자에게 알려 주세요.");
    this.name = "FeedbackSmsRetiredError";
  }
}

export function isFeedbackSmsRetired(cause: unknown) {
  if (!isApiError(cause)) return false;
  if (cause.status === 410) return true;
  try { return parseApiErrorDto(cause.details).code === "FEEDBACK_SMS_RETIRED"; } catch { return false; }
}
