import { expect, loginAs, test } from "./support/core-flow-fixture";
import { classLogResponse, classStudentNoteResponse, installTeacherHomeMock } from "./support/teacher-home-mock";

test("이동·퇴원·수료로 활성 명단에 없는 연결 메모를 noteId로 다시 읽는다", async ({ page }, testInfo) => {
  const mock = await installTeacherHomeMock(page);
  const notes = ["이동 전 수업에서 남긴 메모", "퇴원 전 수업에서 남긴 메모", "수료한 수업에서 남긴 메모"].map((body, index) => ({ ...classStudentNoteResponse, id: 201 + index, enrollmentId: 99101 + index, body, version: index + 1, authorName: index === 2 ? null : "Young" }));
  mock.setSavedLog({ ...classLogResponse, studentNotes: notes.map(note => ({ enrollmentId: note.enrollmentId, noteId: note.id })) });
  notes.forEach(note => mock.setStoredNote(note));
  const readPaths: string[] = [];
  page.on("request", request => { if (request.url().includes("class-student-notes")) readPaths.push(new URL(request.url()).pathname + new URL(request.url()).search); });
  await page.route("**/api/v1/class-student-notes?*", route => route.fulfill({ status: 404, json: {} }));
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "수업 기록 쓰기", exact: true }).click();
  const savedNotes = page.getByRole("region", { name: "저장된 학생 메모", exact: true });
  for (const note of notes) await expect(savedNotes.getByText(note.body, { exact: true })).toBeVisible();
  await expect(savedNotes.getByText("현재 명단에서 학생 이름을 확인할 수 없습니다.", { exact: true })).toHaveCount(3);
  await expect(savedNotes.getByText(/작성자 정보 없음/)).toBeVisible();
  expect(readPaths.sort()).toEqual(notes.map(note => `/api/v1/class-student-notes/${note.id}`));
  for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport); await savedNotes.scrollIntoViewIfNeeded();
    const card = savedNotes.getByRole("article").first();
    const box = await card.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
    const button = await card.getByRole("button", { name: "메모 다시 확인" }).boundingBox();
    expect(button!.height).toBeGreaterThanOrEqual(viewport.width <= 900 ? 44 : 40);
    expect(await page.getByRole("dialog").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`saved-notes-${viewport.width}.png`) });
  }
  await page.getByRole("button", { name: "나중에 쓰기" }).click();
  mock.setStoredNote({ ...notes[0], version: 9, body: "다른 창에서 수정된 최신 메모" });
  await page.getByRole("button", { name: "수업 기록 쓰기", exact: true }).click();
  await expect(savedNotes.getByText("다른 창에서 수정된 최신 메모", { exact: true })).toBeVisible();
  expect(readPaths.filter(path => path.endsWith("/201"))).toHaveLength(2);
  expect(mock.writes).toEqual([]); expect(mock.forbiddenRequests).toEqual([]);
});

test("연결 메모 조회의 부분 실패를 구분하고 기록 초안을 유지하며 실패한 메모만 재조회한다", async ({ page }) => {
  const mock = await installTeacherHomeMock(page);
  const notes = [201, 202, 203, 204].map(id => ({ ...classStudentNoteResponse, id, enrollmentId: 99000 + id, body: `저장된 메모 ${id}` }));
  mock.setSavedLog({ ...classLogResponse, studentNotes: notes.map(note => ({ enrollmentId: note.enrollmentId, noteId: note.id })) });
  notes.forEach(note => mock.setStoredNote(note));
  let retryReady = false;
  const reads: number[] = [];
  await page.route("**/api/v1/class-student-notes/*", route => {
    const id = Number(new URL(route.request().url()).pathname.split("/").at(-1)); reads.push(id);
    const status = id === 201 ? 404 : id === 202 ? 403 : id === 203 && !retryReady ? 500 : 200;
    return route.fulfill({ status, json: status === 200 ? notes.find(note => note.id === id) : {} });
  });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "수업 기록 쓰기", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const savedNotes = dialog.getByRole("region", { name: "저장된 학생 메모", exact: true });
  await expect(savedNotes.getByText(/삭제 여부를 단정할 수 없으니/)).toBeVisible();
  await expect(savedNotes.getByText(/학생 메모를 볼 권한을 확인하지 못했습니다/)).toBeVisible();
  await expect(savedNotes.getByText(/학생 메모를 불러오지 못했습니다/)).toBeVisible();
  await expect(savedNotes.getByText("저장된 메모 204", { exact: true })).toBeVisible();
  await dialog.getByRole("textbox", { name: "수업 기록", exact: true }).fill("메모 재조회 중에도 보존할 수업 기록");
  retryReady = true;
  await savedNotes.getByRole("article", { name: "저장된 학생 메모 3", exact: true }).getByRole("button", { name: "메모 다시 확인" }).click();
  await expect(savedNotes.getByText("저장된 메모 203", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: "수업 기록", exact: true })).toHaveValue("메모 재조회 중에도 보존할 수업 기록");
  expect(reads.filter(id => id === 203)).toHaveLength(2);
  expect(reads.filter(id => id === 201)).toHaveLength(1);
  expect(mock.writes).toEqual([]); expect(mock.forbiddenRequests).toEqual([]);
});
