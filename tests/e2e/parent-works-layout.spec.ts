import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { enterParent, installParentMock } from "./support/parent-fixture";

const work = { id: 1, courseId: 71, courseName: "Python AI Studio 1", title: "별 패턴 그리기", description: "반복문 두 개를 겹쳐서 크기가 다른 별을 그렸어요.", tool: "TURTLE", sourceUrl: "https://example.test/stars", mediaType: "IMAGE", mediaUrl: "https://example.test/stars.svg", mediaAltText: "반복문으로 그린 별 패턴", featured: true, publicComment: "반복 횟수를 변수로 바꾸는 응용까지 스스로 했어요.", publishedAt: "2026-12-01T03:00:00Z" };
const items = [work,
  { ...work, id: 2, title: "숫자 맞히기", mediaType: "NONE", featured: true, publishedAt: "2026-11-30T03:00:00Z" },
  { ...work, id: 3, title: "내 소개 카드", mediaType: "NONE", featured: false },
  { ...work, id: 4, courseId: 72, courseName: "공통 입문", title: "고양이 미로", mediaType: "NONE", featured: false },
];

async function setup(page: Page, first = items, second: typeof items = []) {
  const { calls } = await installParentMock(page);
  await page.route("https://example.test/stars.svg", route => {
    expect(route.request().headers().referer).toBeUndefined();
    expect(route.request().headers().authorization).toBeUndefined();
    return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="320" viewBox="0 0 800 320"><rect width="800" height="320" fill="#eef2f4"/><g fill="none" stroke="#246a73" stroke-width="3"><path d="m400 40 70 220-185-135h230L330 260z"/><path d="m400 85 45 140-118-86h146L355 225z"/></g></svg>' });
  });
  await page.route("**/api/v1/parent/works?*", route => {
    const current = Number(new URL(route.request().url()).searchParams.get("page"));
    return route.fulfill({ json: { items: current ? second : first, page: current, size: 20, total: second.length ? 20 + second.length : first.length } });
  });
  await enterParent(page, "/parent/works");
  return calls;
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 대표 작품 하나와 과정별 카드의 정렬·폭·링크 보호`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const calls = await setup(page);
    const highlight = page.getByRole("region", { name: "대표 작품", exact: true });
    const course = page.getByRole("region", { name: "Python AI Studio 1", exact: true });
    await expect(highlight.getByRole("article")).toHaveCount(1);
    await expect(highlight.getByRole("heading", { name: "별 패턴 그리기" })).toBeVisible();
    await expect(course.getByRole("article")).toHaveCount(2);
    await expect(page.getByRole("article")).toHaveCount(4);
    await expect(page.getByRole("region", { name: "공통 입문" }).getByRole("heading", { name: "고양이 미로" })).toBeVisible();
    const hero = (await highlight.boundingBox())!;
    const cards = await course.getByRole("article").all();
    const [a, b] = await Promise.all(cards.map(card => card.boundingBox()));
    expect(a!.y).toBeGreaterThan(hero.y + hero.height);
    expect(Math.abs(hero.x - a!.x)).toBeLessThanOrEqual(1);
    if (viewport.width >= 800) {
      expect(hero.width).toBeGreaterThan(a!.width * 1.9);
      expect(Math.abs(a!.y - b!.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(a!.height - b!.height)).toBeLessThanOrEqual(1);
      const headings = await Promise.all(cards.map(card => card.getByRole("heading", { level: 3 }).boundingBox()));
      expect(Math.abs(headings[0]!.y - headings[1]!.y)).toBeLessThanOrEqual(1);
      expect(b!.x - a!.x - a!.width).toBeCloseTo(20, 0);
    } else {
      expect(a!.width).toBeCloseTo(hero.width, 0);
      expect(b!.y - a!.y - a!.height).toBeCloseTo(20, 0);
    }
    const link = highlight.getByRole("link", { name: "작품 링크 열기" });
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await link.focus();
    await expect(link).toBeFocused();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    await expect(page.getByRole("button", { name: "실행해 보기" })).toHaveCount(0);
    expect(calls.every(call => call.method === "GET" || /challenges|verify/.test(call.path))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    if (process.env.CAPTURE_PARENT_LAYOUT === "1") {
      await link.blur();
      await page.evaluate(() => window.scrollTo(0, 0));
      await mkdir("docs/reviews/597", { recursive: true });
      await page.screenshot({ path: `docs/reviews/597/p-works-${viewport.width}.png`, fullPage: true, animations: "disabled" });
    }
  });
}

test("대표 미지정은 최근 공개 작품, 같은 이름의 다른 과정은 분리하고 다음 페이지에는 대표를 새로 정하지 않는다", async ({ page }) => {
  await setup(page, items.map(item => ({ ...item, featured: false, courseName: "같은 과정 이름" })), [{ ...work, id: 21, featured: false }]);
  await expect(page.getByRole("region", { name: "최근 공개 작품" }).getByRole("heading", { name: work.title })).toBeVisible();
  await expect(page.getByRole("region", { name: "대표 작품", exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "같은 과정 이름" })).toHaveCount(2);
  await expect(page.getByText("과정별로 이 페이지의 작품을 모았어요.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("region", { name: "최근 공개 작품" })).toHaveCount(0);
  await page.getByRole("button", { name: "이전", exact: true }).click();
  await expect(page.getByRole("region", { name: "최근 공개 작품" })).toBeVisible();
});

test("빈 작품 목록은 대표 영역 없이 빈 상태를 보여 준다", async ({ page }) => {
  await setup(page, []);
  await expect(page.getByRole("heading", { name: "공유된 작품이 아직 없어요" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
});
