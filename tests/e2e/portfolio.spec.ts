import { expect, loginAs, test } from "./support/core-flow-fixture";
import type { Page } from "@playwright/test";
import { reviewCapture } from "./support/review-capture";
const stamp = "2026-12-03T01:00:00Z";
const sample = { id: 901, studentId: 4, studentName: "샘플학생01", courseId: 71, courseName: "Python C1", title: "나만의 우주 탐험 게임", description: "방향키로 우주선을 움직여 별을 모으는 작품입니다.", tool: "PYGAME", sourceUrl: "https://github.com/example/space", mediaType: "NONE", mediaUrl: null, mediaAltText: null, mediaUploadId: null, uploaderAccountId: 3, uploaderName: "샘플학생01", uploadedOnBehalf: false, reviewerAccountId: 2, reviewerName: "Young", status: "APPROVED", featured: true, reviewNote: null, publicComment: "움직임을 잘 표현했어요.", submittedAt: stamp, reviewedAt: stamp, publishedAt: stamp, version: 2, createdAt: stamp, updatedAt: stamp };
async function portfolioMock(page: Page, options: { works?: Array<Record<string, unknown>>; conflict?: boolean; uploadDelay?: number; submitFailure?: boolean; uploadFailure?: boolean } = {}) {
  let items = options.works ? options.works.map(work => ({ ...sample, ...work })) as Array<typeof sample> : [{ ...sample }];
  const reads: string[] = [];
  let conflict = options.conflict;
  let submitFailure = options.submitFailure;
  let uploadFailure = options.uploadFailure;
  const mutations: { path: string; body: Record<string, unknown> }[] = [];
  await page.route("**/api/v1/portfolio/**", async route => {
    const request = route.request(); const path = new URL(request.url()).pathname;
    if (request.method() === "GET") { reads.push(request.url()); return route.fulfill({ json: { items, total: items.length, page: 0, size: 100 } }); }
    const body = request.headers()["content-type"]?.includes("json") ? request.postDataJSON() : {};
    mutations.push({ path, body });
    if (path.endsWith("/media-uploads")) return route.fulfill({ status: 201, json: { id: 801, state: "UPLOADING", method: "PUT", contentType: body.contentType, sizeBytes: body.sizeBytes, uploadUrl: "/api/v1/portfolio/students/4/media-uploads/801/content", uploadExpiresAt: stamp, expiresAt: stamp } });
    if (path.endsWith("/content") && uploadFailure) { uploadFailure = false; return route.fulfill({ status: 500, json: { message: "업로드 실패" } }); }
    if (path.endsWith("/revoke")) return route.fulfill({ status: 204 });
    if (path.endsWith("/content")) { await new Promise(resolve => setTimeout(resolve, options.uploadDelay ?? 0)); return route.fulfill({ status: 204 }); }
    if (path.endsWith("/complete")) return route.fulfill({ status: 204 });
    if (path.endsWith("/submit") && submitFailure) { submitFailure = false; return route.fulfill({ status: 500, json: { message: "제출 실패" } }); }
    if (conflict) { conflict = false; return route.fulfill({ status: 409, json: { message: "다른 화면에서 변경되었습니다." } }); }
    let work = items.find(item => path.includes(`/works/${item.id}`));
    if (request.method() === "PUT" && work && !path.endsWith("featured")) Object.assign(work, body.content, { status: work.status === "APPROVED" ? "SUBMITTED" : work.status, featured: false, publicComment: null, version: work.version + 1 });
    else if (path.endsWith("/featured") && work) Object.assign(work, { featured: body.featured, version: work.version + 1 });
    else if (path.endsWith("/withdraw") && work) Object.assign(work, { status: "WITHDRAWN", featured: false, version: work.version + 1 });
    else if (path.endsWith("/submit") && work) Object.assign(work, { status: "SUBMITTED", version: work.version + 1 });
    else { work = { ...sample, ...body, id: 902, status: "DRAFT", featured: false, version: 0 }; items = [...items, work!]; }
    return route.fulfill({ json: work });
  });
  return mutations;
}
async function openPortfolio(page: Page) { await page.goto("/portfolio"); await loginAs(page, "샘플학생01"); await expect(page.getByRole("heading", { name: "나의 포트폴리오" }).last()).toBeVisible(); }

test("승인 작품 수정은 재검토되고 대표 지정과 공개 해제 영향이 저장 전에 보인다", async ({ page }) => {
  const mutations = await portfolioMock(page); await openPortfolio(page);
  await page.getByRole("button", { name: `${sample.title} 상세 보기` }).click();
  await page.getByRole("button", { name: "작품 수정", exact: true }).click();
  await expect(page.getByText("수정하면 보호자 공개와 대표 작품 지정이 해제돼요.", { exact: false })).toBeVisible();
  await page.getByLabel("제목", { exact: true }).fill("고친 우주 게임");
  await page.getByRole("button", { name: "수정하고 제출" }).click();
  await expect(page.getByRole("dialog")).toContainText("확인 대기");
  expect(mutations[0].body).toMatchObject({ version: 2, content: { title: "고친 우주 게임" } });
  await expect(page.getByRole("button", { name: "대표 작품으로 지정" })).toHaveCount(0);
});

test("새 작품 도구 펼치기와 업로드 중 제출 차단 및 서버 완료 뒤 제출", async ({ page }) => {
  const mutations = await portfolioMock(page, { uploadDelay: 900 }); await openPortfolio(page);
  await page.getByRole("button", { name: "프로젝트 올리기" }).click();
  await expect(page.getByRole("radio")).toHaveCount(1);
  await page.getByRole("button", { name: "다른 도구 보기" }).click();
  await expect(page.getByRole("radio")).toHaveCount(8);
  await page.getByLabel("제목", { exact: true }).fill("나의 첫 작품");
  await page.getByLabel("작품 설명", { exact: true }).fill("직접 그린 그림입니다.");
  await page.getByLabel("영상·이미지 추가").setInputFiles({ name: "work.png", mimeType: "image/png", buffer: Buffer.from("fixture bytes") });
  await expect(page.getByRole("button", { name: "선생님께 제출" })).toBeDisabled();
  await expect(page.getByText("work.png 업로드 완료")).toBeVisible();
  await page.getByLabel("영상·이미지 설명", { exact: true }).fill("파란 우주선 그림");
  await page.getByRole("button", { name: "선생님께 제출" }).click();
  await expect(page.getByRole("dialog")).toContainText("확인 대기");
  expect(mutations.find(item => item.path.endsWith("/works"))?.body).toMatchObject({ mediaUploadId: 801, mediaUrl: null });
});

test("충돌은 성공으로 닫지 않고 입력을 보존한다", async ({ page }) => {
  await portfolioMock(page, { conflict: true }); await openPortfolio(page);
  await page.getByRole("button", { name: `${sample.title} 상세 보기` }).click(); await page.getByRole("button", { name: "작품 수정", exact: true }).click();
  await page.getByLabel("제목", { exact: true }).fill("보존할 제목"); await page.getByRole("button", { name: "수정하고 제출" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible(); await expect(page.getByLabel("제목", { exact: true })).toHaveValue("보존할 제목");
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) test(`작품 목록과 작성 패널 ${viewport.width} 접근성과 배치`, async ({ page }) => {
  await page.setViewportSize(viewport); await portfolioMock(page); await openPortfolio(page);
  await expect(page.getByRole("button", { name: `${sample.title} 상세 보기` })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ animations: "disabled", path: reviewCapture(`493-portfolio/list-${viewport.width}.png`), fullPage: true });
  await page.getByRole("button", { name: "프로젝트 올리기" }).click();
  await page.getByLabel("제목", { exact: true }).fill("아주 긴 한국어 제목으로도 작품 작성 패널과 인접 입력 요소의 너비가 넘치지 않는지 확인하는 프로젝트");
  await expect.poll(() => page.getByRole("dialog").evaluate(element => {
    const title = element.querySelector<HTMLInputElement>('input[id$="-title"]')!.getBoundingClientRect();
    const description = element.querySelector('textarea')!.getBoundingClientRect();
    return Math.max(Math.abs(title.x - description.x), Math.abs(title.width - description.width));
  })).toBeLessThan(2);
  await page.screenshot({ animations: "disabled", path: reviewCapture(`493-portfolio/editor-${viewport.width}.png`), fullPage: true });
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "닫기", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0); await expect(page.getByRole("button", { name: "프로젝트 올리기" })).toBeFocused();
});

test("관리자 직접 URL은 역할 기본 화면으로 돌아간다", async ({ page }) => {
  await page.goto("/portfolio"); await loginAs(page, "관리자"); await expect(page).toHaveURL(/\/dashboard$/);
});

async function componentHarness(page: Page, mode: "review" | "proxy") {
  await page.route("**/__portfolio_components?*", route => route.fulfill({ contentType: "text/html", body: '<!doctype html><html lang="ko"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="root"></main><script type="module">import RefreshRuntime from "/@react-refresh"; RefreshRuntime.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => type => type; window.__vite_plugin_react_preamble_installed__ = true; await import("/tests/e2e/support/portfolio-harness.tsx");</script></body></html>' }));
  await page.goto(`/__portfolio_components?${mode}`);
}

test("독립 강사 검토 영역은 대리 업로더를 표시하고 사유 없는 수정 요청을 막는다", async ({ page }) => {
  await componentHarness(page, "review"); await page.getByRole("button", { name: "고쳐 달라고 하기", exact: true }).click();
  await expect(page.getByLabel("학생에게 요청할 수정 내용")).toBeFocused();
  await expect(page.getByRole("button", { name: "확인하고 공개" })).toHaveCount(0);
  await expect(page.getByText("Young 대리 등록")).toBeVisible();
  await page.getByRole("button", { name: "수정 요청", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("수정할 내용을 적어 주세요");
  await page.getByLabel("학생에게 요청할 수정 내용").fill("게임 방법을 설명해 주세요.");
  await page.screenshot({ animations: "disabled", path: reviewCapture("493-portfolio/teacher-review-request-changes.png") });
  await page.getByRole("button", { name: "수정 요청", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { calls: unknown[] }).calls)).toMatchObject([{ decision: "REQUEST_CHANGES", reviewNote: "게임 방법을 설명해 주세요." }]);
});

test("대리 등록에서 공개 체크 후에도 작성 내용 저장은 초안 명령이다", async ({ page }) => {
  await componentHarness(page, "proxy");
  await page.getByLabel("제목", { exact: true }).fill("대신 올리는 작품");
  await page.getByLabel("작품 설명", { exact: true }).fill("학생이 만든 작품입니다.");
  await page.getByLabel("작품 링크", { exact: false }).fill("https://scratch.mit.edu/projects/123");
  await page.getByRole("checkbox").check();
  await page.screenshot({ animations: "disabled", path: reviewCapture("493-portfolio/proxy-editor.png") });
  await page.getByRole("button", { name: "작성 내용 저장" }).click();
  expect(await page.evaluate(() => (window as unknown as { calls: unknown[] }).calls)).toMatchObject([{ studentId: "4", publish: false }]);
});

test("대표 작품 변경과 내리기는 서버 응답 뒤 상태에 반영된다", async ({ page }) => {
  const mutations = await portfolioMock(page); await openPortfolio(page);
  await page.getByRole("button", { name: `${sample.title} 상세 보기` }).click();
  await page.getByRole("button", { name: "대표 작품 해제", exact: true }).click();
  await expect(page.getByRole("button", { name: "대표 작품으로 지정" })).toBeVisible();
  await page.getByRole("button", { name: "작품 내리기", exact: true }).click();
  await expect(page.getByText("작품을 내리면 보호자에게 보이지 않고", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "내리기 확인" }).click();
  await expect(page.getByRole("dialog")).toContainText("내려둠");
  expect(mutations.map(item => item.body)).toEqual([{ version: 2, featured: false }, { version: 3 }]);
});

test("초안 저장 뒤 제출 실패는 입력과 저장 ID를 보존하여 중복 생성 없이 재시도한다", async ({ page }) => {
  const mutations = await portfolioMock(page, { submitFailure: true }); await openPortfolio(page);
  await page.getByRole("button", { name: "프로젝트 올리기" }).click();
  await page.getByLabel("제목", { exact: true }).fill("재시도할 작품");
  await page.getByLabel("작품 설명", { exact: true }).fill("작품 설명입니다.");
  await page.getByLabel("작품 링크", { exact: false }).fill("https://scratch.mit.edu/projects/123");
  await page.getByRole("button", { name: "선생님께 제출" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("작성 내용은 저장했지만 제출하지 못했어요");
  await expect(page.getByLabel("제목", { exact: true })).toHaveValue("재시도할 작품");
  await page.getByRole("button", { name: "선생님께 제출" }).click();
  await expect(page.getByRole("dialog")).toContainText("확인 대기");
  expect(mutations.filter(item => item.path.endsWith("/works"))).toHaveLength(1);
  expect(mutations.filter(item => item.path.endsWith("/works/902"))).toHaveLength(1);
});

test("학생 홈은 실제 조회한 작품 요약에서 전체 목록으로 연결한다", async ({ page }) => {
  await portfolioMock(page); await page.goto("/dashboard"); await loginAs(page, "샘플학생01");
  await expect(page.getByRole("button", { name: `${sample.title} 상세 보기` })).toBeVisible();
  await page.screenshot({ animations: "disabled", path: reviewCapture("493-portfolio/student-home.png"), fullPage: true });
  await page.getByRole("button", { name: "전체 보기", exact: true }).click();
  await expect(page).toHaveURL(/\/portfolio$/);
});

test("업로드 실패는 임시 파일을 폐기하고 같은 파일 재선택으로 복구한다", async ({ page }) => {
  const mutations = await portfolioMock(page, { uploadFailure: true }); await openPortfolio(page);
  await page.getByRole("button", { name: "프로젝트 올리기" }).click();
  await page.getByLabel("제목", { exact: true }).fill("다시 올리는 영상");
  const input = page.getByLabel("영상·이미지 추가", { exact: false });
  const file = { name: "demo.webm", mimeType: "video/webm", buffer: Buffer.from("test upload") };
  await input.setInputFiles(file);
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("파일 업로드를 완료하지 못했어요");
  await expect(page.getByLabel("제목", { exact: true })).toHaveValue("다시 올리는 영상");
  expect(mutations.some(item => item.path.endsWith("/revoke"))).toBe(true);
  expect(mutations.some(item => item.path.endsWith("/complete"))).toBe(false);
  await input.setInputFiles(file);
  await expect(page.getByText("demo.webm 업로드 완료")).toBeVisible();
  expect(mutations.filter(item => item.path.endsWith("/media-uploads"))).toHaveLength(2);
  expect(mutations.filter(item => item.path.endsWith("/complete"))).toHaveLength(1);
});

test("작품 목록은 상태·첨부 유형 필터와 실제 전체 건수, 머리 요약을 보여 준다", async ({ page }) => {
  await portfolioMock(page, { works: [
    { id: 911, title: "고양이 미로", tool: "SCRATCH", status: "APPROVED", mediaType: "NONE", sourceUrl: "https://scratch.mit.edu/projects/1" },
    { id: 912, title: "숫자 맞히기 게임", tool: "TURTLE", status: "SUBMITTED", mediaType: "VIDEO", mediaUrl: "https://media.example.test/a.webm", mediaAltText: "실행 화면" },
    { id: 913, title: "내 소개 카드", tool: "TKINTER", status: "CHANGES_REQUESTED", mediaType: "NONE", sourceUrl: "https://github.com/example/card", reviewNote: "실행 영상을 올려 주세요." },
    { id: 914, title: "별 패턴", tool: "TURTLE", status: "APPROVED", mediaType: "IMAGE", mediaUrl: "https://media.example.test/star.png", mediaAltText: "별 그림" },
  ] });
  await openPortfolio(page);
  await expect(page.getByText("작품 4개확인 대기 1개수정 요청 1개")).toBeVisible();
  const status = page.getByRole("group", { name: "작품 상태" }); const media = page.getByRole("group", { name: "첨부 유형" });
  await expect(status.getByRole("button")).toHaveText(["전체4", "확인 대기1", "수정 요청1", "공개됨2"]);
  await expect(media.getByRole("button")).toHaveText(["전체4", "영상1", "이미지1", "링크만2"]);
  await status.getByRole("button", { name: /^공개됨/ }).click();
  await expect(status.getByRole("button", { name: /^공개됨/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: /상세 보기$/ })).toHaveCount(2);
  // 다른 필터의 건수는 고른 상태 안에서 다시 센다.
  await expect(media.getByRole("button")).toHaveText(["전체2", "이미지1", "링크만1"]);
  await media.getByRole("button", { name: /^이미지/ }).click();
  await expect(page.getByRole("button", { name: /상세 보기$/ })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "별 패턴 상세 보기" })).toBeVisible();
  // 0건인 선택지는 숨겨 빈 결과로 가는 조합을 만들지 않는다.
  await expect(status.getByRole("button")).toHaveText(["전체1", "공개됨1"]);
  await status.getByRole("button", { name: /^전체/ }).click(); await media.getByRole("button", { name: /^전체/ }).click();
  await expect(page.getByRole("button", { name: /상세 보기$/ })).toHaveCount(4);
  // 실행 지원 계약이 없는 도구는 영상이 없을 때 실행 버튼 대신 빠진 근거를 알린다.
  await page.getByRole("button", { name: "내 소개 카드 상세 보기" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "실행 영상으로 보기" })).toBeVisible();
  await expect(dialog.getByRole("status")).toContainText("실행 영상이 아직 없어요.");
  await expect(dialog.getByRole("link", { name: "코드 열기 (새 창)" })).toHaveAttribute("rel", "noopener noreferrer");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "고양이 미로 상세 보기" }).click();
  await expect(dialog.getByRole("heading", { name: "링크로 열기" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "스크래치에서 열기 (새 창)" })).toBeVisible();
  await expect(dialog.getByRole("status")).toHaveCount(0);
});

test("작품 올리기는 고른 도구에 맞춰 제출 방법과 보이는 방식을 안내한다", async ({ page }) => {
  await portfolioMock(page); await openPortfolio(page);
  await page.getByRole("button", { name: "프로젝트 올리기" }).click();
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "다른 도구 보기" }).click();
  await dialog.getByRole("radio", { name: "Streamlit" }).check();
  const guide = dialog.getByRole("region", { name: "Streamlit 작품 올리는 방법" });
  await expect(guide).toContainText("배포한 앱 주소를 붙여 넣어요. API 키 같은 비밀값은 코드와 설명에 적지 않아요.");
  await dialog.getByRole("radio", { name: "PyQt" }).check();
  await expect(dialog.getByRole("region", { name: "PyQt 작품 올리는 방법" })).toContainText("실행 화면을 녹화한 영상을 올려요.");
  await expect(dialog.getByText("코드 저장소 주소가 있으면 붙여 넣어요.")).toBeVisible();
});
