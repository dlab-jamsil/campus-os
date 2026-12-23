import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 읽기 패널과 편집 위치, 출결 segmented control`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "토요일", exact: true }).click();
    if (viewport.width === 390) await page.getByRole("button", { name: "학기·보기 설정" }).click();
    await page.getByRole("button", { name: "강의실별", exact: true }).click();
    if (viewport.width === 390) await page.keyboard.press("Escape");
    const board = page.getByRole("region", { name: "토요일 강의실별 시간표" });
    const card = board.getByRole("group", { name: "토요 파이썬 수업", exact: true }).getByRole("button").filter({ hasText: "토요 파이썬" });
    await card.focus();
    await card.press("Enter");
    const panel = page.getByRole("complementary", { name: "학기 수업 패널" });
    await expect(panel.getByRole("heading", { name: "토요 파이썬" })).toBeFocused();
    await expect(panel.getByText("LAB 1", { exact: true })).toBeVisible();
    const editButton = panel.getByRole("button", { name: "학기 수업 편집", exact: true });
    const editBox = (await editButton.boundingBox())!;
    const sessionBox = (await panel.getByRole("region", { name: "회차 변경 및 보강 등록" }).boundingBox())!;
    expect(sessionBox.y - editBox.y - editBox.height).toBeGreaterThanOrEqual(12);
    const before = (await panel.boundingBox())!;
    await page.screenshot({ path: info.outputPath("schedule-read.png"), fullPage: true });
    await editButton.click();
    await expect(panel.getByLabel("반 이름")).toBeFocused();
    const after = (await panel.boundingBox())!;
    expect(after.x).toBe(before.x);
    expect(after.width).toBe(before.width);
    await panel.getByLabel("반 이름").fill("토요일 파이썬 창의적 문제 해결과 프로젝트 심화 수업");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.screenshot({ path: info.outputPath("schedule-edit.png"), fullPage: true });
    await panel.getByLabel("반 이름").press("Escape");
    await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "닫기" }).click();
    await panel.getByRole("button", { name: "닫기", exact: true }).click();
    await expect(card).toBeFocused();
    await expect(card).toBeInViewport();
    await page.goto("/attendance");
    await page.getByLabel("샘플학생01 선택", { exact: true }).check();
    const status = page.getByRole("group", { name: "샘플학생01 출결 상태" });
    const buttons = await status.getByRole("button").all();
    for (let i = 0; i < buttons.length - 1; i++) {
      const a = (await buttons[i].boundingBox())!;
      const b = (await buttons[i + 1].boundingBox())!;
      expect(Math.abs(a.x + a.width - b.x)).toBeLessThanOrEqual(1);
      expect(a.y).toBe(b.y);
      expect(a.height).toBeGreaterThanOrEqual(viewport.width <= 760 ? 44 : 40);
    }
    await expect(page.getByRole("region", { name: "선택한 학생 출결 변경" })).toContainText("자동 되돌리기는 지원하지 않습니다");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.screenshot({ path: info.outputPath("attendance-selected.png"), fullPage: true });
  });
}

for (const failure of [409, "network"] as const) {
  test(`일괄 저장 ${failure} 실패 안내와 선택 해제 정책을 적용한다`, async ({ page }) => {
    await page.route("**/api/v1/attendance/batch", route => failure === "network"
      ? route.abort("failed") : route.fulfill({ status: failure, json: { message: "충돌" } }));
    await page.goto("/attendance");
    await loginAs(page, "관리자");
    const selected = page.getByLabel("샘플학생01 선택", { exact: true });
    await selected.check();
    await page.getByRole("region", { name: "선택한 학생 출결 변경" }).getByRole("button", { name: "출석", exact: true }).click();
    await expect(page.getByRole("alert").filter({ has: page.getByRole("button", { name: "최신 명단 불러오기" }) })).toContainText(failure === 409 ? "출결 정보가 바뀌었습니다" : "저장 결과를 확인하지 못했습니다");
    if (failure === 409) await expect(selected).not.toBeChecked();
    else await expect(selected).toBeChecked();
    await page.getByRole("button", { name: "최신 명단 불러오기" }).click();
    if (failure === 409) await expect(selected).not.toBeChecked();
    else await expect(selected).toBeChecked();
    await expect(page.getByRole("group", { name: "샘플학생01 출결 상태" }).getByRole("button", { name: "미도착", exact: true })).toHaveAttribute("aria-pressed", "true");
  });
}

for (const width of [1280, 390]) {
  test(`${width}px 수업 카드에서 새 창 없이 학생 배정과 제외 취소`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "토요일", exact: true }).click();
    const card = page.locator('[data-class-id="46007"]');
    await expect(card.getByRole("button", { name: "수업 수정" })).toHaveCount(0);
    await card.getByRole("button").filter({ hasText: "토요 파이썬" }).click();
    const panel = page.getByRole("complementary", { name: "학기 수업 패널" });
    await panel.getByRole("button", { name: "학생 관리" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await panel.getByRole("button", { name: /샘플학생01 수업에서 제외/ }).click();
    await panel.getByRole("button", { name: "취소" }).click();
    await panel.getByRole("button", { name: "학생 추가" }).click();
    await panel.getByRole("button", { name: /이동학생/ }).click();
    await expect(panel.getByText("이 수업으로 이동")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath("assignment.png") });
    await panel.getByRole("button", { name: "수업 정보로 돌아가기" }).click();
    await expect(panel.getByRole("button", { name: "학기 수업 편집" })).toBeVisible();
  });
}
