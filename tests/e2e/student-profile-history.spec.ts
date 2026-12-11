import { expect, loginAs, test } from "./support/core-flow-fixture";
import { lifecycleEnrollment, lifecyclePeriod, lifecycleSnapshot } from "./support/student-lifecycle-fixture";

test("재원 이력은 합류·반 이동·종료 경계와 휴원·복귀를 날짜순으로 펼친다", async ({ page }) => {
  await page.route("**/api/v1/students/4/lifecycle", route => route.fulfill({ json: {
    ...lifecycleSnapshot(),
    enrollments: [{ ...lifecycleEnrollment, effectiveTo: "2026-11-07" }, { ...lifecycleEnrollment, enrollmentId: 52, className: "토요 심화", sourceEnrollmentId: 51, effectiveFrom: "2026-11-07" }],
    periods: [{ ...lifecyclePeriod, state: "COMPLETED", startDate: "2026-09-01", endDate: "2026-10-01" }],
    history: Array.from({ length: 9 }, (_, i) => ({ id: 90 + i, periodId: 70, action: i === 8 ? "RETURNED" : "STARTED", effectiveDate: i === 8 ? "2026-10-01" : `2026-09-0${i + 1}`, occurredAt: "2026-10-01T00:00:00Z", actorAccountId: null, failureCode: null })),
  } }));
  await page.goto("/students?student=4&view=profile&tab=portfolio"); await loginAs(page, "Young 강사");
  const history = page.getByRole("region", { name: "재원 이력", exact: true });
  await expect(history.getByRole("listitem")).toHaveCount(8);
  await expect(history).toContainText("토요 파이썬 → 토요 심화");
  await expect(history).toContainText("이 날짜 전까지 수강");
  await history.getByRole("button", { name: "전체 이력 12건 보기" }).click();
  await expect(history.getByRole("listitem")).toHaveCount(12);
  await expect(history).toContainText("수강 등록 · 합류");
  await expect(history).toContainText("휴원 복귀");
  await history.getByRole("button", { name: "최근 이력만 보기" }).click();
  await expect(history.getByRole("listitem")).toHaveCount(8);
});

test("재원 이력 조회 실패는 다른 탭에서도 재시도할 수 있다", async ({ page }) => {
  let failed = true;
  await page.route("**/api/v1/students/4/lifecycle", route => failed ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: lifecycleSnapshot() }));
  await page.goto("/students?student=4&view=profile&tab=attendance"); await loginAs(page, "관리자");
  const history = page.getByRole("region", { name: "재원 이력", exact: true });
  await expect(history.getByRole("alert")).toBeVisible();
  failed = false;
  await history.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(history).toContainText("2026-08-24");
  await expect(history).toContainText("수강 등록 · 합류");
});
