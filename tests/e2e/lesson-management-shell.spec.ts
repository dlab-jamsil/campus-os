import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { mockLearningSummary } from "./support/learning-summary-mock";

const collection = "파이썬 기초 학습 순서";

test("탭 URL과 뒤로 가기·새로고침, 미저장 변경 버리기를 지원한다", async ({ page }) => {
  await page.goto("/lessons?collection=601"); await loginAs(page, "관리자");
  const header = page.getByRole("heading", { name: collection, exact: true });
  const before = await header.boundingBox();
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await expect(page).toHaveURL(/tab=settings/);
  await page.getByLabel("교안 제목", { exact: true }).fill("버릴 초안");
  await expect(page.getByRole("button", { name: "교안 설정 · 저장하지 않음" })).toBeVisible();
  await page.getByRole("button", { name: "학습 현황", exact: true }).click();
  const guard = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  await expect(guard).toHaveAccessibleDescription("이동하면 입력한 내용이 사라져요.");
  await guard.getByRole("button", { name: "이동하기", exact: true }).click();
  await expect(page).toHaveURL(/tab=learning/);
  expect(await header.boundingBox()).toEqual(before);
  await page.reload();
  await expect(page.getByRole("button", { name: "학습 현황", exact: true })).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page.getByLabel("교안 제목", { exact: true })).toHaveValue(collection);
  await page.goBack();
  await expect(page.getByRole("button", { name: "목차", exact: true })).toHaveAttribute("aria-current", "page");
  await page.goto("/lessons?collection=601&view=learning");
  await expect(page).toHaveURL(/collection=601&tab=learning$/);
});

test("챕터 더보기는 키보드로 열고 이동·닫기·이름과 순서를 저장한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/lessons?collection=601"); await loginAs(page, "관리자");
  const more = page.getByRole("button", { name: /객체지향.*더보기/ });
  await more.focus(); await page.keyboard.press("Space");
  await expect(more).toHaveAttribute("aria-haspopup", "menu");
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("menuitem", { name: "제목 바꾸기" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "아래로 옮기기" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("menuitem", { name: "제목 바꾸기" })).toBeFocused();
  await page.keyboard.press("Escape"); await expect(more).toBeFocused();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Enter"); await page.keyboard.press("Enter");
  await page.getByLabel("챕터 제목", { exact: true }).fill("객체와 클래스");
  await page.getByRole("button", { name: "제목 저장" }).click();
  const renamed = page.getByRole("button", { name: "객체와 클래스 더보기" });
  await renamed.click(); await page.getByRole("menuitem", { name: "아래로 옮기기" }).click();
  const rows = page.getByRole("region", { name: "챕터 목차" }).getByRole("listitem");
  await expect(rows.first()).toContainText("반복문 프로젝트");
  expect(mock.getLessonCollectionMutations().at(-1)?.lessonIds).toEqual([202, 201]);
  await page.reload(); await expect(rows.last()).toContainText("객체와 클래스");
});

for (const state of ["unlinked", "private", "default", "class", "unpublished"] as const) test(`학습 빈 상태: ${state}`, async ({ page }) => {
  await mockLearningSummary(page, { chapters: [{ chapterId: 201, title: "파이썬 기초", unitIds: [401] }], students: [] });
  const opened = state === "class" ? [{ classId: 46007, className: "토요 파이썬" }] : [];
  const studentDefault = state === "default" || state === "unpublished";
  await page.route("**/api/v1/academic/courses/71/lesson-collections", route => route.fulfill({ json: { courseId: 71, classId: null, version: 1, links: state === "unlinked" ? [] : [{ collectionId: 601, title: collection, published: state !== "unpublished", sequence: 1, studentDefault, classOpened: state === "class", openedClassIds: opened.map(item => item.classId), openedClasses: opened, chapterCount: 1 }] } }));
  await page.route("**/api/v1/lesson-collections/601/course-links", route => route.fulfill({ json: { collectionId: 601, items: state === "unlinked" ? [] : [{ courseId: 71, courseName: "Python C1", track: null, sequence: 1, studentDefault, openedClasses: opened }] } }));
  await page.goto("/lessons?collection=601&tab=settings"); await loginAs(page, "관리자");
  if (state === "unpublished") {
    await page.getByRole("button", { name: "교안 비공개로 전환" }).click();
    await expect(page.getByText("게시 전", { exact: true })).toBeVisible();
  }
  const linked = page.getByRole("region", { name: "연결된 과정", exact: true });
  await expect(linked).toContainText(state === "unlinked" ? "아직 연결된 과정이 없습니다" : "연결된 과정 1개");
  await page.getByRole("button", { name: "학습 현황", exact: true }).click();
  const empty = page.getByRole("region", { name: "학습 기록 안내" });
  await expect(empty.getByRole("heading", { name: "아직 학습 기록이 없습니다" })).toBeVisible();
  const visible = state === "default" || state === "class";
  await expect(empty.getByText("완료", { exact: true })).toHaveCount(state === "unlinked" ? 0 : visible ? 2 : 1);
  await expect(empty.getByRole("link", { name: "과정에 연결하기" })).toHaveCount(state === "unlinked" ? 1 : 0);
  await expect(empty.getByRole("link", { name: "공개 설정 열기" })).toHaveCount(visible ? 0 : 1);
  if (visible) await expect(empty).toContainText("학생이 아직 열어보지 않았습니다");
  else {
    await empty.getByRole("link").first().click();
    await expect(page).toHaveURL(/view=links&focus=601/);
    if (state !== "unlinked") await expect(page.getByRole("complementary", { name: "선택 연결 상세" })).toContainText(collection);
  }
});

for (const width of [1280, 390]) test(`${width}px 관리 화면의 행 정렬과 최종 상태`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/lessons?collection=601"); await loginAs(page, "관리자");
  const rows = page.getByRole("region", { name: "챕터 목차" }).getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await page.getByRole("checkbox", { name: /선택$/ }).first().check();
  await page.getByRole("checkbox", { name: /선택$/ }).last().check();
  const boxes = await rows.evaluateAll(elements => elements.map(element => {
    const row = element.getBoundingClientRect();
    // 첫 줄의 선택·번호·제목·더보기는 세로 가운데가 맞고, 넓은 화면에서는 구성·학생 완료·검토 칸도 같은 줄입니다.
    const metrics = element.querySelector("[data-label]")?.parentElement;
    const wide = metrics ? getComputedStyle(metrics).display === "contents" : false;
    const firstLine = [element.children[0], element.children[1], element.children[2], element.children[4], ...(wide && metrics ? [...metrics.children] : [])];
    const all = [...element.children, ...(metrics ? [...metrics.children] : [])].filter(child => child !== metrics);
    const center = (child: Element) => { const rect = child.getBoundingClientRect(); return rect.y + rect.height / 2; };
    const lineCenter = center(element.children[2]);
    return { height: row.height, right: row.right, offsets: firstLine.map(child => Math.abs(center(child) - lineCenter)), rights: all.map(child => child.getBoundingClientRect().right) };
  }));
  expect(boxes[0].height).toBe(boxes[1].height);
  for (const row of boxes) {
    for (const offset of row.offsets) expect(offset).toBeLessThan(1);
    for (const right of row.rights) expect(right).toBeLessThanOrEqual(row.right);
  }
  await page.getByRole("button", { name: /객체지향.*더보기/ }).click();
  await expect(page.getByRole("menuitem", { name: "제목 바꾸기" })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await expect(page.getByRole("region", { name: "연결된 과정", exact: true })).toContainText("아직 연결된 과정이 없습니다");
  await mockLearningSummary(page, { chapters: [{ chapterId: 201, title: "파이썬 기초", unitIds: [401] }], students: [] });
  await page.getByRole("button", { name: "학습 현황", exact: true }).click();
  await expect(page.getByRole("region", { name: "학습 기록 안내" }).getByText("필요", { exact: true })).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("연결 과정은 교안 기준 한 번의 조회로 받고 세 이름까지만 요약하며 실패를 재시도한다", async ({ page }) => {
  let failRequests = true; const requests: string[] = []; const perCourse: string[] = [];
  await page.route(/\/api\/v1\/academic\/courses\/\d+\/lesson-collections$/, route => { perCourse.push(route.request().url()); return route.fallback(); });
  await page.route("**/api/v1/lesson-collections/601/course-links", route => {
    requests.push(route.request().url());
    if (failRequests) return route.fulfill({ status: 500, json: {} });
    return route.fulfill({ json: { collectionId: 601, items: [1, 2, 3, 4].map(index => ({ courseId: 70 + index, courseName: `파이썬 과정 ${index}`, track: "파이썬", sequence: 1, studentDefault: index === 1, openedClasses: [] })) } });
  });
  await page.goto("/lessons?collection=601&tab=settings"); await loginAs(page, "관리자");
  const linked = page.getByRole("region", { name: "연결된 과정", exact: true });
  await expect(linked.getByRole("alert")).toBeVisible();
  await expect(linked).not.toContainText("아직 연결된 과정이 없습니다");
  failRequests = false;
  await linked.getByRole("button", { name: "다시 확인" }).click();
  await expect(linked).toContainText("연결된 과정 4개");
  await expect(linked).toContainText("파이썬 과정 1 · 파이썬 과정 2 · 파이썬 과정 3 외 1개");
  await expect(linked).not.toContainText("파이썬 과정 4");
  // 과정 수만큼 연결을 따로 부르지 않습니다(운영 34과정 → 1요청).
  expect(perCourse).toEqual([]);
  await page.getByRole("button", { name: "목차", exact: true }).click();
  await expect(page.getByTestId("collection-summary")).toContainText("파이썬 과정 1 외 3개 과정 · 과정 수강생 공개");
});

for (const role of ["관리자", "Young 강사"]) test(`${role}의 교안이 하나일 때 학습 현황은 바로 열리고 편집 탭을 유지한다`, async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: ["MATERIALS_EDIT"] });
  await page.goto("/lessons"); await loginAs(page, role);
  await page.getByRole("button", { name: "학습 현황", exact: true }).click();
  await expect(page).toHaveURL(/collection=601&tab=learning/);
  await expect(page.getByRole("navigation", { name: "교안 화면", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await expect(page.getByLabel("교안 제목", { exact: true })).toBeEditable();
  await page.getByRole("button", { name: "목차", exact: true }).click();
  await expect(page.getByRole("button", { name: "챕터 추가", exact: true })).toBeEnabled();
});

test("교안이 여러 개면 학습 현황을 볼 교안을 직접 선택한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: ["MATERIALS_EDIT"] });
  await page.route("**/api/v1/lesson-collections?*", route => route.fulfill({ json: {
    content: [602, 601].map((id, displayOrder) => ({
      id, courseId: 71, title: id === 601 ? collection : "다른 교안", summary: "", displayOrder,
      published: true, version: 2, items: [],
    })), page: 0, size: 100, totalElements: 2, totalPages: 1,
  } }));
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "학습 현황", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "학습 현황을 볼 교안 선택" });
  await expect(picker.getByRole("button", { name: "다른 교안" })).toBeVisible();
  await picker.getByRole("button", { name: collection, exact: true }).click();
  await expect(page).toHaveURL(/collection=601&tab=learning/);
});
