import { expect, loginAs, test } from "./support/core-flow-fixture";

const other = { enrollmentId: 900, enrollmentVersion: 3, classId: 46008, className: "화요반", dayOfWeek: "TUESDAY", startTime: "16:00:00" };
const source = { ...other, enrollmentId: 901, classId: 46010, className: "토요 기초반", dayOfWeek: "SATURDAY", timeConflict: true };
const content = [
  { studentId: 5, name: "학생샘플", activeEnrollments: [{ ...other, timeConflict: false }, source] },
  { studentId: 6, name: "이전응답", activeEnrollments: [other] },
  { studentId: 7, name: "여러수업", activeEnrollments: [{ ...other, timeConflict: true }, source] },
].map(item => ({ ...item, grade: "초6", timeConflict: true }));

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-21T17:00:00Z"));
  await page.route("**/academic/classes/46007/enrollment-candidates?**", route =>
    route.fulfill({ json: { content, page: 0, size: 12, totalElements: content.length, totalPages: 1 } }));
});

for (const width of [390, 768, 1280]) {
  test("겹친 수강만 확인 후 한 번 이동 " + width, async ({ page }) => {
    const writes: unknown[] = [];
    await page.route(/\/academic\/classes\/46007\/(enrollment-transfers|enrollments|enrollment-removals)$/, async route => {
      writes.push([route.request().url().split("/").pop(), route.request().postDataJSON()]);
      await route.fulfill({ json: { items: [{ source: {}, target: {} }] } });
    });
    const today: unknown[] = [];
    await page.route("**/academic/classes/46007/sessions/46009/students/5", async route => {
      today.push(route.request().postDataJSON());
      await route.fulfill({ status: 204 });
    });
    await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    await page.getByRole("tab", { name: "오늘 수업" }).click();
    const card = page.getByRole("group", { name: "토요 파이썬 수업", exact: true });
    await card.getByRole("button", { name: "학생 명단 편집" }).click();
    await card.getByRole("button", { name: "학생 추가" }).click();
    const option = card.getByRole("option", { name: /학생샘플/ });
    await expect(option).toContainText("시간 겹침");
    await option.click();
    await expect(page.getByText(/기존 정규 수강은 그대로/)).toBeVisible();
    await page.getByRole("button", { name: "오늘만 추가", exact: true }).click();
    await expect.poll(() => today).toEqual([{ included: true }]);
    await card.getByRole("button", { name: "정규 수강", exact: true }).click();
    await card.getByRole("button", { name: "학생 추가" }).click();
    await option.click();
    await expect(page.getByText(/학생샘플.*토요 기초반.*토요 파이썬/)).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("button", { name: "취소", exact: true })).toBeFocused();
    await page.getByRole("button", { name: "취소", exact: true }).last().click();
    expect(writes).toHaveLength(0);
    const input = card.getByRole("combobox");
    await input.press("ArrowDown");
    await input.press("Enter");
    await page.getByRole("button", { name: "정규 수강 이동" }).click();
    await expect.poll(() => writes).toEqual([["enrollment-transfers", expect.objectContaining({ source: { enrollmentId: 901, sourceVersion: 3 } })]]);
  });
}

test("학생 배정에서 구버전과 여러 수업 충돌은 차단", async ({ page }) => {
  await page.route("**/academic/classes/46007/enrollment-transfers", route => route.fulfill({ status: 409, json: { message: "명단 변경" } }));
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.getByRole("button", { name: "학생 배정", exact: true }).click();
  await page.getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  const drawer = page.getByRole("region", { name: "시간표 학생 배정" });
  await drawer.getByRole("button", { name: "학생 추가" }).click();
  await expect(drawer.getByRole("button", { name: /이전응답/ })).toBeDisabled();
  await expect(drawer.getByRole("button", { name: /여러수업/ })).toBeDisabled();
  await drawer.getByRole("button", { name: /학생샘플/ }).click();
  await expect(page.getByRole("button", { name: "정규 수강 이동" })).toBeVisible();
  await page.getByRole("button", { name: "정규 수강 이동" }).click();
  await expect(drawer.getByText(/최신 명단을 다시/)).toBeVisible();
  await expect(drawer.getByRole("button", { name: /학생샘플/ })).toBeEnabled();
});

test("오늘 명단에서 정규 이동 충돌 후 새 수강을 다시 확인한다", async ({ page }) => {
  const writes: unknown[] = [];
  const updated = { ...source, enrollmentId: 902, enrollmentVersion: 4, className: "변경된 토요반" };
  await page.route("**/academic/classes/46007/enrollment-candidates?**", route => {
    if (!writes.length) return route.fallback();
    const items = [{ ...content[0], activeEnrollments: [updated] }];
    return route.fulfill({ json: { content: items, page: 0, size: 12, totalElements: 1, totalPages: 1 } });
  });
  await page.route("**/academic/classes/46007/enrollment-transfers", route => {
    writes.push(route.request().postDataJSON().source);
    return writes.length === 1
      ? route.fulfill({ status: 409, json: { message: "명단 변경" } })
      : route.fulfill({ json: { items: [{ source: {}, target: {} }] } });
  });
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "오늘 수업" }).click();
  const card = page.getByRole("group", { name: "토요 파이썬 수업", exact: true });
  await card.getByRole("button", { name: "학생 명단 편집" }).click();
  await card.getByRole("button", { name: "정규 수강", exact: true }).click();
  await card.getByRole("button", { name: "학생 추가" }).click();
  const input = card.getByRole("combobox");
  await input.fill("학생샘");
  const candidate = card.getByRole("option", { name: /학생샘플/ });
  await expect(candidate).toContainText("토요 기초반");
  await input.press("ArrowDown");
  await input.press("Enter");
  const confirm = page.getByRole("button", { name: "정규 수강 이동" });
  await confirm.click();
  await expect(candidate).toContainText("변경된 토요반");
  await expect(input).toHaveValue("학생샘");
  await expect(candidate).toHaveAttribute("aria-selected", "false");
  await expect(confirm).toHaveCount(0);
  await candidate.click();
  await expect(page.getByRole("dialog")).toContainText("변경된 토요반");
  expect(writes).toEqual([{ enrollmentId: 901, sourceVersion: 3 }]);
  await confirm.click();
  await expect.poll(() => writes).toEqual([{ enrollmentId: 901, sourceVersion: 3 }, { enrollmentId: 902, sourceVersion: 4 }]);
});
