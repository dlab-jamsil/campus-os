import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installDocumentLesson } from "./support/lesson-document-fixture";

test("보기와 편집에서 같은 지면, 목차와 페이지 이동을 유지하고 유형에 맞는 실습을 복원한다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const data = await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  const header = page.getByTestId("lesson-book-header");
  const pager = page.getByRole("navigation", { name: "페이지 이동" });
  const divider = page.getByRole("separator", {
    name: "교안과 문제 영역 너비 조절",
  });
  const title = await header.locator('[aria-current="page"]').innerText();
  await divider.focus();
  await page.keyboard.press("ArrowRight");
  const bounds = await divider.boundingBox(),
    bottom = await pager.boundingBox();
  await header.getByRole("button", { name: "챕터 편집" }).click();
  expect((await divider.boundingBox())!.x).toBeCloseTo(bounds!.x, 0);
  expect((await pager.boundingBox())!.y).toBeCloseTo(bottom!.y, 0);
  await expect(header.locator('[aria-current="page"]')).toContainText(title);
  // 페이지 설정은 제목 줄의 요약 버튼 뒤에 접혀 있습니다.
  await page.getByRole("button", { name: /^페이지 설정:/ }).click();
  const type = page.getByLabel("레슨 유형", { exact: true });
  await type.selectOption("quiz");
  await page.getByLabel("배울 문법", { exact: true }).fill("반복문과 조건");
  await page.getByLabel("성적 반영", { exact: true }).uncheck();
  await header.getByRole("button", { name: "저장", exact: true }).click();
  await expect
    .poll(() => data.getLesson().units[0].settings)
    .toEqual({ subtitle: "반복문과 조건", lessonType: "quiz", graded: false });
  await header.getByRole("button", { name: "보기 화면" }).click();
  await expect(page.getByRole("region", { name: "교안 설명" })).toContainText(
    "반복문과 조건",
  );
  await expect(page.getByRole("tab", { name: "코딩 도전" })).toHaveCount(0);
  // 학생처럼 보기 라벨을 눌러 선택한다. 숨긴 라디오 입력 위에는 보기 번호가 겹쳐 있다.
  const choice = page.getByRole("radio", { name: "계속 반복하기", exact: true });
  await page.locator("label").filter({ has: choice }).click();
  await expect(choice).toBeChecked();
  await page.getByRole("button", { name: "답 확인" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "정답입니다." }),
  ).toBeVisible();
  await header.getByRole("button", { name: "챕터 편집" }).click();
  await page.getByRole("button", { name: /^페이지 설정:/ }).click();
  await type.selectOption("note");
  await expect(
    page.getByRole("button", { name: "실습 상세 설정", exact: true }),
  ).toHaveCount(0);
  await type.selectOption("book");
  await expect(page.getByRole("tab", { name: "코딩 도전" })).toBeVisible();
  await expect(page.getByLabel("성적 반영", { exact: true })).toHaveCount(0);
});

test("단축키 표를 같은 키캡으로 보고 편집에서 조합키를 넣어 다시 연다", async ({
  page,
}) => {
  const fixture = await installDocumentLesson(page);
  fixture
    .getLesson()
    .units[0].contentBlocks.unshift({
      id: "shortcut",
      type: "table",
      header: true,
      rows: [["단축키"], ["[key]⌘[/key]+[key]C[/key]"]],
    });
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  const read = page.getByRole("region", { name: "교안 설명", exact: true });
  await expect(read.locator("td kbd")).toHaveText(["⌘", "C"]);
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  const doc = page.getByRole("textbox", { name: "교안 문서", exact: true });
  await expect(doc.locator("td kbd")).toHaveText(["⌘", "C"]);
  await doc.locator("td kbd").first().click({ button: "right" });
  const tableMenu = page.getByRole("menu", { name: "표 편집 삽입 메뉴" });
  await expect(tableMenu.getByRole("menuitem")).toHaveCount(7);
  await tableMenu.getByRole("menuitem", { name: "왼쪽에 열 추가" }).click();
  await doc.locator("td").first().click();
  const marks = page.getByRole("toolbar", { name: "본문 삽입" }).getByRole("button", { name: "표시", exact: true });
  await (await marks.count() ? marks : page.getByRole("button", { name: "삽입 도구 더 보기", exact: true })).click();
  await page.getByRole("menuitem", { name: "키 모양" }).click();
  const dialog = page.getByRole("dialog", { name: "키 모양 삽입" });
  await dialog.getByLabel("단축키").fill("Ctrl+Shift+S");
  await dialog.getByRole("button", { name: "삽입" }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect
    .poll(
      () =>
        fixture
          .getLesson()
          .units[0].contentBlocks.find(
            (block: { id: string }) => block.id === "shortcut",
          ).rows[1],
    )
    .toEqual([
      "[key]Ctrl[/key]+[key]Shift[/key]+[key]S[/key]",
      "[key]⌘[/key]+[key]C[/key]",
    ]);
  await page.reload();
  await expect(read.locator("td kbd")).toHaveText([
    "Ctrl",
    "Shift",
    "S",
    "⌘",
    "C",
  ]);
  await expect(read.locator("td kbd").first()).toHaveCSS(
    "border-bottom-width",
    "3px",
  );
});

for (const width of [390, 768, 1280]) test(`${width}px 문제와 예제 설정만 저장해 다시 연다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  const data = await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  const header = page.getByTestId("lesson-book-header");
  const edit = async () => {
    await header.getByRole("button", { name: "챕터 편집" }).click();
    await page.getByRole("button", { name: /^페이지 설정:/ }).click();
  };
  await edit();
  const timing = page.getByRole("combobox", { name: "문제 표시" });
  await expect(timing).toHaveValue("end");
  await page.getByLabel("복습할 때 바로 표시").uncheck();
  await page.getByLabel("예제 수정 허용").uncheck();
  await page.screenshot({ path: `.impeccable/review/study-options-${width}.png` });
  await timing.selectOption("always");
  await page.getByLabel("예제 실행 허용").uncheck();
  await expect(page.getByLabel("예제 수정 허용")).toHaveCount(0);
  await header.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => data.getLesson().units[0].studyOptions).toEqual({
    showExercisesImmediately: true, allowExampleRun: false, allowExampleEdit: false, openOnReview: false,
  });
  await header.getByRole("button", { name: "보기 화면" }).click();
  await edit();
  await expect(timing).toHaveValue("always");
  await expect(page.getByLabel("예제 실행 허용")).not.toBeChecked();
});
