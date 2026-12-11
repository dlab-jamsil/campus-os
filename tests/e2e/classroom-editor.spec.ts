import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installDocumentLesson } from "./support/lesson-document-fixture";

test("편집 화면의 삽입 메뉴에서 만든 대화와 접기·코드를 저장해 다시 연다", async ({
  page,
}) => {
  const mock = await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  const tools = page.getByRole("toolbar", { name: "본문 삽입" });
  await page
    .getByRole("textbox", { name: "교안 문서", exact: true })
    .press("ControlOrMeta+End");
  for (const [group, option] of [
    ["대화", "율이 대화"],
    ["코드", "접기 블록"],
    ["코드", "IDLE 코드"],
  ]) {
    // 줄에 들어가지 않는 도구는 ⋯(삽입 도구 더 보기) 메뉴에 접혀 있습니다.
    const direct = tools.getByRole("button", { name: group, exact: true });
    await (await direct.count() ? direct : tools.getByRole("button", { name: "삽입 도구 더 보기", exact: true })).click();
    await page.getByRole("menuitem", { name: option, exact: true }).click();
  }
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect
    .poll(() => mock.getLesson().units[0].contentBlocks)
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({ speakerSide: "left" }),
        expect.objectContaining({ foldEnd: expect.any(String) }),
        expect.objectContaining({ type: "code", presentation: "idle" }),
      ]),
    );
  await page.reload();
  await expect(page.getByText("펼쳐 보기", { exact: true })).toBeVisible();
});

test("페이지 이동 후 같은 ID를 편집하고 새 챕터 위치를 유지한다", async ({
  page,
}) => {
  const fixture = await installDocumentLesson(page);
  const first = fixture.getLesson();
  const second = {
    ...first,
    id: 202,
    title: "도착 챕터",
    units: [{ ...first.units[0], id: 490, title: "기존 페이지" }],
  };
  const records = [first, second];
  const list = (content: unknown[]) => ({
    content,
    page: 0,
    size: 100,
    totalElements: content.length,
    totalPages: 1,
  });
  await page.route("**/api/v1/lessons?*", (r) =>
    r.fulfill({ json: list(records) }),
  );
  await page.route("**/api/v1/lesson-collections?*", (r) =>
    r.fulfill({
      json: list([
        {
          id: 601,
          courseId: 71,
          title: "편집 검수",
          summary: "",
          displayOrder: 0,
          version: 1,
          published: false,
          items: records.map((ch, i) => ({
            id: 701 + i,
            sequence: i + 1,
            lessonId: ch.id,
            title: ch.title,
            audience: "INSTRUCTOR",
          })),
        },
      ]),
    }),
  );
  let moves = 0;
  await page.route(
    "**/api/v1/lesson-collections/601/unit-position",
    (route) => {
      expect(route.request().method()).toBe("PATCH");
      expect(route.request().postDataJSON()).toMatchObject({
        unitId: 402,
        sourceLessonId: 201,
        targetLessonId: 202,
        position: 1,
      });
      const moved = first.units.find((u: { id: number }) => u.id === 402);
      first.units = first.units.filter((u: { id: number }) => u.id !== 402);
      second.units = [moved, ...second.units];
      first.version++;
      second.version++;
      moves++;
      return route.fulfill({ status: 204, body: "" });
    },
  );
  await page.goto("/lessons?collection=601&chapter=201&page=402");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  const title = first.units[1].title;
  await page
    .getByRole("button", { name: title + " 페이지 이동", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "페이지 이동" });
  await dialog.getByLabel("도착 챕터").selectOption("202");
  await dialog.getByLabel("이동할 순서").selectOption("1");
  await dialog.getByRole("button", { name: "이동", exact: true }).click();
  await expect(page).toHaveURL(/chapter=202.*page=402/);
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue(
    title,
  );
  expect(moves).toBe(1);
});

test("목차 이동이 거절되면 편집 위치를 유지하고 실패 이유를 보여 준다", async ({
  page,
}) => {
  const mock = await installDocumentLesson(page);
  const title = mock.getLesson().units[0].title;
  let release!: () => void;
  const reply = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/v1/lesson-collections/601/unit-position",
    async (route) => {
      await reply;
      await route.fulfill({
        status: 409,
        json: {
          code: "COLLECTION_VERSION_CONFLICT",
          message: "다른 강사가 순서를 먼저 변경했습니다.",
        },
      });
    },
  );
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await page
    .getByRole("button", { name: title + " 페이지 이동", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "페이지 이동" });
  await dialog.getByLabel("이동할 순서").selectOption("2");
  const sent = page.waitForRequest(
    (r) => r.method() === "PATCH" && r.url().endsWith("/unit-position"),
  );
  await dialog.getByRole("button", { name: "이동", exact: true }).click();
  await sent;
  await expect(page.locator("article[data-view=edit]")).toHaveAttribute(
    "inert",
    "",
  );
  release();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(page).toHaveURL(/chapter=201.*page=401/);
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue(
    title,
  );
});
