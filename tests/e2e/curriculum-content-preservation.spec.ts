import { expect, loginAs, test } from "./support/core-flow-fixture";
import { mkdirSync, readFileSync } from "node:fs";
import type { CurriculumDraft } from "../../src/entities/curriculum/models";
const fixture = JSON.parse(readFileSync(new URL("../api/fixtures/curriculum-v12.json", import.meta.url), "utf8")) as CurriculumDraft;

for (const width of [320, 390, 768, 1280]) {
  test(`${width}px 공개 공용 보드의 37개 설명과 모든 교육 상세·그림·대회를 읽는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
    await page.goto("/public/campuses/1/curriculum");
    const graph = page.getByLabel("커리큘럼 연결 보드");
    await expect(graph.locator("[data-node]")).toHaveCount(11);
    await expect(graph.locator("[data-edge]")).toHaveCount(11);
    await expect(graph.locator("[data-course-lines] > span")).toHaveCount(37);
    mkdirSync("docs/reviews/492-curriculum/content-preservation", { recursive: true });
    await page.screenshot({ path: `docs/reviews/492-curriculum/content-preservation/board-${width}.png`, fullPage: true });
    for (const course of fixture.content.courses) {
      const card = graph.locator(`[data-node="${course.id}"]`);
      for (const line of course.lines) {
        const text = card.getByText(line, { exact: true });
        await text.scrollIntoViewIfNeeded(); await expect(text).toBeVisible();
        expect(await text.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      }
      await card.getByRole("button", { name: `${course.title} 자세히 보기`, exact: true }).click();
      const dialog = page.getByRole("dialog", { name: course.title, exact: true });
      await expect(dialog.getByText(course.summary, { exact: true })).toBeVisible();
      for (const text of course.details ?? []) await expect(dialog.getByText(text, { exact: true })).toBeVisible();
      if (course.id === "intro") {
        // The combined character art is an academy asset; without VITE_BRAND_ASSET_BASE_URL only the caption remains.
        await expect(dialog.getByRole("img", { name: "스크래치 · 엔트리 · 코디니" })).toHaveCount(0);
        const toolsCaption = dialog.getByText("사용 도구: 스크래치 · 엔트리 · 코디니", { exact: true });
        await toolsCaption.scrollIntoViewIfNeeded(); await expect(toolsCaption).toBeVisible();
        await page.screenshot({ path: `docs/reviews/492-curriculum/content-preservation/tools-${width}.png` });
      }
      for (const [index, stage] of (course.stages ?? []).entries()) {
        await dialog.getByRole("button", { name: `${index + 1}. ${stage.name}`, exact: true }).click();
        for (const topic of stage.topics) await expect(dialog.getByText(topic, { exact: true })).toBeVisible();
        for (const [title, body] of stage.goals) {
          await expect(dialog.getByText(title, { exact: true })).toBeVisible();
          await expect(dialog.getByText(body, { exact: true })).toBeVisible();
        }
        const artwork = dialog.locator(`[data-curriculum-artwork="stage-${stage.illus}"]`);
        await expect(artwork.locator("figure").first()).toBeVisible();
        await artwork.locator("figcaption").last().scrollIntoViewIfNeeded();
        await expect(artwork.locator("figcaption").last()).toBeVisible();
      }
      if (course.id === "intro") await page.screenshot({ path: `docs/reviews/492-curriculum/content-preservation/detail-${width}.png` });
      if (!course.stages) {
        const artwork = dialog.locator(`[data-curriculum-artwork="course-${course.id}"]`);
        await expect(artwork.locator("figure").first()).toBeVisible();
        for (const [title, body] of course.points ?? []) {
          await expect(dialog.getByText(title, { exact: true })).toBeVisible();
          await expect(dialog.getByText(body, { exact: true })).toBeVisible();
        }
      }
      for (const img of await dialog.locator("img").all()) await expect.poll(() => img.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await dialog.getByRole("button", { name: "연계 대회", exact: true }).click();
      for (const key of course.competitions) {
        const contest = fixture.content.competitions[key as keyof typeof fixture.content.competitions];
        await expect(dialog.getByText(contest.name, { exact: true })).toBeVisible();
        await expect(dialog.getByText(contest.when, { exact: true }).first()).toBeVisible();
        await expect(dialog.getByText(contest.note, { exact: true })).toBeVisible();
      }
      if (course.id === "intro") await page.screenshot({ path: `docs/reviews/492-curriculum/content-preservation/competitions-${width}.png` });
      await page.keyboard.press("Escape");
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

for (const role of ["관리자", "샘플학생01"] as const) for (const width of [320, 390, 768, 1280]) {
  test(`${width}px ${role} 소비자도 같은 설명·그림·대회와 등록반 안내를 제공한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
    await page.goto(role === "관리자" ? "/curriculum?view=published" : "/progress"); await loginAs(page, role);
    const lines = page.locator("[data-course-lines] > span");
    await expect(lines).toHaveCount(37);
    for (const line of await lines.all()) {
      await line.scrollIntoViewIfNeeded(); await expect(line).toBeVisible();
      expect(await line.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const capture = `docs/reviews/492-curriculum/content-preservation/${role === "관리자" ? "admin" : "student"}`;
    await page.screenshot({ path: `${capture}-${width}.png`, fullPage: true });
    await page.getByRole("button", { name: "공통 입문 자세히 보기", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "공통 입문", exact: true });
    await expect(dialog.locator('[data-curriculum-artwork="stage-basic"]')).toBeVisible();
    await expect(dialog.getByRole("img", { name: "스크래치 · 엔트리 · 코디니" })).toHaveCount(0);
    await expect(dialog.getByText("사용 도구: 스크래치 · 엔트리 · 코디니", { exact: true })).toBeVisible();
    await dialog.getByRole("button", { name: "연계 대회", exact: true }).click();
    await expect(dialog.getByText("AI·SW사고력올림피아드 (ASTO)", { exact: true })).toBeVisible();
    await dialog.getByRole("button", { name: "시간표", exact: true }).click();
    await expect(dialog.getByText("수업 시간은 등록한 반을 기준으로 안내합니다.")).toBeVisible();
    await expect(dialog.getByText(/시간대 중 선택/)).toHaveCount(0);
    await page.screenshot({ path: `${capture}-timetable-${width}.png` });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "공통 입문 자세히 보기", exact: true })).toBeFocused();
  });
}

test("공개 API의 교육 문장은 그대로 읽고 HTML·알 수 없는 그림 키·위험한 이미지 주소는 실행하지 않는다", async ({ page }) => {
  const content = structuredClone(fixture.content);
  const intro = content.courses[0];
  const text = '<img src=x onerror="window.curriculumInjected=true">게시 API에서 바꾼 교육 안내';
  intro.summary = text; intro.lines[0] = "게시된 모바일 교육 설명";
  intro.stages![0].illus = 'basic"><script>window.curriculumInjected=true</script>';
  intro.stages![0].image = "javascript:window.curriculumInjected=true";
  intro.tools![0].image = "__proto__";
  content.competitions[intro.competitions[0]].note = "게시 API에서 갱신한 대회 안내";
  await page.route("**/api/v1/public/campuses/1/curriculum", route => route.fulfill({ json: { revision: 2, content, layout: fixture.layout, linkedContests: [] } }));
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/public/campuses/1/curriculum");
  await expect(page.getByText("게시된 모바일 교육 설명", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "공통 입문 자세히 보기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "공통 입문", exact: true });
  await expect(dialog.getByText(text, { exact: true })).toBeVisible();
  await expect(dialog.locator("[data-curriculum-artwork], script, img")).toHaveCount(0);
  expect(await page.evaluate(() => "curriculumInjected" in window)).toBe(false);
  await dialog.getByRole("button", { name: "연계 대회", exact: true }).click();
  await expect(dialog.getByText("게시 API에서 갱신한 대회 안내", { exact: true })).toBeVisible();
});

test("불러오지 못한 그림은 빠지고 과정 설명과 단계 안내는 그대로 보인다", async ({ page }) => {
  const content = structuredClone(fixture.content);
  const intro = content.courses[0];
  intro.stages![0].image = "https://assets.example.com/missing-stage.png";
  let imageRequested = false;
  await page.route("https://assets.example.com/**", route => { imageRequested = true; return route.fulfill({ status: 404, body: "" }); });
  await page.route("**/api/v1/public/campuses/1/curriculum", route => route.fulfill({ json: { revision: 2, content, layout: fixture.layout, linkedContests: [] } }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/public/campuses/1/curriculum");
  await page.getByRole("button", { name: "공통 입문 자세히 보기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "공통 입문", exact: true });
  await expect(dialog.getByText(intro.summary, { exact: true })).toBeVisible();
  await expect.poll(() => imageRequested).toBe(true);
  await expect(dialog.locator("img")).toHaveCount(0);
  await expect(dialog.getByRole("heading", { name: "배우는 주제", exact: true })).toBeVisible();
  for (const topic of intro.stages![0].topics) await expect(dialog.getByText(topic, { exact: true })).toBeVisible();
  await expect(dialog.getByText("사용 도구: 스크래치 · 엔트리 · 코디니", { exact: true })).toBeVisible();
});
