import { objectiveDraft, objectiveHandler } from "../api/fixtures/objectives";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { mockLearningSummary, scaleLearningFixture } from "./support/learning-summary-mock";

const scale = scaleLearningFixture(140, 24, 9);
const capture = process.env.CAPTURE_LEARNING_OVERVIEW;
const heights: Record<string, number> = {};
const documentHeight = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollHeight);
// 탭 라벨 "검토 n"용 챕터 지표 요청(size=1)이 진도표 요청과 섞이므로 진도표 요청만 고른다.
const tableRequest = (summary: URLSearchParams[]) => summary.filter(params => params.get("size") !== "1").at(-1);

for (const width of [1440, 390]) test(`${width}px 학습 현황은 검토 큐와 주의 학생을 먼저 보이고 진도표를 25명씩 나눈다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  const requests = await mockLearningSummary(page, { ...scale, collectionTitle: "파이썬 기초 학습 순서" });
  await page.goto("/lessons?collection=601&tab=learning"); await loginAs(page, "관리자");
  const queue = page.getByRole("region", { name: "검토 대기 답안", exact: true });
  const attention = page.getByRole("region", { name: "주의 학생", exact: true });
  await expect(queue.getByRole("listitem")).toHaveCount(5);
  await expect(attention.getByRole("listitem")).toHaveCount(5);
  await expect(page.getByRole("combobox", { name: "교안", exact: true })).toHaveCount(0);
  // 첫 화면 안에 검토 큐와 주의 학생이 들어온다.
  const fold = width === 390 ? 844 : 900;
  expect((await queue.boundingBox())!.y).toBeLessThan(fold);
  if (width === 1440) {
    const [left, right] = [await queue.boundingBox(), await attention.boundingBox()];
    expect(Math.abs(left!.y - right!.y)).toBeLessThan(1);
    expect(left!.x).toBeLessThan(right!.x);
  }
  const table = page.getByRole("region", { name: "학생별 챕터 진도표", exact: true });
  await expect(table.getByRole("row")).toHaveCount(26);
  await expect(page.getByRole("navigation", { name: "진도표 페이지" })).toContainText("1–25 / 140명");
  expect(tableRequest(requests.summary)?.get("sort")).toBe("RISK");
  expect(tableRequest(requests.summary)?.get("size")).toBe("25");
  // 위험순: 미시작이 먼저 온다.
  await expect(table.getByRole("row").nth(1)).toContainText("미시작");
  // 농도 칸은 색만이 아니라 이름으로도 읽힌다.
  await expect(table.getByRole("img").first()).toHaveAttribute("aria-label", /^파이썬 개념 1: (시작 전|완료|\d+% 완료)/);
  // 가로 스크롤은 표 안에서만 일어나고 머리글·학생 열은 고정된다.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const scroller = await table.evaluate(element => ({ scroll: element.scrollWidth > element.clientWidth, vertical: element.scrollHeight > element.clientHeight }));
  expect(scroller.scroll).toBe(true);
  const firstName = table.getByRole("rowheader").first();
  const header = table.getByRole("columnheader").first();
  const before = { name: await firstName.boundingBox(), header: await header.boundingBox() };
  await table.evaluate(element => { element.scrollLeft = 400; element.scrollTop = 300; });
  expect((await header.boundingBox())!.y).toBeCloseTo(before.header!.y, 0);
  expect((await table.getByRole("rowheader").nth(8).boundingBox())!.x).toBeCloseTo(before.name!.x, 0);
  await table.evaluate(element => { element.scrollLeft = 0; element.scrollTop = 0; });
  if (capture) await page.screenshot({ path: `${capture}/learning-${width}.png`, fullPage: false });
  heights[`${width}`] = await documentHeight(page);

  await page.getByRole("button", { name: "다음", exact: true }).last().click();
  await expect(page.getByRole("navigation", { name: "진도표 페이지" })).toContainText("26–50 / 140명");
  expect(tableRequest(requests.summary)?.get("page")).toBe("1");
  await page.getByLabel("진도표 정렬", { exact: true }).selectOption("NAME");
  await expect(page.getByRole("navigation", { name: "진도표 페이지" })).toContainText("1–25 / 140명");
  await expect(table.getByRole("rowheader").first()).toContainText("학생001");

  // 학생 상세는 오른쪽 패널(모바일은 시트)로 열리고 닫으면 포커스가 돌아온다.
  const trigger = table.getByRole("button", { name: "학생002", exact: true });
  await trigger.click();
  const panel = page.getByRole(width === 390 ? "dialog" : "region", { name: "학생002", exact: true });
  await expect(panel.getByRole("heading", { name: "학생002" })).toBeFocused();
  await expect(panel.getByRole("region", { name: "챕터 진도" }).getByRole("listitem").first()).toBeVisible();
  expect(requests.detail.at(-1)).toBe("7001");
  if (width === 1440) {
    const [tableBox, panelBox] = [await table.boundingBox(), await panel.boundingBox()];
    expect(panelBox!.x).toBeGreaterThanOrEqual(tableBox!.x + tableBox!.width - 1);
  }
  heights[`${width}-student`] = await documentHeight(page);
  if (capture) await page.screenshot({ path: `${capture}/learning-student-${width}.png`, fullPage: false });
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await panel.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(trigger).toBeFocused();
  console.log(`learning-overview heights ${width}: ${JSON.stringify(heights)}`);
});

test("반 필터는 요약과 검토 큐를 같은 반으로 좁히고 큐 실패를 다시 불러온다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const small = scaleLearningFixture(12, 4, 2);
  const option = "46007";
  const students = small.students.map((student, index) => index % 3 === 0 ? { ...student, classId: Number(option), className: "토요 파이썬" } : student);
  const requests = await mockLearningSummary(page, { chapters: small.chapters, students, failQueue: true });
  await page.goto("/lessons?collection=601&tab=learning"); await loginAs(page, "관리자");
  const select = page.getByRole("combobox", { name: "수업", exact: true });
  const queue = page.getByRole("region", { name: "검토 대기 답안", exact: true });
  await expect(queue.getByRole("alert")).toBeVisible();
  requests.failQueue = false;
  await queue.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(queue.getByRole("alert")).toHaveCount(0);
  await select.selectOption(option);
  await expect(page.getByRole("navigation", { name: "진도표 페이지" })).toContainText("/ 4명");
  expect(tableRequest(requests.summary)?.get("classId")).toBe(option);
  expect(requests.queue.at(-1)?.get("classId")).toBe(option);
  for (const text of await page.getByRole("region", { name: "학생별 챕터 진도표" }).getByRole("rowheader").allTextContents()) expect(text).toContain("토요 파이썬");
  await page.getByLabel("학생 이름 검색", { exact: true }).fill("학생010");
  await expect(page.getByRole("navigation", { name: "진도표 페이지" })).toContainText("/ 1명");
  expect(tableRequest(requests.summary)?.get("query")).toBe("학생010");
});

for (const width of [1280, 768, 390]) test(`${width}px 풀이 요약에서 평가지표와 실제 답안을 확인한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
  const { chapters, students } = scaleLearningFixture(2, 1);
  chapters[0].chapterId = 201;
  const base = students[1].answers![0];
  students[1].answers = [
    { ...base, lessonId: 201 },
    { ...base, lessonId: 201, id: 9101, unitId: 5000, kind: "short", status: "CORRECT", answer: "range" },
    { ...base, lessonId: 201, id: 9102, unitId: 5002, kind: "short", status: "INCORRECT", answer: "반복 횟수는 6번" },
  ];
  await mockLearningSummary(page, { chapters, students });
  const handle = objectiveHandler();
  const url = new URL("http://mock/api/v1/lesson-collections/601/objectives");
  handle(url, "PUT", JSON.stringify({ items: [{ ...objectiveDraft, lessonIds: [201] }] }));
  await page.route("**/lesson-collections/601/objectives", route => route.fulfill(handle(url, "GET")));
  await page.goto("/lessons?collection=601&tab=learning"); await loginAs(page, "관리자");
  await page.getByRole("region", { name: "학생별 챕터 진도표" }).getByRole("button", { name: "학생002", exact: true }).click();
  const summary = page.getByRole("region", { name: "풀이 요약" });
  await expect(summary).toContainText("반복문을 사용한다 — 다시 살펴볼 부분 1건, 검토 대기 1건, 잘한 부분 1건");
  await page.screenshot({ path: `test-results/summary-${width}.png` });
  await summary.getByRole("button", { name: /단답형 오답/ }).press("Enter");
  await expect(page.getByRole("article").filter({ hasText: "반복 횟수는 6번" })).toBeFocused();
});
