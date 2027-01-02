import { expect, loginAs, test } from "./support/core-flow-fixture";

async function expectReadableBadges(page: import("@playwright/test").Page) {
  const badges = page.locator(".status-badge:visible");
  expect(await badges.count()).toBeGreaterThan(0);
  for (const badge of await badges.all()) {
    const appearance = await badge.evaluate(element => {
      const style = getComputedStyle(element);
      const luminance = (color: string) => {
        const channels = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(value => {
          const c = value / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
      };
      const [fg, bg] = [luminance(style.color), luminance(style.backgroundColor)];
      return {
        before: getComputedStyle(element, "::before").content,
        after: getComputedStyle(element, "::after").content,
        size: Number.parseFloat(style.fontSize),
        contrast: (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05),
        fits: element.scrollWidth <= element.clientWidth,
      };
    });
    expect(appearance.before).toBe("none");
    expect(appearance.after).toBe("none");
    expect(appearance.size).toBeGreaterThanOrEqual(12);
    expect(appearance.contrast).toBeGreaterThanOrEqual(4.5);
    expect(appearance.fits).toBe(true);
  }
}

test("운영 중인 과정은 중립색으로, 재원생은 녹색으로 표시한다", async ({ page }) => {
  await page.goto("/curriculum?view=catalog");
  await loginAs(page, "관리자");
  await expect(page.locator('.status-badge[data-status="운영 중"]').first()).toHaveAttribute("data-tone", "neutral");
  await expectReadableBadges(page);

  await page.goto("/counseling");
  // 상담 진행 상태는 보드 업무 열·카드의 원래 상태와 상세 문구로, 수업 적합도는 배지로 표시한다.
  const counselingList = page.getByRole("region", { name: "상담 목록" });
  await expect(counselingList.getByRole("button").first()).toHaveAttribute("aria-current", "true");
  await expect(counselingList.getByRole("button").first()).toContainText("후속 연락");
  const counselingDetail = page.getByTestId("counseling-detail");
  await expect(counselingDetail.getByText("후속 연락", { exact: true })).toBeVisible();
  await expect(counselingDetail.locator('.status-badge[data-status="수업 적합도 높음"]')).toHaveAttribute("data-tone", "done");
  await expectReadableBadges(page);

  await page.goto("/students");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await expect(page.locator('.status-badge[data-status="재원"]').first()).toHaveAttribute("data-tone", "done");
  // 학생 목록은 피드백 상태 배지 대신 서버 기준 미작성 건수 열을 표시한다.
  const studentTable = page.getByRole("table", { name: "학생 목록", exact: true });
  await expect(studentTable.getByText("미작성 피드백", { exact: true })).toBeVisible();
  await expect(studentTable.locator('.status-badge[data-status="작성 중"]')).toHaveCount(0);
  await expectReadableBadges(page);
});

test("상태 전체 의미로 준비·대기·진행·완료를 구분하고 알 수 없는 문구는 중립으로 둔다", async ({ page }) => {
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const groups = {
    neutral: ["미게시", "비공개", "미공유", "미배정", "미완료", "준비 전", "수집 전", "초안 있음", "초안 없음", "발송 안 함", "보강 안 함", "운영 중", "사용 중", "퇴원", "종료", "보관됨", "알 수 없는 상태", "게시 취소", "발급 취소", "완료 아님", "미게시 v2", "게시 v2 검토 대기", "새로운 오류 정책"],
    warn: ["발급 전", "준비 중", "대기", "안내 대기", "작성 필요", "미확인", "미도착", "지각", "후속 연락", "부분 확인", "임시 원생", "수업 적합도 낮음"],
    progress: ["휴원", "보강", "보강 예정", "작성 중", "응시 중", "전송 중", "발송 중", "처리 중", "수집 중", "편집 중", "예정", "응시 예정", "체험 예정", "발송 예정", "신규 문의"],
    done: ["재원", "게시", "게시됨", "게시 v1", "게시 v12", "발급", "공개", "학생 공개", "공유", "배정", "완료", "확인 완료", "수집 완료", "안내 완료", "전송 완료", "발송 완료", "연락 완료", "출석", "성공", "등록 전환", "수업 적합도 높음", "취득"],
    action: ["확인 필요", "확인 대기", "검토 필요", "전송 확인 필요", "전송 실패", "발송 실패", "일부 실패", "실패", "오류", "잠김", "만료", "결석"],
  };
  const tones = await page.evaluate(async (labels) => {
    const modulePath = "/src/shared/ui/StatusBadge.tsx";
    const { statusTone } = await import(modulePath);
    return Object.fromEntries(labels.map(label => [label, statusTone(label)]));
  }, Object.values(groups).flat());
  for (const [tone, labels] of Object.entries(groups)) {
    for (const label of labels) expect(tones[label], label).toBe(tone);
  }
});

for (const width of [1280, 768, 390]) {
  test(`${width}px 게시 전 평가와 발급 전 계정은 완료로 표시하지 않는다`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const managedResponse = page.waitForResponse("**/api/v1/assessments/manage");
    await page.goto("/testing");
    await loginAs(page, "관리자");
    const [published] = await (await managedResponse).json();
    await page.route("**/api/v1/assessments/manage", route => route.fulfill({ json: [published, { ...published, id: 1002, title: "아직 게시하지 않은 진단평가", published: null }] }));
    await page.reload();
    const unpublishedBadge = page.locator('.status-badge[data-status="미게시"]');
    await expect(unpublishedBadge).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`assessment-badges-${width}.png`) });
    await expect.soft(unpublishedBadge).toHaveAttribute("data-tone", "neutral");
    await expect(page.locator('.status-badge[data-status="게시 v1"]')).toHaveAttribute("data-tone", "done");
    await expectReadableBadges(page);

    await page.route("**/api/v1/accounts/students?*", route => route.fulfill({ json: {
      items: [
        { accountId: 101, studentId: 201, studentName: "사용 중인 학생", grade: "초5", loginId: "student101", status: "ACTIVE", lastLoginAt: null, instructorName: "Young", version: 1 },
        { accountId: 102, studentId: 202, studentName: "발급 전인 학생", grade: null, loginId: "student102", status: "ISSUANCE_PENDING", lastLoginAt: null, instructorName: null, version: 0 },
      ], page: 0, size: 20, totalElements: 2, totalPages: 1,
    } }));
    await page.goto("/accounts");
    const pendingBadge = page.locator('.status-badge[data-status="발급 전"]');
    await expect(pendingBadge).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`account-badges-${width}.png`) });
    await expect.soft(pendingBadge).toHaveAttribute("data-tone", "warn");
    await expect(page.locator('.status-badge[data-status="사용 중"]')).toHaveAttribute("data-tone", "neutral");
    await expectReadableBadges(page);
  });
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 메뉴는 장식 원 없이 현재 위치·포커스·인접 행 간격을 유지한다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/dashboard");
    await loginAs(page, "관리자");
    if (viewport.width < 900) await page.getByRole("button", { name: "메뉴 열기" }).click();
    const nav = page.getByRole("navigation", { name: "페이지 탐색" });
    const current = nav.getByRole("link", { name: "대시보드", exact: true });
    const next = nav.getByRole("link", { name: "시간표", exact: true });
    await expect(current).toHaveAttribute("aria-current", "page");
    await expect(current).toHaveCSS("background-color", "rgb(35, 42, 52)");
    await expect(current).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(nav.getByRole("link", { name: "결제 관리", exact: true })).toHaveCount(0);
    expect(await current.evaluate(node => getComputedStyle(node, "::after").content)).toBe("none");
    await current.focus();
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
    await expect(next).toHaveCSS("outline-style", "solid");
    await expect(next).toHaveCSS("outline-color", "rgb(255, 255, 255)");
    const before = await next.boundingBox();
    // 실제 탐색 링크에 긴 한국어 레이블이 들어와도 다음 행을 덮지 않아야 한다.
    await current.evaluate(node => { node.append(" · 이번 학기 수업과 보호자 연락 현황을 확인하는 긴 한국어 메뉴"); });
    const expandedCurrent = nav.getByRole("link", { name: /대시보드 · 이번 학기/ });
    const [currentBox, nextBox] = [await expandedCurrent.boundingBox(), await next.boundingBox()];
    expect(currentBox!.height).toBeGreaterThanOrEqual(viewport.width < 900 ? 44 : 40);
    expect(currentBox!.x).toBe(nextBox!.x);
    expect(currentBox!.width).toBe(nextBox!.width);
    expect(currentBox!.y + currentBox!.height).toBeLessThanOrEqual(nextBox!.y);
    expect(nextBox!.y).toBeGreaterThanOrEqual(before!.y);
    expect(await expandedCurrent.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("학생은 숨겨진 결제 직접 URL에서 본인 홈으로 돌아간다", async ({ page }) => {
  await page.goto("/payments");
  await loginAs(page, "샘플학생01");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("link", { name: "결제 관리", exact: true })).toHaveCount(0);
});
