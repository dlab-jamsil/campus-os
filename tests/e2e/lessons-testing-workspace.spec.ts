import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const width of [1280, 768, 390]) test(`${width}px 교안 표 검색과 진단 읽기·편집이 실제 목록을 유지한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
  await page.goto("/lessons"); await loginAs(page, "관리자");
  // 교안 목록은 교안 한 줄씩입니다. 챕터 행은 교안을 열어야 보입니다.
  const table = page.getByRole("table", { name: "교안 목록", exact: true });
  await expect(table).toBeVisible();
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(/1챕터 · \d+쪽/);
  await expect(table.getByRole("button", { name: "객체지향: class와 object" })).toHaveCount(0);
  if (width > 720) {
    const cells = await rows.first().locator("th:visible, td:visible").all();
    const boxes = await Promise.all(cells.map(cell => cell.boundingBox()));
    expect(Math.max(...boxes.map(box => box!.y)) - Math.min(...boxes.map(box => box!.y))).toBeLessThan(1);
  }
  if (process.env.CAPTURE_REVIEW) await page.screenshot({ path: `docs/reviews/541-lessons-testing/lessons-${width}.png`, fullPage: true });
  await page.getByRole("searchbox", { name: "교안 검색", exact: true }).fill("없는교안검색어");
  await expect(page.getByTestId("lesson-library")).toContainText("조건에 맞는 교안이 없습니다.");
  await expect(page.getByRole("table")).toHaveCount(0);
  await page.getByRole("searchbox", { name: "교안 검색", exact: true }).fill("파이썬");
  await expect(rows).toHaveCount(1);
  await table.getByRole("button", { name: "파이썬 기초 학습 순서", exact: true }).click();
  await expect(page).toHaveURL(/collection=601/);
  await expect(page.getByRole("region", { name: "챕터 목차" })).toBeVisible();

  await page.goto("/testing");
  const selected = page.getByRole("button", { name: /Python 기초 진단/ }).filter({ has: page.getByText("Python 기초 진단", { exact: true }) });
  await selected.click();
  const read = page.getByRole("region", { name: "진단 테스트 읽기" });
  await expect(read).toBeVisible();
  await expect(read).toContainText("대상 단계");
  await expect(read).toContainText("0% 이상");
  await expect(selected).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("textbox", { name: "테스트명", exact: true })).toHaveCount(0);
  const list = selected.locator("xpath=../..");
  const listBox = (await list.boundingBox())!;
  const readBox = (await read.boundingBox())!;
  if (width === 1280) {
    expect(Math.abs(listBox.y - readBox.y)).toBeLessThan(1);
    expect(readBox.x).toBeGreaterThanOrEqual(listBox.x + listBox.width + 19);
  } else expect(readBox.y).toBeGreaterThanOrEqual(listBox.y + listBox.height + 19);
  if (process.env.CAPTURE_REVIEW) await page.screenshot({ path: `docs/reviews/541-lessons-testing/testing-read-${width}.png`, fullPage: true });
  await read.getByRole("button", { name: "편집", exact: true }).click();
  const edit = page.getByRole("region", { name: "진단 테스트 편집" });
  await expect(edit).toBeVisible();
  await expect(selected).toBeVisible();
  const editBox = (await edit.boundingBox())!;
  expect(Math.abs(editBox.x - readBox.x)).toBeLessThan(1);
  expect(Math.abs(editBox.width - readBox.width)).toBeLessThan(1);
  if (process.env.CAPTURE_REVIEW) { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `docs/reviews/541-lessons-testing/testing-edit-${width}.png`, fullPage: true }); }
  await page.getByRole("textbox", { name: "테스트명", exact: true }).fill("저장한 진단 이름");
  await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect(page.getByText("진단 테스트 초안을 저장했습니다.")).toBeVisible();
  await page.getByRole("button", { name: "읽기로 돌아가기", exact: true }).click();
  await expect(read.getByRole("heading", { name: "저장한 진단 이름" })).toBeVisible();
  await expect(page.getByRole("button", { name: /저장한 진단 이름/ })).toHaveAttribute("aria-current", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const status of [503, 403]) test(`진단 저장 ${status} 실패에도 입력을 보존하고 목록 전환을 확인한다`, async ({ page }) => {
  await page.goto("/testing"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: /Python 기초 진단/ }).filter({ has: page.getByText("Python 기초 진단", { exact: true }) }).click();
  await page.getByRole("button", { name: "편집", exact: true }).click();
  await page.getByRole("textbox", { name: "테스트명", exact: true }).fill("보존할 변경 내용");
  await page.route("**/api/v1/assessments/1001/draft", route => route.fulfill({ status, json: { message: status === 403 ? "저장 권한이 없습니다." : "일시적으로 저장할 수 없습니다." } }));
  await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "테스트명", exact: true })).toHaveValue("보존할 변경 내용");
  await expect(page.getByText("진단 테스트 초안을 저장했습니다.")).toHaveCount(0);
  await page.getByRole("button", { name: /Python 기초 진단/ }).filter({ has: page.getByText("Python 기초 진단", { exact: true }) }).click();
  const confirm = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "계속 작성" }).click();
  await expect(page.getByRole("textbox", { name: "테스트명", exact: true })).toHaveValue("보존할 변경 내용");
});

test("학생은 교안 관리 표와 진단 편집을 볼 수 없다", async ({ page }) => {
  await page.goto("/lessons"); await loginAs(page, "샘플학생01");
  await expect(page.getByRole("button", { name: /파이썬 기초 학습 순서/ })).toBeVisible();
  await expect(page.getByRole("table", { name: /교안 목록/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "교안 만들기", exact: true })).toHaveCount(0);
  await page.goto("/testing");
  await expect(page.getByRole("button", { name: "테스트 만들기", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "편집", exact: true })).toHaveCount(0);
});
