import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { installMessageTargetRoster } from "./support/message-targets-fixture";

type SentBody = { targetType: string; recipients: { studentId: number | string; guardianRelationId: number | string | null }[] };

async function openComposer(page: Page, count = 10) {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  const roster = await installMessageTargetRoster(page, count);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await expect(page.getByRole("list", { name: "발송 대상 학생" }).getByRole("checkbox")).toHaveCount(count);
  return { mock, ...roster };
}

async function pickGradeAndFill(page: Page) {
  await page.locator("summary").filter({ hasText: "담당 선생님 조건" }).click();
  // 초5 in a 10-student roster: 예시학생001 (two guardians) and 예시학생006 (primary only).
  await page.getByRole("group", { name: /^학년/ }).getByRole("button", { name: "초5" }).click();
  await page.getByLabel("제목", { exact: true }).fill("수업 안내");
  await page.getByLabel("발송 내용", { exact: true }).fill("다음 주 수업 안내입니다.");
}

test("학생 선택은 하나의 보호자 대상으로 합치고 기본은 대표 보호자에게 관계 id 없이 보낸다", async ({ page }) => {
  const { mock, detailIds } = await openComposer(page);
  const target = page.getByLabel("대상 조건");
  await expect(target.locator("option")).toHaveText(["학생 선택(보호자에게 발송)", "수업 전체", "결석 학생", "전체 원생"]);
  await expect(page.getByRole("list", { name: "발송 대상 학생" })).toContainText("예시학생001초5 · 어머니");
  await expect(page.getByRole("radio", { name: "대표 보호자" })).toBeChecked();

  await pickGradeAndFill(page);
  await page.getByRole("button", { name: "대상 변경" }).click();
  await expect(page.getByRole("article", { name: "발송 대상" })).toBeFocused();
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  const preview = page.getByRole("region", { name: "발송 전 확인" });
  await expect(preview).toContainText("학생 선택 · 수업 안내");
  await expect(preview.getByRole("definition").last()).toHaveText("대표 보호자 2명");
  await preview.getByRole("button", { name: "발송 접수" }).click();
  await expect.poll(() => mock.getMessageMutations().length).toBe(1);
  const body = mock.getMessageMutations()[0].body as SentBody;
  expect(body.targetType).toBe("STUDENT");
  expect(body.recipients).toEqual([{ studentId: 5000, guardianRelationId: null }, { studentId: 5005, guardianRelationId: null }]);
  expect(detailIds).toEqual([]);
});

test("등록된 보호자 모두에게는 선택 학생의 보호자를 확인해 실제 보호자 수와 관계 id로 보낸다", async ({ page }) => {
  const { mock, detailIds } = await openComposer(page);
  await pickGradeAndFill(page);
  await page.getByRole("radio", { name: "등록된 보호자 모두에게" }).check();
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  const preview = page.getByRole("region", { name: "발송 전 확인" });
  await expect(preview.getByRole("definition").last()).toHaveText("등록된 보호자 3명");
  await expect(preview).toContainText("학생2명");
  const valueLefts = await preview.getByRole("definition").evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().left)));
  expect(new Set(valueLefts).size).toBe(1);
  expect([...detailIds].sort()).toEqual([5000, 5005]);
  await preview.getByRole("button", { name: "발송 접수" }).click();
  await expect.poll(() => mock.getMessageMutations().length).toBe(1);
  const body = mock.getMessageMutations()[0].body as SentBody;
  expect(body.targetType).toBe("STUDENT");
  expect(body.recipients).toEqual([{ studentId: 5000, guardianRelationId: 15000 }, { studentId: 5000, guardianRelationId: 35000 }, { studentId: 5005, guardianRelationId: 15005 }]);
});

test("수업 전체·결석 학생·전체 원생은 대표 보호자에게만 보낸다고 알리고 확인에도 같은 문구를 보인다", async ({ page }) => {
  await openComposer(page);
  for (const [value, label] of [["CLASS", "수업 전체"], ["ABSENT_STUDENTS", "결석 학생"], ["ALL", "전체 원생"]] as const) {
    await page.getByLabel("대상 조건").selectOption(value);
    await expect(page.getByText(`받는 사람: 각 학생의 대표 보호자. ${label} 대상은 학생마다 대표 보호자 한 명에게만 보낼 수 있습니다.`)).toBeVisible();
    await expect(page.getByRole("radio", { name: "등록된 보호자 모두에게" })).toHaveCount(0);
  }
  await page.getByLabel("제목", { exact: true }).fill("전체 안내");
  await page.getByLabel("발송 내용", { exact: true }).fill("전체 안내입니다.");
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  await expect(page.getByRole("region", { name: "발송 전 확인" }).getByRole("definition").last()).toHaveText("각 학생의 대표 보호자");
});

test("기존 CUSTOM 발송 기록은 학생 선택으로 보이고 보호자에게 보낸 기록임을 표시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  await installMessageTargetRoster(page, 3);
  const campaign = { id: 803, idempotencyKey: "legacy-custom", title: "예전 개별 안내", targetType: "CUSTOM", templateName: null, content: "예전 안내", status: "COMPLETED", recipientCount: 1, sentCount: 1, sentAt: "2026-08-20T06:01:00Z", scheduledAt: null, createdAt: "2026-08-20T06:00:00Z", version: 1, recipients: [{ id: 951, studentId: 5000, studentName: "예시학생001", guardianRelationId: 15000, guardianId: 25000, guardianName: "보호자001", guardianRelationship: "MOTHER", maskedPhone: "010-****-0000", content: "예전 안내", status: "SENT", failureReason: null, attemptCount: 1, retryable: false, sentAt: "2026-08-20T06:01:00Z", version: 1 }] };
  await page.route(/\/api\/v1\/messages(\?.*)?$/, route => route.request().method() === "GET" ? route.fulfill({ json: { content: [campaign], page: 0, size: 20, totalElements: 1, totalPages: 1 } }) : route.fallback());
  await page.route(/\/api\/v1\/messages\/803$/, route => route.fulfill({ json: campaign }));
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: /문자 기록/ }).click();
  const select = page.getByLabel("발송 선택");
  await expect(select.locator("option").nth(1)).toHaveText(/^예전 개별 안내 · 학생 선택 · 보호자에게 발송 · /);
  await select.selectOption("803");
  await expect(page.getByRole("status").filter({ hasText: "대상: 학생 선택 · 보호자에게 발송" })).toBeVisible();
});
