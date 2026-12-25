import { expect, test } from "@playwright/test";
import { noticeReportBadge } from "../../src/entities/portal-report/notice-labels";
import type { ReportNoticeRow } from "../../src/entities/portal-report/notice-models";
import { reportStatusBadge, reportStatusLabels, reportStatusOrder, reportStatusTones } from "../../src/entities/portal-report/report-status";

test("리포트 상태 이름과 색은 한 표로 고정한다", () => {
  expect(reportStatusLabels).toEqual({ NOT_STARTED: "작성 전", DRAFT: "작성 중", SUBMITTED: "검토 요청됨", CHANGES_REQUESTED: "반려됨", REVIEWED: "검토 완료", PUBLISHED: "공개됨" });
  // 빨강(action)은 반려에만 쓰고 검토 요청은 진행 중이다.
  expect(reportStatusTones).toEqual({ NOT_STARTED: "warn", DRAFT: "progress", SUBMITTED: "progress", CHANGES_REQUESTED: "action", REVIEWED: "done", PUBLISHED: "done" });
  expect(Object.values(reportStatusTones).filter(tone => tone === "action")).toHaveLength(1);
  expect([...reportStatusOrder].sort()).toEqual(Object.keys(reportStatusLabels).sort());
  expect(reportStatusBadge(null)).toEqual({ status: "작성 전", tone: "warn" });
  expect(reportStatusBadge("CHANGES_REQUESTED")).toEqual({ status: "반려됨", tone: "action" });
});

test("리포트 안내 탭은 같은 표를 쓰고 공개본이 있으면 공개됨으로 보여 준다", () => {
  const row = (status: ReportNoticeRow["status"], published: boolean) => ({ status, published }) as ReportNoticeRow;
  expect(noticeReportBadge(row("NOT_STARTED", false))).toEqual({ status: "작성 전", tone: "warn" });
  expect(noticeReportBadge(row("SUBMITTED", false))).toEqual({ status: "검토 요청됨", tone: "progress" });
  expect(noticeReportBadge(row("CHANGES_REQUESTED", false))).toEqual({ status: "반려됨", tone: "action" });
  expect(noticeReportBadge(row("DRAFT", true))).toEqual({ status: "공개됨", tone: "done" });
});
