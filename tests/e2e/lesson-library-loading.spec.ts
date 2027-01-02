import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const role of ["관리자", "샘플학생01"] as const) {
  test(role + " 교안 목록은 필요한 응답을 기다린 뒤 한 번에 노출한다", async ({ page }) => {
    const student = role === "샘플학생01";
    const endpoint = student ? "**/api/v1/lessons/my-learning" : "**/api/v1/lesson-collections/summary?**";
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let pending = false;
    await page.route(endpoint, async route => {
      pending = true;
      await gate;
      await route.fallback();
    });
    await page.goto("/lessons");
    await loginAs(page, role);
    const library = page.getByTestId("lesson-library");
    try {
      await expect.poll(() => pending).toBeTruthy();
      await expect(library.getByRole("status", { name: "데이터를 불러오는 중" })).toBeVisible();
      await expect(library.getByRole("search")).toHaveCount(0);
      await expect(library.getByRole("button")).toHaveCount(0);
      await expect(library.getByText("파이썬 기초 학습 순서")).toHaveCount(0);
      if (process.env.CAPTURE_LIBRARY_LOADING && student) {
        for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
          await page.setViewportSize({ width, height });
          await page.screenshot({ path: "docs/reviews/328/loading-" + width + ".png" });
        }
      }
    } finally { release(); }
    await expect(library.getByText("파이썬 기초 학습 순서").first()).toBeVisible();
  });
}
