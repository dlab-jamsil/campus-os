import { pageTool } from "./support/lesson-authoring";
import { readFileSync } from "node:fs";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

const markdown = readFileSync(new URL("../api/fixtures/lesson-markdown-tables.md", import.meta.url), "utf8");

test("Markdown 표를 붙여 넣고 저장 응답이 끊겨도 다시 저장과 다음 페이지 편집을 이어 간다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page);
  let saved = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  let writes = 0;
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [saved], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.route("**/api/v1/lessons/201", route => route.fulfill({ json: saved }));
  await page.route("**/api/v1/lessons/201/units/*", route => {
    if (route.request().method() !== "PUT") return route.fallback();
    const body = route.request().postDataJSON(); writes++;
    if (body.version !== saved.version) return route.fulfill({ status: 409, json: { code: "LESSON_VERSION_CONFLICT" } });
    saved = { ...saved, version: saved.version + 1, units: saved.units.map((unit: { id: number; attachments: unknown[] }) => unit.id === body.unit.id ? { ...unit, ...body.unit, attachments: unit.attachments, content: null } : unit) };
    return writes === 1 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: saved });
  });
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await page.getByLabel("페이지 제목", { exact: true }).fill("  Python 학습지  ");
  await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
  await page.getByLabel("교안 Markdown", { exact: true }).fill(markdown);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("button", { name: "다시 저장", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "다시 저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("교안 Markdown", { exact: true })).toHaveValue(markdown);
  expect(writes).toBe(2); expect(saved.units[0].contentBlocks.filter((block: { type: string }) => block.type === "table")).toHaveLength(3);
  await page.getByRole("combobox", { name: "페이지 선택", exact: true }).selectOption({ index: 3 });
  await page.getByLabel("페이지 제목", { exact: true }).fill("마지막 페이지에 계속 작성");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => saved.units.at(-1).title).toBe("마지막 페이지에 계속 작성");
  await page.reload();
  await expect(page).toHaveURL(/page=404/);
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("마지막 페이지에 계속 작성");
  await page.getByRole("combobox", { name: "페이지 선택", exact: true }).selectOption({ index: 0 });
  const document = page.getByRole("textbox", { name: "교안 문서", exact: true });
  await expect(document.locator("table")).toHaveCount(3);
  await expect(document).toContainText("Hello, World!");
  await expect(document.locator('[style*="font-size: 34px"]')).toContainText("Hello, World!");
});

test("저장 실패한 마지막 새 페이지는 다른 페이지와 보기 화면을 오가고 복구해도 선택을 유지한다", async ({ page }) => {
  await page.route("**/api/v1/lessons/201", route => route.request().method() === "PUT" ? route.fulfill({ status: 503, json: {} }) : route.fallback());
  await page.goto("/lessons?collection=601&chapter=201&page=402"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await pageTool(page, "페이지 추가");
  await page.getByLabel("페이지 제목", { exact: true }).fill("저장 실패한 마지막 페이지");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("button", { name: "다시 저장", exact: true })).toBeVisible();
  const pages = page.getByRole("combobox", { name: "페이지 선택", exact: true });
  // Change the selection twice before the router can commit the intermediate page.
  await pages.evaluate((select: HTMLSelectElement) => {
    for (const index of [1, 4]) {
      select.selectedIndex = index;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("저장 실패한 마지막 페이지");
  await expect(page).toHaveURL(/page=draft-/);
  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
  await expect(page.getByRole("heading", { name: "저장 실패한 마지막 페이지", exact: true })).toBeVisible();
  await page.reload(); await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("저장 실패한 마지막 페이지");
  await page.unroute("**/api/v1/lessons/201");
  await page.getByRole("button", { name: /^(저장|다시 저장)$/ }).click();
  await expect(page).toHaveURL(/page=904/);
  await page.reload(); await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("저장 실패한 마지막 페이지");
});

for (const width of [1280, 768, 390]) test(`${width}px 저장 오류 토스트는 편집 높이를 바꾸지 않고 닫거나 다시 볼 수 있다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.route("**/api/v1/lessons/201/units/401", route => route.fulfill({ status: 503, json: {} }));
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
  await page.getByLabel("교안 Markdown", { exact: true }).fill(markdown);
  const pane = page.getByRole("region", { name: "본문 스크롤 영역", exact: true });
  const before = await pane.boundingBox();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText(/작성 내용은 그대로 남아 있습니다/)).toBeVisible();
  const after = await pane.boundingBox();
  expect(Math.abs(before!.height - after!.height)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: `.impeccable/review/lesson-save-error-${width}.png`, fullPage: true });
  await page.getByRole("button", { name: "알림 닫기", exact: true }).click();
  await expect(page.getByText(/작성 내용은 그대로 남아 있습니다/)).toHaveCount(0);
  const details = page.getByRole("button", { name: "저장 오류 확인", exact: true });
  await details.focus(); await page.keyboard.press("Enter");
  await expect(page.getByText(/작성 내용은 그대로 남아 있습니다/)).toBeVisible();
  await expect(details).toBeFocused();
  await page.mouse.move(0, 0);
  await expect(page.getByText(/작성 내용은 그대로 남아 있습니다/)).toHaveCount(0, { timeout: 12000 });
  await expect(page.getByRole("button", { name: "다시 저장", exact: true })).toBeEnabled();
});

test("저장 응답 대기 중 다른 페이지에 입력한 내용이 원격 변경과 겹치면 덮어쓰지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page);
  let remote = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  const initialVersion = remote.version;
  const writes: { version: number; unit: { id: number; title: string } }[] = [];
  let release!: () => void; const waiting = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [remote], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.route("**/api/v1/lessons/201", route => route.fulfill({ json: remote }));
  await page.route("**/api/v1/lessons/201/units/*", async route => {
    if (route.request().method() !== "PUT") return route.fallback();
    const body = route.request().postDataJSON(); writes.push(body);
    if (body.version !== remote.version) return route.fulfill({ status: 409, json: { code: "LESSON_VERSION_CONFLICT" } });
    remote = { ...remote, version: remote.version + 1, units: remote.units.map((unit: { id: number; attachments: unknown[] }) => unit.id === 401 ? { ...unit, ...body.unit, attachments: unit.attachments, content: null } : unit.id === 402 ? { ...unit, title: "다른 창의 변경" } : unit) };
    await waiting; return route.fulfill({ json: remote });
  });
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await page.getByLabel("페이지 제목", { exact: true }).fill("먼저 저장할 페이지");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  await page.getByRole("combobox", { name: "페이지 선택", exact: true }).selectOption({ index: 1 });
  await page.getByLabel("페이지 제목", { exact: true }).fill("응답 대기 중 작성한 내용"); release();
  await expect(page.getByRole("alert")).toContainText("저장하는 동안");
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("응답 대기 중 작성한 내용");
  await page.getByRole("button", { name: "다시 저장", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("다른 곳에서 교안이 수정");
  expect(remote.units[1].title).toBe("다른 창의 변경");
  expect(writes.every(write => write.version === initialVersion)).toBeTruthy();
});
