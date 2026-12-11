import { expect, loginAs, test } from "./support/core-flow-fixture";
import { lifecycleSnapshot } from "./support/student-lifecycle-fixture";

const stamp = "2026-12-03T01:00:00Z";
const work = {
  id: 901, studentId: 4, studentName: "샘플학생01", courseId: 999, courseName: "이전 학기 Scratch", title: "별 모으기", description: "방향키로 별을 모아요.",
  tool: "SCRATCH", sourceUrl: "https://scratch.mit.edu/projects/123", mediaType: "NONE", mediaUrl: null, mediaAltText: null, mediaUploadId: null,
  uploaderAccountId: 2, uploaderName: "Young", uploadedOnBehalf: true, reviewerAccountId: 2, reviewerName: "Young", status: "APPROVED", featured: false,
  reviewNote: null, publicComment: null, submittedAt: stamp, reviewedAt: stamp, publishedAt: stamp, version: 1, createdAt: stamp, updatedAt: stamp,
};

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`작품이 있는 프로필 ${viewport.width}px의 본문과 요약 정렬`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route("**/api/v1/portfolio/students/4/works?*", route => route.fulfill({ json: { items: [work], total: 1, page: 0, size: 20 } }));
    await page.route("**/api/v1/students/4/lifecycle", route => route.fulfill({ json: lifecycleSnapshot() }));
    await page.goto("/students?student=4&view=profile&tab=portfolio"); await loginAs(page, "관리자");
    const card = page.getByRole("button", { name: "별 모으기 상세 보기" });
    await expect(card).toBeVisible();
    await expect(page.getByRole("region", { name: "재원 이력", exact: true })).toContainText("2026-08-24");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const summary = (await page.getByLabel("학생 프로필 요약").boundingBox())!;
    const item = (await card.boundingBox())!;
    if (viewport.width === 1280) expect(summary.x).toBeGreaterThan(item.x + item.width);
    else expect(summary.y).toBeGreaterThan(item.y + item.height);
    if (process.env.PROFILE_REVIEW_CAPTURE) await page.screenshot({ path: `docs/reviews/490-student-profile/profile-${viewport.width}.png`, fullPage: true });
  });
}

test("담당 강사는 프로필에서 이전 수강 과정 작품을 열고 수정할 수 있다", async ({ page }) => {
  await page.route("**/api/v1/portfolio/students/4/works?*", route => route.fulfill({ json: { items: [work], total: 1, page: 0, size: 20 } }));
  await page.goto("/students?student=4&view=profile&tab=portfolio");
  await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "별 모으기 상세 보기" }).click();
  await expect(page.getByRole("dialog")).toContainText("Young 대리 등록");
  await page.getByRole("button", { name: "작품 수정", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "과정", exact: true })).toHaveValue("999");
  await expect(page.getByRole("option", { name: "이전 학기 Scratch" })).toHaveCount(1);
});

test("관리자의 프로필 대리 등록은 선택한 학생 ID로 저장하고 공개 결과를 표시한다", async ({ page }) => {
  let created: typeof work | null = null;
  let submitted: Record<string, unknown> | null = null;
  let mutationPath = "";
  await page.route("**/api/v1/portfolio/students/4/works**", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { items: created ? [created] : [], total: created ? 1 : 0, page: 0, size: 20 } });
    submitted = route.request().postDataJSON();
    mutationPath = new URL(route.request().url()).pathname;
    const content = submitted!.content as Record<string, unknown>;
    created = { ...work, ...content, courseId: Number(content.courseId), title: String(content.title) };
    return route.fulfill({ status: 201, json: created });
  });
  await page.goto("/students?student=4&view=profile&tab=portfolio");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "대리 등록", exact: true }).click();
  await page.getByLabel("제목", { exact: true }).fill("함께 만든 작품");
  await page.getByLabel("작품 설명", { exact: true }).fill("학생이 완성한 첫 작품입니다.");
  await page.getByLabel("작품 링크", { exact: false }).fill("https://scratch.mit.edu/projects/456");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "등록하고 공개", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("공개됨");
  await expect(page.getByRole("button", { name: "함께 만든 작품 상세 보기" })).toBeVisible();
  expect(mutationPath).toBe("/api/v1/portfolio/students/4/works/create-and-publish");
  expect(submitted).toMatchObject({ content: { title: "함께 만든 작품" }, publicComment: null });
});

for (const width of [1280, 390]) for (const decision of ["APPROVE", "REQUEST_CHANGES"] as const) {
  test(`관리자 작품 검토 ${decision} 흐름은 ${width}px에서 선택한 결정과 입력 초점을 유지한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    let status = "SUBMITTED";
    let submitted: Record<string, unknown> | null = null;
    await page.route("**/api/v1/portfolio/students/4/works**", async route => {
      if (route.request().method() === "GET") return route.fulfill({ json: { items: [{ ...work, status }], total: 1, page: 0, size: 20 } });
      submitted = route.request().postDataJSON();
      status = decision === "APPROVE" ? "APPROVED" : "CHANGES_REQUESTED";
      await route.fulfill({ json: { ...work, status, version: 2 } });
    });
    await page.goto("/students?student=4&view=profile&tab=portfolio"); await loginAs(page, "관리자");
    const changes = decision === "REQUEST_CHANGES";
    const trigger = page.getByRole("button", { name: changes ? "고쳐 달라고 하기" : "작품 확인", exact: true });
    await trigger.click();
    const input = page.getByLabel(changes ? "학생에게 요청할 수정 내용" : "보호자에게 공개할 한마디");
    await expect(input).toBeFocused();
    await expect(page.getByRole("dialog")).toHaveAccessibleName(`샘플학생01 · ${changes ? "수정 요청" : "작품 확인"}`);
    await expect(page.getByRole("button", { name: changes ? "확인하고 공개" : "수정 요청", exact: true })).toHaveCount(0);
    await input.fill(changes ? "게임 방법을 설명해 주세요." : "멋진 작품이에요.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `/tmp/admin-review-${decision}-${width}.png`, animations: "disabled" });
    await page.getByRole("button", { name: changes ? "수정 요청" : "확인하고 공개", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(submitted).toEqual({ version: 1, decision, reviewNote: changes ? "게임 방법을 설명해 주세요." : "", publicComment: changes ? null : "멋진 작품이에요." });
  });
}
