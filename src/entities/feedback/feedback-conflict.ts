import type { TermFeedback } from "./api/feedback-mapper";

export class FeedbackVersionConflictError extends Error {
  constructor(readonly latest: TermFeedback | null) {
    super("다른 사용자가 먼저 수정했습니다. 최신 서버 내용을 확인한 뒤 다시 저장해 주세요.");
    this.name = "FeedbackVersionConflictError";
  }
}
