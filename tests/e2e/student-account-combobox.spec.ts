import type { Page, Route } from "@playwright/test";
import { test, expect, loginWithCredentials, expectDialogFitsViewport } from "./support/core-flow-fixture";

type Student = { id: number; name: string; grade: string };
const directoryItem = ({ id, name, grade }: Student) => ({ studentId: id, name, grade, status: "ACTIVE", primaryGuardianRelationId: null, primaryGuardianId: null, primaryGuardianName: null, primaryGuardianPhone: null, activeEnrollments: [], progressSummaries: [], feedbackStatus: "DRAFT", latestMemo: null });
const pageOf = (students: Student[]) => ({ items: students.map(directoryItem), page: 0, size: 100, totalElements: students.length, totalPages: students.length ? 1 : 0 });
const STUDENTS: Student[] = [
  { id: 701, name: "검색학생", grade: "초4" },
  { id: 702, name: "검색학생", grade: "중1" },
  { id: 703, name: "다른학생", grade: "초6" },
];

/** keyword가 있는 학생 검색 요청만 handler로 보낸다. 빈 검색어 요청은 전체 목록을 돌려준다. */
async function mockStudentSearch(page: Page, handler: (keyword: string, route: Route) => Promise<void> | void) {
  const keywords: string[] = [];
  await page.route("**/api/v1/students?*", async (route) => {
    const keyword = new URL(route.request().url()).searchParams.get("keyword") ?? "";
    keywords.push(keyword);
    await handler(keyword, route);
  });
  await page.route("**/api/v1/accounts/students?*", (route) => route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } }));
  await page.route("**/api/v1/managed-accounts**", (route) => route.fulfill({ json: [] }));
  return { keywords };
}
const filterStudents = (keyword: string) => STUDENTS.filter((student) => student.name.includes(keyword));

async function openStudentAccountForm(page: Page) {
  await page.goto("/accounts");
  await loginWithCredentials(page, "admin");
  await page.goto("/accounts");
  await expect(page.getByRole("heading", { name: "계정 관리" })).toBeVisible();
  await page.getByRole("button", { name: "계정 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "계정 추가", exact: true });
  await expect(dialog.getByLabel("계정 역할")).toHaveValue("student");
  await expect(dialog.getByRole("combobox", { name: "학생 검색" })).toBeEditable();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  return dialog;
}

test("키보드만으로 학생을 검색·선택하고 계정을 만든다", async ({ page }) => {
  const search = await mockStudentSearch(page, (keyword, route) => route.fulfill({ json: pageOf(filterStudents(keyword)) }));
  let createdFor = "";
  await page.route("**/api/v1/accounts/students/by-student/*", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    createdFor = new URL(route.request().url()).pathname.split("/").at(-1)!;
    expect(route.request().postDataJSON()).toEqual({ loginId: "student-key" });
    return route.fulfill({ status: 201, json: { accountId: 990, studentId: Number(createdFor), loginId: "student-key", temporaryPassword: "054321", status: "ACTIVE", version: 0 } });
  });
  const dialog = await openStudentAccountForm(page);
  // 학생 검색과 선택은 입력칸 하나로 합쳐져 있고, 남은 native select는 계정 역할뿐이다.
  await expect(dialog.locator("select")).toHaveCount(1);
  await expect(dialog.getByLabel("학생 선택")).toHaveCount(0);

  const combobox = dialog.getByRole("combobox", { name: "학생 검색" });
  for (let step = 0; step < 6 && !(await combobox.evaluate((element) => element === document.activeElement)); step += 1) await page.keyboard.press("Tab");
  await expect(combobox).toBeFocused();
  await page.keyboard.type("검색");
  const list = dialog.getByRole("listbox", { name: "학생 검색" });
  await expect(list.getByRole("option")).toHaveCount(2);
  // 학년이 다른 동명이인에게는 학생 번호를 표시하지 않는다.
  await expect(list.getByRole("option").nth(0)).toHaveText(/검색학생\s*초4$/);
  await expect(list.getByRole("option").nth(1)).toHaveText(/검색학생\s*중1$/);
  expect(search.keywords.filter(Boolean).at(-1)).toBe("검색");
  expect(search.keywords).not.toContain("검");

  await page.keyboard.press("ArrowDown");
  await expect(combobox).toHaveAttribute("aria-activedescendant", await list.getByRole("option").nth(1).getAttribute("id") as string);
  // Esc는 목록만 닫고 모달은 남긴다.
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(combobox).toHaveAttribute("aria-expanded", "false");
  await expect(combobox).toHaveValue("검색");

  await page.keyboard.press("ArrowDown");
  await expect(list.getByRole("option")).toHaveCount(2);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  const chosen = dialog.getByRole("status").filter({ hasText: "검색학생" });
  await expect(chosen).toHaveText("검색학생 · 중1");
  const change = dialog.getByRole("button", { name: "선택한 학생 검색학생 변경" });
  await expect(change).toBeFocused();
  await expect(dialog.getByRole("combobox", { name: "학생 검색" })).toHaveCount(0);

  // 변경하면 검색어를 유지한 채 입력칸으로 돌아가고 다시 고를 수 있다.
  await page.keyboard.press("Enter");
  await expect(combobox).toBeFocused();
  await expect(combobox).toHaveValue("검색");
  await page.keyboard.press("ArrowDown");
  await expect(list.getByRole("option")).toHaveCount(2);
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(change).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(dialog.getByLabel("로그인 아이디")).toBeFocused();
  await page.keyboard.type("Student-Key");
  await page.keyboard.press("Enter");
  const secret = page.getByRole("dialog", { name: "1개 계정을 발급했습니다" });
  await expect(secret.getByLabel("student-key 임시 비밀번호")).toHaveText("054321");
  expect(createdFor).toBe("702");
});

test("늦게 도착한 이전 검색 응답은 목록을 덮어쓰지 않는다", async ({ page }) => {
  let releaseSlow: () => void = () => {};
  const slowGate = new Promise<void>((resolve) => { releaseSlow = resolve; });
  await mockStudentSearch(page, async (keyword, route) => {
    if (keyword === "검색") {
      await slowGate;
      await route.fulfill({ json: pageOf(filterStudents("검색")) }).catch(() => {});
      return;
    }
    await route.fulfill({ json: pageOf(filterStudents(keyword)) });
  });
  const dialog = await openStudentAccountForm(page);
  const combobox = dialog.getByRole("combobox", { name: "학생 검색" });
  await combobox.click();
  await combobox.pressSequentially("검색");
  await expect(dialog.getByText("학생을 불러오는 중…")).toBeVisible();
  await page.waitForTimeout(400);
  await combobox.fill("다른");
  const list = dialog.getByRole("listbox", { name: "학생 검색" });
  await expect(list.getByRole("option")).toHaveCount(1);
  releaseSlow();
  await page.waitForTimeout(300);
  await expect(list.getByRole("option")).toHaveCount(1);
  await expect(list.getByRole("option")).toContainText("다른학생");
});

test("불러오는 중·결과 없음·실패와 다시 불러오기를 목록 안에 보여 준다", async ({ page }) => {
  let failNext = false;
  let releaseLoading: () => void = () => {};
  const loadingGate = new Promise<void>((resolve) => { releaseLoading = resolve; });
  await mockStudentSearch(page, async (keyword, route) => {
    if (keyword === "느린") { await loadingGate; return route.fulfill({ json: pageOf([]) }).catch(() => {}); }
    if (keyword === "실패" && failNext) { failNext = false; return route.fulfill({ status: 500, json: {} }); }
    return route.fulfill({ json: pageOf(keyword === "실패" ? [{ id: 709, name: "실패후학생", grade: "초3" }] : filterStudents(keyword)) });
  });
  const dialog = await openStudentAccountForm(page);
  const combobox = dialog.getByRole("combobox", { name: "학생 검색" });
  const createButton = dialog.getByRole("button", { name: "학생 계정 만들기" });

  await combobox.fill("느린");
  await expect(dialog.getByRole("status").filter({ hasText: "학생을 불러오는 중…" })).toBeVisible();
  await expect(combobox).toHaveAttribute("aria-busy", "true");
  releaseLoading();
  const list = dialog.getByRole("listbox", { name: "학생 검색" });
  await expect(list).toContainText("조건에 맞는 학생이 없습니다. 학생 관리에서 등록 여부를 확인해 주세요.");
  await expect(createButton).toBeDisabled();

  failNext = true;
  await combobox.fill("실패");
  const failure = dialog.getByRole("alert").filter({ hasText: "학생을 불러오지 못했습니다." });
  await expect(failure).toBeVisible();
  // 실패 상태에서는 Enter가 다시 불러오기를 실행한다.
  await combobox.press("Enter");
  await expect(list.getByRole("option", { name: /실패후학생/ })).toBeVisible();

  failNext = true;
  await combobox.fill("");
  await combobox.fill("실패");
  await expect(failure).toBeVisible();
  await failure.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(list.getByRole("option", { name: /실패후학생/ })).toBeVisible();
  await expect(combobox).toBeFocused();
});

const manyStudents: Student[] = Array.from({ length: 14 }, (_, index) => ({ id: 800 + index, name: `목록학생${String(index + 1).padStart(2, "0")}`, grade: index % 2 ? "중2" : "초5" }));
for (const [width, height] of [[1280, 720], [390, 844]] as const) {
  test(`학생 자동완성 목록은 ${width}×${height}에서 모달 안에 보인다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await mockStudentSearch(page, (_keyword, route) => route.fulfill({ json: pageOf(manyStudents) }));
    const dialog = await openStudentAccountForm(page);
    await expectDialogFitsViewport(page, dialog);
    const combobox = dialog.getByRole("combobox", { name: "학생 검색" });
    const loginId = dialog.getByLabel("로그인 아이디");
    const [a, b] = [await combobox.boundingBox(), await loginId.boundingBox()];
    expect(a!.height).toBe(b!.height);
    expect(a!.x).toBe(b!.x);
    expect(a!.width).toBe(b!.width);

    await combobox.fill("목록");
    const list = dialog.getByRole("listbox", { name: "학생 검색" });
    await expect(list.getByRole("option")).toHaveCount(manyStudents.length);
    const popup = list.locator("..");
    await expect.poll(async () => {
      // 모달 스크롤 영역에 실제로 보이는 범위 안에 목록 전체가 들어와야 한다.
      const [box, frame] = [await popup.boundingBox(), await dialog.locator(".schedule-modal-content").boundingBox()];
      return box!.y >= frame!.y && box!.y + box!.height <= frame!.y + frame!.height && box!.x >= frame!.x && box!.x + box!.width <= frame!.x + frame!.width;
    }).toBe(true);
    const inputBox = await combobox.boundingBox();
    const popupBox = await popup.boundingBox();
    expect(popupBox!.y).toBeGreaterThanOrEqual(inputBox!.y + inputBox!.height);
    expect(Math.abs(popupBox!.width - inputBox!.width)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`student-combobox-${width}.png`) });

    await list.getByRole("option").nth(2).click();
    await expect(dialog.getByRole("status").filter({ hasText: "목록학생03" })).toHaveText("목록학생03 · 초5");
    const chosen = await dialog.getByRole("button", { name: "선택한 학생 목록학생03 변경" }).locator("..").boundingBox();
    expect(chosen!.height).toBe(b!.height);
    expect(chosen!.width).toBe(b!.width);
  });
}

for (const width of [390, 768, 1280]) {
  test(`${width}px 계정 추가 전 동명이인의 고정 학생 번호를 확인한다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const pair = STUDENTS.slice(0, 2).map(student => ({ ...student, grade: "초4" }));
    await mockStudentSearch(page, (_, route) => route.fulfill({ json: pageOf(pair) }));
    const dialog = await openStudentAccountForm(page);
    const search = dialog.getByRole("combobox", { name: "학생 검색" });
    const ready = page.waitForResponse(response => new URL(response.url()).searchParams.get("keyword") === "검색학생");
    await search.fill("검색학생");
    await ready;
    await expect(search).not.toHaveAttribute("aria-busy", "true");
    const second = dialog.getByRole("option", { name: /학생\s+#702/ });
    await expect(second).toBeVisible();
    await expect(search).toHaveAttribute("aria-activedescendant", /option-701$/);
    await page.screenshot({ path: info.outputPath(`196-accounts-${width}.png`) });
    await search.press("ArrowDown");
    await expect(search).toHaveAttribute("aria-activedescendant", /option-702$/);
    await search.press("Enter");
    await expect(dialog.getByRole("button", { name: /학생\s+#702.*변경/ })).toBeFocused();
  });
}

test("구별용 전체 명단 조회가 실패해도 계정 검색 결과에서 학생을 선택할 수 있다", async ({ page }) => {
  const pair = STUDENTS.slice(0, 2).map(student => ({ ...student, grade: "초4" }));
  await mockStudentSearch(page, (keyword, route) => keyword
    ? route.fulfill({ json: pageOf(pair) })
    : route.fulfill({ status: 500, json: {} }));
  const dialog = await openStudentAccountForm(page);
  await dialog.getByRole("combobox", { name: "학생 검색" }).fill("검색학생");
  const results = dialog.getByRole("option", { name: /검색학생/ });
  await expect(results).toHaveCount(2);
  await expect(results.nth(1)).toHaveText(/검색학생\s*초4$/);
  await results.nth(1).click();
  await expect(dialog.getByRole("button", { name: "선택한 학생 검색학생 변경" })).toBeVisible();
});
