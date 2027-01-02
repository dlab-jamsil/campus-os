import { mkdir } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";

/** 45 demo campaigns, newest first: page 0 holds two scheduled sends, only page 2 reaches 샘플학생01 (studentId 4). */
const delivery = (campaignId: number, studentId: number, studentName: string) => ({ id: campaignId * 10, studentId, studentName, guardianRelationId: 31, guardianId: 41, guardianName: null, guardianRelationship: "MOTHER", maskedPhone: "010-****-5678", content: "수업 안내", status: "SENT", failureReason: null, attemptCount: 1, retryable: false, sentAt: "2026-12-01T06:00:00Z", version: 1 });
const campaigns = Array.from({ length: 45 }, (_, index) => {
  const id = 2000 - index; const scheduled = index === 0 || index === 3;
  return { id, idempotencyKey: `paging-${id}`, title: scheduled ? (index === 0 ? "겨울방학 특강 안내" : "12월 수업 일정 변경 안내") : `수업 안내 ${index + 1}`, targetType: index === 3 ? "CLASS" : "STUDENT", templateName: null, content: "수업 안내", status: scheduled ? "SCHEDULED" : "COMPLETED", recipientCount: scheduled ? 12 : 1, sentCount: scheduled ? 0 : 1, sentAt: null, scheduledAt: index === 0 ? "2026-12-20T01:00:00Z" : index === 3 ? "2026-12-15T09:30:00Z" : null, createdAt: new Date(Date.UTC(2026, 11, 10) - index * 86_400_000).toISOString(), version: 1, recipients: scheduled ? [] : [index >= 40 ? delivery(id, 4, "샘플학생01") : delivery(id, 77, "예시수신자")] };
});

async function installPagedMessages(page: Page) {
  const pages: number[] = [];
  await page.route("**/api/v1/messages**", async route => {
    const url = new URL(route.request().url());
    if (route.request().method() !== "GET") return route.fallback();
    if (url.pathname.endsWith("/status-summary")) return route.fulfill({ json: { needsConfirmationCount: 0, failedCount: 0, practiceMode: true, smsStub: true, alimtalkStub: true, senderNumberConfigured: false, kakaoChannelConfigured: false } });
    if (url.pathname.endsWith("/templates")) return route.fulfill({ json: [] });
    if (url.pathname.endsWith("/messages")) {
      const pageNo = Number(url.searchParams.get("page")); const size = Number(url.searchParams.get("size")); pages.push(pageNo);
      return route.fulfill({ json: { content: campaigns.slice(pageNo * size, pageNo * size + size), page: pageNo, size, totalElements: campaigns.length, totalPages: Math.ceil(campaigns.length / size) } });
    }
    const id = Number(url.pathname.split("/").pop());
    const campaign = campaigns.find(item => item.id === id);
    return campaign ? route.fulfill({ json: campaign }) : route.fallback();
  });
  return pages;
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 문자 기록은 최근 페이지만 읽고 예약 발송을 맨 위에 보여 준 뒤 이전 기록을 이어 읽는다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const pages = await installPagedMessages(page);
    await page.goto("/messages"); await loginAs(page, "관리자");
    await page.getByRole("tab", { name: /문자 기록/ }).click();

    const scheduled = page.getByRole("region", { name: "예약된 발송 2건" });
    await expect(scheduled).toBeVisible();
    await expect(scheduled.getByRole("listitem")).toHaveCount(2);
    await expect(scheduled.getByRole("listitem").first()).toContainText("12월 수업 일정 변경 안내");
    await expect(scheduled.getByRole("listitem").first()).toContainText("2026년 12월 15일");
    await expect(scheduled.getByRole("listitem").first()).toContainText("수업 전체 · 대표 보호자에게 발송 · 12명");
    await expect(scheduled.getByRole("listitem").nth(1)).toContainText("겨울방학 특강 안내");
    expect(pages).toEqual([0]);
    const times = await Promise.all([0, 1].map(index => scheduled.getByRole("listitem").nth(index).getByText(/예약$/).boundingBox()));
    if (viewport.width === 1280) expect(Math.abs(times[0]!.x - times[1]!.x)).toBeLessThanOrEqual(1);
    else expect(Math.max(...times.map(box => box!.x + box!.width))).toBeLessThanOrEqual(viewport.width);
    await capture(page, "history", viewport.width);

    const studentFilter = page.getByRole("combobox", { name: "기록 학생 불러온 기록 중" });
    await studentFilter.fill("샘플학생01"); await studentFilter.press("Enter");
    await expect(page.getByText("불러온 기록 중 이 학생의 발송 결과가 없습니다. 이전 기록 더 보기로 더 찾아볼 수 있어요.")).toBeVisible();
    await expect(page.getByText("최근 20건을 불러왔어요 · 전체 45건")).toBeVisible();
    if (viewport.width === 390) await capture(page, "student-empty", viewport.width);

    const more = page.getByRole("button", { name: "이전 기록 더 보기" });
    await more.click();
    await expect(page.getByText("최근 40건을 불러왔어요 · 전체 45건")).toBeVisible();
    expect(pages).toEqual([0, 1]);
    await more.click();
    await expect(more).toHaveCount(0);
    expect(pages).toEqual([0, 1, 2]);
    await expect(page.getByRole("region", { name: "예약된 발송 2건" })).toBeVisible();
    await expect(page.getByText("접수·대기 내역 5건")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await studentFilter.click();
    await page.getByRole("option", { name: "전체 학생" }).click();
    await page.getByRole("button", { name: "12월 수업 일정 변경 안내", exact: true }).click();
    await expect(page.getByLabel("발송 선택")).toHaveValue("1997");
    await expect(page.getByText("예약된 발송입니다. 발송이 시작되면 수신자 결과가 표시됩니다.")).toBeVisible();
    await page.getByLabel("발송 선택").selectOption("");
    await expect(page.getByRole("region", { name: "예약된 발송 2건" })).toBeVisible();
  });
}

test("이전 기록을 불러오지 못하면 불러온 기록을 유지하고 다시 시도할 수 있다", async ({ page }) => {
  const pages = await installPagedMessages(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: /문자 기록/ }).click();
  await page.route(url => url.pathname === "/api/v1/messages" && url.searchParams.get("page") === "1", route => route.fulfill({ status: 503, json: { message: "잠시 후 다시 시도해 주세요." } }), { times: 1 });
  await page.getByRole("button", { name: "이전 기록 더 보기" }).click();
  await expect(page.getByRole("alert")).toContainText("잠시 후 다시 시도해 주세요.");
  await expect(page.getByText("최근 20건을 불러왔어요 · 전체 45건")).toBeVisible();
  await page.getByRole("button", { name: "이전 기록 더 보기" }).click();
  await expect(page.getByText("최근 40건을 불러왔어요 · 전체 45건")).toBeVisible();
  expect(pages).toEqual([0, 1]);
});

async function capture(page: Page, name: string, width: number) {
  if (process.env.CAPTURE_MESSAGE_HISTORY !== "1") return;
  await mkdir("docs/reviews/23-message-history", { recursive: true });
  await page.screenshot({ path: `docs/reviews/23-message-history/${name}-${width}.png`, fullPage: true, animations: "disabled" });
}
