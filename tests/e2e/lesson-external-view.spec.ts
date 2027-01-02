import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

const externalLesson = { id: 201, courseId: null, title: "Python 실습실", description: "브라우저 실습 환경", type: "EXTERNAL", externalUrl: "https://python.example.com/start", audience: "STUDENT", version: 1, stageIds: [], classIds: [], tags: [], units: [] };

async function withExternalLesson(page: Page) {
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [externalLesson], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) test(`${viewport.width}px 학생은 외부 교안을 정돈된 화면에서 확인하고 새 탭으로 연다`, async ({ page }, testInfo) => {
  await page.setViewportSize(viewport);
  await withExternalLesson(page);
  await page.goto("/lessons?collection=601&chapter=201");
  await loginAs(page, "샘플학생01");
  const card = page.getByRole("article", { name: "Python 실습실" });
  await expect(card).toBeVisible();
  await expect(card.getByText("python.example.com", { exact: true })).toBeVisible();
  // 학생에게 내부 공개 상태와 단계 배지를 보여주지 않는다.
  await expect(card.getByText("학생 공개", { exact: true })).toHaveCount(0);
  const open = card.getByRole("link", { name: /새 탭에서 열기/ });
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(open).toHaveAttribute("href", "https://python.example.com/start");
  await expect(open).toHaveAttribute("rel", /noopener/);
  const header = page.getByTestId("lesson-book-header");
  await expect(header.getByRole("button", { name: "교안 목록" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "강의실 나가기" })).toBeInViewport({ ratio: 1 });
  expect((await header.boundingBox())!.height).toBeLessThanOrEqual(56);
  await page.screenshot({ path: testInfo.outputPath(`external-${viewport.width}.png`) });
  const box = (await card.boundingBox())!;
  const chapter = (await page.locator("[data-classroom-book]").boundingBox())!;
  expect(box.x - chapter.x).toBeGreaterThanOrEqual(12);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("교직원의 학생 화면 버튼은 외부 사이트로 이동하지 않고 학생에게 보이는 화면을 보여준다", async ({ page }) => {
  await withExternalLesson(page);
  await page.goto("/lessons?external=201");
  await loginAs(page, "관리자");
  const popups: string[] = [];
  page.context().on("page", popup => popups.push(popup.url()));
  await page.getByRole("button", { name: "학생 화면", exact: true }).click();
  const preview = page.getByRole("region", { name: "학생에게 보이는 모습" });
  await expect(preview.getByRole("link", { name: /새 탭에서 열기/ })).toBeVisible();
  await expect(page).toHaveURL(/\/lessons\?external=201$/);
  expect(popups).toEqual([]);
  await page.getByRole("button", { name: "교안 정보", exact: true }).click();
  await expect(preview).toHaveCount(0);
  await expect(page.getByRole("link", { name: /사이트 열기/ })).toHaveAttribute("target", "_blank");
});

for (const role of ["샘플학생01", "Young 강사", "관리자"]) test(`${role} 독립 외부 교안 바로가기와 편집 권한`, async ({ page }) => {
  if (role === "Young 강사") {
    await page.unroute("**/api/v1/**");
    await installAuthMock(page, { capabilities: [] });
  }
  const site = { ...externalLesson, id: 909, externalUrl: "https://python.example.test/start?a=1" };
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [site], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.route("https://python.example.test/favicon.ico", route => route.abort());
  await page.goto("/lessons");
  await loginAs(page, role);
  const sites = page.getByRole("navigation", { name: "학습 사이트 바로가기" });
  await expect(sites.getByRole("link", { name: /Python 실습실/ })).toHaveAttribute("href", site.externalUrl);
  const edit = sites.getByRole("button", { name: "Python 실습실 수정" });
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    const link = (await sites.getByRole("link", { name: /Python 실습실/ }).boundingBox())!;
    expect(link.height).toBeGreaterThanOrEqual(44);
    expect(link.x + link.width).toBeLessThanOrEqual(width);
    if (role === "관리자") {
      const pencil = (await edit.boundingBox())!;
      expect(pencil.x).toBeGreaterThanOrEqual(link.x + link.width);
      expect(pencil.x + pencil.width).toBeLessThanOrEqual(width);
    }
  }
  if (role !== "관리자") return expect(edit).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^외부 자료/ })).toHaveCount(0);
  await expect(sites.getByRole("link", { name: /Python 실습실/ })).toHaveCount(1);
  await page.route("**/api/v1/lessons/909*", route => {
    const request = route.request();
    if (request.method() === "DELETE") {
      expect(new URL(request.url()).searchParams.get("version")).toBe("2");
      return route.fulfill({ status: 204 });
    }
    expect(request.method()).toBe("PUT");
    expect(request.postDataJSON()).toMatchObject({ title: "새 실습실", version: 1, audience: "INSTRUCTOR", externalUrl: "https://python.example.test/new" });
    return route.fulfill({ json: { ...site, ...request.postDataJSON(), version: 2 } });
  });
  await edit.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("교안명").fill("새 실습실");
  await dialog.getByLabel("주소").fill("https://python.example.test/new");
  await dialog.getByRole("combobox").selectOption("강사 전용");
  await dialog.getByRole("button", { name: "저장" }).click();
  await expect(sites.getByRole("link", { name: /새 실습실/ })).toHaveAttribute("href", "https://python.example.test/new");
  await sites.getByRole("button", { name: "새 실습실 수정" }).click();
  const remove = dialog.getByRole("button", { name: "삭제", exact: true });
  await remove.click();
  await dialog.getByRole("button", { name: "취소" }).click();
  await expect(dialog.getByLabel("교안명")).toHaveValue("새 실습실");
  await remove.click();
  await remove.click();
  await expect(sites.getByRole("link", { name: /새 실습실/ })).toHaveCount(0);
});

test("관리자는 독립 교안 상세에서도 수정하고 삭제한 뒤 목록으로 돌아간다", async ({ page }) => {
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: {
    content: [{ ...externalLesson, id: 909 }], page: 0, size: 100, totalElements: 1, totalPages: 1,
  } }));
  await page.route("**/api/v1/lessons/909*", route => {
    expect(route.request().method()).toBe("DELETE");
    return route.fulfill({ status: 204 });
  });
  await page.goto("/lessons?external=909");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "Python 실습실 수정" }).press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("교안명")).toHaveValue("Python 실습실");
  const remove = dialog.getByRole("button", { name: "삭제", exact: true });
  await remove.click();
  await remove.click();
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(page.getByRole("link", { name: /Python 실습실/ })).toHaveCount(0);
});

const origin = "https://practice.example.test";
async function installPractice(page: Page, allowed = true) {
  await page.route("**/api/v1/integrations/python-practice", route => route.fulfill({ json: {
    origin, enabled: true, allowed, reasonCode: allowed ? null : "INTEGRATION_CAMPUS_NOT_ALLOWED",
  } }));
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: {
    content: [{ ...externalLesson, id: 909, externalUrl: origin + "/problems/7?lang=py#editor" }],
    page: 0, size: 100, totalElements: 1, totalPages: 1,
  } }));
  await page.route(origin + "/**", route => route.fulfill({ body: "practice" }));
}
for (const width of [390, 768, 1280]) test(`학생은 ${width}px에서 Python 연습으로 같은 탭에서 이동한다`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await installPractice(page);
  await page.goto("/lessons");
  await loginAs(page, "샘플학생01");
  const open = page.getByRole("link", { name: /캠퍼스 계정으로 이동/ });
  await expect(open).toHaveAttribute("target", "_self");
  await expect(open).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath(`practice-${width}.png`) });
  await open.press("Enter");
  await expect(page).toHaveURL(origin + "/sso/campus/start?return=%2Fproblems%2F7%3Flang%3Dpy%23editor");
});

test("연동을 허용하지 않은 캠퍼스 학생에게는 외부 교안 상세에서 사유만 표시한다", async ({ page }) => {
  await installPractice(page, false);
  await page.goto("/lessons?external=909");
  await loginAs(page, "샘플학생01");
  await expect(page.getByText("이 캠퍼스는 아직 Python 연습과 연결되지 않았어요.")).toBeVisible();
  await expect(page.getByRole("article", { name: "Python 실습실" }).getByRole("link")).toHaveCount(0);
});

test("관리자는 연동된 연습 사이트도 등록된 주소로 새 탭에서 연다", async ({ page }) => {
  await installPractice(page);
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  const link = page.getByRole("link", { name: /Python 실습실/ });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("href", origin + "/problems/7?lang=py#editor");
});
