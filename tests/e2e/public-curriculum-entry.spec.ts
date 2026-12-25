import { expect, test } from "./support/core-flow-fixture";
import { reviewCapture } from "./support/review-capture";

const campusId = process.env.VITE_PUBLIC_CURRICULUM_CAMPUS_ID?.trim() ?? "";
const configured = /^[1-9]\d*$/.test(campusId) && Number.isSafeInteger(Number(campusId));
for (const width of [1280, 390]) {
  for (const path of ["/curriculum-guide", "/curriculum-guide/", "/curriculum-guide/index.html"]) {
    test(`${width}px 기존 주소 ${path}는 설정에 따라 정식 안내로 연결한다`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
      const calls: string[] = [];
      page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/api/")) calls.push(new URL(request.url()).pathname); });
      await page.goto(`${path}?me=pas2&edit=1&campusId=999#old`);
      if (configured) {
        await expect(page).toHaveURL(new RegExp(`/public/campuses/${campusId}/curriculum$`));
        await expect(page.getByRole("heading", { name: "커리큘럼", exact: true })).toBeVisible();
        expect(calls.length).toBeGreaterThan(0);
        expect(calls.every(value => value === `/api/v1/public/campuses/${campusId}/curriculum`)).toBe(true);
      } else {
        await expect(page.getByRole("main")).toHaveText("커리큘럼 안내 주소가 바뀌었습니다. 학원에서 받은 새 링크로 접속해 주세요.");
        expect(calls).toEqual([]);
      }
      await expect(page.getByRole("heading", { name: "로그인", exact: true })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.reload();
      await expect(page.getByRole(configured ? "heading" : "status", configured ? { name: "커리큘럼", exact: true } : {})).toBeVisible();
      if (!configured && path === "/curriculum-guide/") await page.screenshot({ path: reviewCapture(`527-curriculum-entry/notice-${width}.png`) });
    });
  }
}
