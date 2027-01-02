import { expect, loginAs, test } from "./support/core-flow-fixture";

test.beforeEach(async ({ page }) => {
  await page.goto("/students");
  await loginAs(page, "관리자");
});

test("여러 명 등록은 저장된 행과 결과가 불명확한 행을 다시 보내지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  const sent: string[] = [];
  await page.route("**/api/v1/students", route => {
    if (route.request().method() !== "POST") return route.fallback();
    const { name, grade } = route.request().postDataJSON();
    expect(grade).toBe(name === "등록학생1" ? "대4" : "초5");
    sent.push(name);
    if (sent.length === 2) return route.fulfill({ status: 400, json: {} });
    if (sent.length === 3) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { studentId: 100 + sent.length } });
  });
  await page.getByRole("button", { name: "학생 등록", exact: true }).click();
  await page.getByRole("button", { name: "여러 명 등록" }).click();
  const dialog = page.getByRole("dialog", { name: "여러 명 등록" });
  await dialog.getByRole("button", { name: "행 추가" }).click();
  for (const i of [1, 2, 3]) {
    await dialog.getByLabel(`${i}행 학생명`).fill(`등록학생${i}`);
    await dialog.getByLabel(`${i}행 학년`).selectOption(i === 1 ? "대4" : "초5");
    await dialog.getByLabel(`${i}행 대표 보호자 연락처`).fill(`010-0000-333${i}`);
    await dialog.getByLabel(`${i}행 최초 반`).selectOption("46007");
  }
  const save = dialog.getByRole("button", { name: "한 번에 등록" });
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("2행");
  await expect(dialog.getByRole("alert")).toContainText("3행 등록 여부");
  await expect(dialog.getByLabel("1행 학생명")).toBeDisabled();
  await expect(dialog.getByLabel("2행 학생명")).toHaveValue("등록학생2");
  await expect(dialog.getByLabel("3행 학생명")).toBeDisabled();
  await save.click();
  await expect(dialog.getByLabel("2행 학생명")).toBeDisabled();
  await expect(dialog.getByRole("alert")).toContainText("3행");
  expect(sent).toEqual(["등록학생1", "등록학생2", "등록학생3", "등록학생2"]);
});

test("전체 정보에서 키보드로 한 행만 수정하면 해당 학생만 저장한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const sent: string[] = [];
  await page.route("**/api/v1/students/*", route => {
    if (route.request().method() !== "PUT") return route.fallback();
    sent.push(route.request().postDataJSON().name);
    return route.fulfill({ status: 204 });
  });
  await page.getByRole("button", { name: "전체 정보", exact: true }).click();
  await page.getByRole("button", { name: "수정하기", exact: true }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "학생 정보 수정" });
  await dialog.getByLabel("1행 학생명").fill("수정학생");
  await page.keyboard.press("Tab");
  await expect(dialog.getByLabel("1행 학교")).toBeFocused();
  await dialog.getByRole("button", { name: "변경 저장" }).press("Enter");
  await expect(dialog).toBeHidden();
  expect(sent).toEqual(["수정학생"]);
});

test("보호자만 저장에 실패하면 다른 보호자와 입력을 유지하고 실패한 부분만 재시도한다", async ({ page }) => {
  let profiles = 0;
  let guardians = 0;
  await page.route("**/api/v1/students/4", route => {
    if (route.request().method() !== "PUT") return route.fallback();
    profiles++;
    expect(route.request().postDataJSON()).toMatchObject({ name: "변경학생", memo: "내부 메모" });
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/students/4/guardians", route => {
    guardians++;
    expect(route.request().postDataJSON().guardians).toMatchObject([
      { guardianId: 41, phone: "010-0000-1111" }, { guardianId: 42, contactMemo: "저녁 연락" },
    ]);
    return guardians === 1 ? route.fulfill({ status: 400, json: {} }) : route.fulfill({ status: 204 });
  });
  await page.getByRole("button", { name: "전체 정보", exact: true }).click();
  await page.getByRole("button", { name: "수정하기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "학생 정보 수정" });
  await dialog.getByLabel("1행 학생명").fill("변경학생");
  await dialog.getByLabel("1행 대표 보호자 연락처").fill("010-0000-1111");
  const save = dialog.getByRole("button", { name: "변경 저장" });
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("1행 기본정보는 저장했습니다");
  await save.click();
  await expect(dialog).toBeHidden();
  expect(profiles).toBe(1);
  expect(guardians).toBe(2);
});

test("세 화면 너비에서 등록 표만 가로로 스크롤하고 중복 행은 전송 전에 표시한다", async ({ page }) => {
  await page.getByRole("button", { name: "학생 등록", exact: true }).click();
  await page.getByRole("button", { name: "여러 명 등록" }).click();
  const dialog = page.getByRole("dialog", { name: "여러 명 등록" });
  for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    const save = dialog.getByRole("button", { name: "한 번에 등록" });
    await expect(save).toBeInViewport();
    const bounds = await dialog.getByRole("table").evaluate(table => {
      const scroll = table.parentElement!;
      return { overflow: getComputedStyle(scroll).overflowX, scrollable: scroll.scrollWidth > scroll.clientWidth,
        fits: scroll.getBoundingClientRect().right <= window.innerWidth };
    });
    expect(bounds).toEqual({ overflow: "auto", scrollable: true, fits: true });
  }
  for (const i of [1, 2]) {
    await dialog.getByLabel(`${i}행 학생명`).fill("중복학생");
    await dialog.getByLabel(`${i}행 학년`).selectOption("초5");
    await dialog.getByLabel(`${i}행 대표 보호자 연락처`).fill("010-0000-3333");
    await dialog.getByLabel(`${i}행 최초 반`).selectOption("46007");
  }
  await dialog.getByRole("button", { name: "한 번에 등록" }).click();
  await expect(dialog.getByRole("alert")).toContainText("1행 같은 이름");
  await expect(dialog.getByRole("alert")).toContainText("2행 같은 이름");
});
