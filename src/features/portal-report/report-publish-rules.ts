import type { PortalReport } from "../../entities/portal-report/models";

/** Why publishing is not possible right now, or "" when it is. Both editors use the same rules as the server. */
export function publishBlockReason(report: Pick<PortalReport, "status" | "reviewRequired"> | null, options: { dirty: boolean; periodPending?: boolean; maskedLabels?: string[] }) {
  if (!report) return "저장한 뒤 공개할 수 있어요.";
  if (options.dirty) return "저장한 뒤 공개할 수 있어요.";
  if (options.maskedLabels?.length) return `${options.maskedLabels.join(", ")}에 [다른 학생] 같은 가림 표시가 남아 있어요. 고쳐서 저장한 뒤 공개할 수 있어요.`;
  if (options.periodPending) return "집계 기간을 바꿨어요. 자동 제안값을 다시 계산하거나 원래 기간으로 되돌린 뒤 공개할 수 있어요.";
  if (report.status === "CHANGES_REQUESTED") return "반려된 리포트는 내용을 고쳐 저장한 뒤 공개할 수 있어요.";
  if (report.reviewRequired && report.status !== "REVIEWED" && report.status !== "PUBLISHED") return "이 유형은 관리자 검토를 마친 뒤 공개할 수 있어요.";
  if (report.status === "PUBLISHED") return "지금 내용이 공개되어 있어요.";
  return "";
}
