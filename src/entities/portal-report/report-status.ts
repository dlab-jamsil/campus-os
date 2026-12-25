import type { StatusTone } from "../../shared/ui/StatusBadge";
import type { ReportOverviewStatus } from "./notice-models";

/**
 * 리포트 작성 상태의 이름과 색. 작성 현황·작성기·리포트 안내·강사 홈·학생 상세가 모두 이 표를 쓴다.
 * 빨강은 작성자가 고쳐야 하는 반려에만 쓰고, 검토 요청은 진행 중으로 본다.
 */
export const reportStatusLabels: Record<ReportOverviewStatus, string> = {
  NOT_STARTED: "작성 전", DRAFT: "작성 중", SUBMITTED: "검토 요청됨", CHANGES_REQUESTED: "반려됨", REVIEWED: "검토 완료", PUBLISHED: "공개됨",
};
export const reportStatusTones: Record<ReportOverviewStatus, StatusTone> = {
  NOT_STARTED: "warn", DRAFT: "progress", SUBMITTED: "progress", CHANGES_REQUESTED: "action", REVIEWED: "done", PUBLISHED: "done",
};
/** 작성 현황 칩 순서: 손댈 일이 남은 상태부터. */
export const reportStatusOrder: readonly ReportOverviewStatus[] = ["NOT_STARTED", "DRAFT", "CHANGES_REQUESTED", "SUBMITTED", "REVIEWED", "PUBLISHED"];

/** 작성본이 없으면(null) `작성 전`이다. */
export const reportStatusBadge = (status: ReportOverviewStatus | null | undefined) => {
  const key = status ?? "NOT_STARTED";
  return { status: reportStatusLabels[key], tone: reportStatusTones[key] };
};
