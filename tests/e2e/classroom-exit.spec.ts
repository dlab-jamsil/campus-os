import { expect, loginAs, test } from "./support/core-flow-fixture";

const areas = {
  classroom: "파이썬 기초 학습 순서",
  reader: "생성자와 self",
  activities: "실습 찾기",
  projects: "프로젝트",
  mine: "내 작업",
  gallery: "작품 갤러리",
  badges: "배지와 코인",
};

for (const width of [390, 768, 1280]) {
  for (const [area, heading] of Object.entries(areas)) {
    test(`${width}px ${area} 학생 강의실 나가기로 교안 목록을 바로 연다`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
      await page.route("**/v1/lesson-collections/601/studio", route => route.fulfill({ json: {
        templates: [], unlocked: [], mine: [], students: [], gallery: [], purchases: {},
        profile: { pinned: null, avatar: null }, balance: 0, earned: 0, completedChapters: [],
      } }));
      const location = area === "reader" ? "chapter=201&page=402" : `view=${area}`;
      await page.goto(`/lessons?collection=601&${location}`);
      await loginAs(page, "샘플학생01");
      await expect(page.getByRole("heading", { level: 1, name: heading, exact: true })).toBeVisible();
      if (area === "classroom") await expect(page.getByRole("button", { name: "내 수업", exact: true })).toBeVisible();
      if (area === "reader") {
        const header = page.getByTestId("lesson-book-header");
        await expect(header.getByRole("button", { name: /^(내 수업|강의 목차로 돌아가기)$/ })).toHaveCount(0);
        await expect(header.getByRole("button", { name: "목차 열기", exact: true })).toBeVisible();
        if (width === 1280) await expect(page.getByLabel("실행할 Python 코드")).toBeVisible();
      }

      const rail = page.getByRole("navigation", { name: "강의실 탐색" });
      const exit = rail.getByRole("button", { name: "강의실 나가기", exact: true });
      await expect(exit).toBeInViewport({ ratio: 1 });
      await expect(exit).toHaveText("나가기");
      await expect(page.getByRole("button", { name: "교안 목록", exact: true })).toHaveCount(0);
      const box = (await exit.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      if (width <= 900) {
        expect(await rail.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
        expect((await rail.boundingBox())!.height).toBeLessThanOrEqual(48);
        await expect(rail.getByRole("button", { name: /더보기/ })).toBeInViewport({ ratio: 1 });
      }
      if (area === "projects") {
        const active = rail.getByRole("button", { name: width <= 900 ? "더보기 · 프로젝트" : "프로젝트", exact: true });
        await expect(active).toBeInViewport({ ratio: 1 });
        expect(await active.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
      }
      await page.mouse.move(width / 2, 300);
      await page.screenshot({ path: testInfo.outputPath(`exit-${area}-${width}.png`) });
      await exit.click();
      await expect(page).toHaveURL(/\/lessons$/);
      await expect(page.getByTestId("lesson-library")).toBeVisible();
    });
  }
}

for (const role of ["Young 강사", "관리자"]) {
  test(`${role} 교안 머리줄에서 강의 목차로 돌아간다`, async ({ page }) => {
    await page.goto("/lessons?collection=601&chapter=201&page=401");
    await loginAs(page, role);
    await page.getByTestId("lesson-book-header").getByRole("button", { name: "강의 목차로 돌아가기" }).click();
    await expect(page).toHaveURL(/\/lessons\?collection=601$/);
  });
}
