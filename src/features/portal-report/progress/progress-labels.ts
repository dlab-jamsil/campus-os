import type { ReportOverviewStatus } from "../../../entities/portal-report/notice-models";
import type { StatusTone } from "../../../shared/ui/StatusBadge";

export const progressStatuses: readonly ReportOverviewStatus[] = ["NOT_STARTED", "DRAFT", "CHANGES_REQUESTED", "SUBMITTED", "REVIEWED", "PUBLISHED"];
/** Red only where the writer must act (rejected); waiting for review is in progress, not an error. */
export const progressTones: Record<ReportOverviewStatus, StatusTone> = { NOT_STARTED: "warn", DRAFT: "progress", SUBMITTED: "progress", CHANGES_REQUESTED: "action", REVIEWED: "done", PUBLISHED: "done" };
export const progressDate = (value: string) => new Date(`${value}T00:00:00+09:00`).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" });
export const progressInstant = (value: string) => new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
