import { expect, test } from "@playwright/test";
import { enterParent, installParentMock, parentReport, parentTestKey } from "./support/parent-fixture";
import { createHash } from "node:crypto";

for (const width of [1280, 768, 390]) {
  test(`${width}px 새 리포트의 세 구획·출결·작품과 이전 형식·미정 일정을 구분한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    await installParentMock(page);
    const report = { ...parentReport, id: 3, phase: "ENDING", kind: "REPORT", sections: { learning: "반복과 조건을 연결했습니다.", growth: "실패한 이유를 스스로 찾았습니다.", nextGoal: "게임의 규칙을 설계합니다." }, publisherName: "테스트강사", attendanceSummary: { from: "2026-11-01", through: "2026-12-01", total: 4, present: 1, late: 1, absent: 1, unconfirmed: 1, scheduledMakeups: 1, completedMakeups: 0, entries: [{ date: "2026-11-28", sessionNumber: 3, status: "ABSENT", makeupStatus: "SCHEDULED" }] }, approvedWorks: [{ id: 8, courseId: 71, courseName: "Python C1", title: "미로 게임", description: "배운 조건문으로 만든 작품입니다.", tool: "PYGAME", sourceUrl: "javascript:alert(1)", mediaType: "NONE", mediaUrl: null, mediaAltText: null, featured: false, publicComment: null, publishedAt: "2026-12-01T03:00:00Z" }] };
    await page.route("**/api/v1/parent/reports?*", route => route.fulfill({ json: { items: [report, parentReport], total: 2, page: 0, size: 20 } }));
    await page.route("**/api/v1/parent/report-plans?*", route => route.fulfill({ json: { items: [{ semesterId: 12, semesterName: "다음 학기", courseId: 71, courseName: "Python C1", phase: "ENDING", dueDate: null }], total: 1, page: 0, size: 20 } }));
    await enterParent(page, "/parent/reports");
    await expect(page.getByRole("heading", { name: "선생님 피드백" })).toBeVisible();
    await page.getByRole("button", { name: "리포트 선택", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("공유 예정일 미정");
    if (process.env.CAPTURE_PORTAL_REPORT === "1") { await page.screenshot({ path: test.info().outputPath(`list-${width}.png`) }); }
    await page.getByRole("dialog").getByRole("button", { name: /마무리/ }).click();
    for (const text of ["반복과 조건을 연결했습니다.", "실패한 이유를 스스로 찾았습니다.", "게임의 규칙을 설계합니다."]) await expect(page.getByText(text, { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "출결 요약" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "미로 게임", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "작품 링크 열기" })).toHaveCount(0);
    await expect(page.getByText("공유 예정일 미정", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.CAPTURE_PORTAL_REPORT === "1") { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: test.info().outputPath(`parent-${width}.png`), fullPage: true }); }
  });
}

for (const width of [1280, 768, 390]) {
  test(`${width}px 새로고침은 재확인을 요구하고 나가기는 링크를 지운다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const { calls } = await installParentMock(page);
    await enterParent(page);
    await expect(page.getByRole("heading", { name: "홈", exact: true })).toBeVisible();
    await expect(page.locator("body")).not.toContainText(/학생\s+#\d+/);
    await page.reload();
    await expect(page.getByLabel("알림톡 인증번호", { exact: true })).toBeVisible();
    await expect(page.getByLabel("학원에서 받은 입장 번호 6자리")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "학부모 메뉴" })).toHaveCount(0);
    expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toContain("parent-test-session");
    await page.getByLabel("알림톡 인증번호", { exact: true }).fill("5678");
    await page.getByRole("button", { name: "확인하고 들어가기" }).click();
    await expect(page.getByRole("heading", { name: "홈", exact: true })).toBeVisible();
    expect(calls.filter(call => call.path.endsWith("/verify"))).toHaveLength(2);
    await page.getByRole("button", { name: "나가기" }).click();
    await page.reload();
    await expect(page.getByLabel("학원에서 받은 입장 번호 6자리")).toBeVisible();
  });
}

test("새 링크는 이전 키를 교체하고 무효 링크와 입장 401은 저장된 키를 지운다", async ({ page }) => {
  const { state } = await installParentMock(page);
  await enterParent(page);
  await expect(page.getByRole("heading", { name: "홈", exact: true })).toBeVisible();
  const nextKey = "n".repeat(43);
  await page.evaluate(key => { location.hash = `key=${key}`; }, nextKey);
  await expect(page.getByLabel("알림톡 인증번호", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("campus-os.parent.link-token"))).toBe(nextKey);
  await page.reload();
  await expect(page.getByLabel("알림톡 인증번호", { exact: true })).toBeVisible();
  await page.evaluate(() => { location.hash = "key=invalid"; });
  await expect(page.getByLabel("학원에서 받은 입장 번호 6자리")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("학원에서 받은 입장 번호 6자리")).toBeVisible();
  state.verifyStatus = 401;
  await enterParent(page);
  await expect(page.getByRole("alert")).toContainText("입장 정보를 확인할 수 없어요");
  await page.reload();
  await expect(page.getByLabel("학원에서 받은 입장 번호 6자리")).toBeVisible();
});

test("탭 저장소가 차단되어도 링크 확인은 동작한다", async ({ page }) => {
  await page.addInitScript(() => {
    for (const method of ["getItem", "setItem", "removeItem"] as const) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (key: string, value?: string) {
        if (key === "campus-os.parent.link-token") throw new DOMException("Blocked", "SecurityError");
        return original.call(this, key, value!);
      };
    }
  });
  await installParentMock(page);
  await enterParent(page);
  await expect(page.getByRole("heading", { name: "홈", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("학원에서 받은 입장 번호 6자리")).toBeVisible();
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 개인 링크 확인 후 다섯 탭·현재 다음 과정·공유 기록을 읽는다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const { calls } = await installParentMock(page, { longName: true });
    await page.goto(`/parent#key=${parentTestKey}`);
    await expect(page).toHaveURL(/\/parent$/);
    // The shared default button is ink; orange requires an explicit brand variant.
    await expect(page.getByRole("button", { name: "확인하고 들어가기" })).toHaveCSS("background-color", "rgb(20, 24, 31)");
    await page.screenshot({ path: test.info().outputPath(`entry-${viewport.width}.png`), fullPage: true });
    await page.getByLabel("알림톡 인증번호", { exact: true }).fill("5678");
    await page.getByRole("button", { name: "확인하고 들어가기" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "홈", exact: true })).toBeVisible();
    await expect(page.getByText("변경된 3강의실", { exact: false })).toBeVisible();
    const header = page.getByRole("banner");
    const student = header.getByText("긴이름을가진테스트학생과보호자확인용");
    await expect(student).toHaveAttribute("title", await student.innerText());
    await expect(header.getByText("예시 학원")).toHaveCSS("white-space", "nowrap");
    expect((await header.boundingBox())?.height).toBe(64);
    if (viewport.width === 390) {
      await expect(student).toHaveCSS("text-overflow", "ellipsis");
      expect(await student.evaluate(node => node.scrollWidth > node.clientWidth)).toBe(true);
    }
    await expect(page.getByRole("navigation", { name: "학부모 메뉴" }).getByRole("link")).toHaveCount(5);
    await page.screenshot({ path: test.info().outputPath(`home-${viewport.width}.png`), fullPage: true });
    const skip = page.getByRole("link", { name: "본문 바로가기" });
    await skip.focus(); await page.keyboard.press("Enter");
    await expect(page.locator("#parent-content")).toBeFocused();
    await expect(page.getByRole("heading", { level: 1, name: "홈", exact: true })).toBeVisible();
    const attendance = page.getByRole("button", { name: "전체 기록 보기" });
    await attendance.click();
    const dialog = page.getByRole("dialog", { name: "전체 출결 기록" });
    for (const status of ["출석", "지각", "결석", "미확인"]) await expect(dialog.getByText(status, { exact: true })).toBeVisible();
    await page.keyboard.press("Escape"); await expect(attendance).toBeFocused();
    await page.getByRole("link", { name: "배우는 내용 보기", exact: true }).click();
    await expect(page.getByRole("heading", { name: "커리큘럼", level: 1 })).toBeFocused();
    const graph = page.getByLabel("커리큘럼 연결 보드");
    await expect(graph.locator("[data-node]")).toHaveCount(11);
    await expect(graph.locator("[data-edge]")).toHaveCount(11);
    await expect(graph.locator('[data-node="pas1"]')).toHaveAttribute("data-status", "current");
    await expect(graph.locator('[data-node="pas2"]')).toHaveAttribute("data-status", "next");
    await expect(graph.locator('[data-node="intro"]')).toContainText("마침");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const links = await page.getByRole("navigation", { name: "학부모 메뉴" }).getByRole("link").all();
    for (const link of links) { const box = await link.boundingBox(); expect(box!.height).toBeGreaterThanOrEqual(44); expect(box!.width).toBeGreaterThanOrEqual(44); }
    await page.screenshot({ path: test.info().outputPath(`curriculum-${viewport.width}.png`), fullPage: true });
    const course = page.getByRole("button", { name: "Python AI Studio 1 자세히 보기", exact: true });
    await course.focus(); await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Python AI Studio 1", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "레벨업 조건", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /과정 편집|초안 저장|시간표/ })).toHaveCount(0);
    const skipBox = await skip.boundingBox();
    expect(skipBox!.y + skipBox!.height).toBeLessThanOrEqual(0);
    await page.screenshot({ path: test.info().outputPath(`detail-${viewport.width}.png`) });
    await page.keyboard.press("Escape"); await expect(course).toBeFocused();
    await page.getByRole("navigation", { name: "학부모 메뉴" }).getByRole("link", { name: "리포트", exact: true }).click();
    await expect(page.getByText("반복문을 직접 설계하고 친구에게 설명했습니다.", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "리포트 선택", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: /초기/ }).click();
    await expect(page.getByText("지난 학습 기록입니다.", { exact: true })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`report-${viewport.width}.png`), fullPage: true });
    await page.getByRole("navigation", { name: "학부모 메뉴" }).getByRole("link", { name: "포트폴리오" }).click();
    await expect(page.getByRole("heading", { name: "내가 만든 미로 게임" })).toBeVisible();
    await expect(page.getByText("이미지를 불러오지 못했어요.")).toBeVisible();
    await expect(page.getByText(/비공개 AI|비공개 학생|010-1234-5678/)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "작품 링크 열기" })).toHaveAttribute("rel", "noopener noreferrer");
    await page.screenshot({ path: test.info().outputPath(`works-${viewport.width}.png`), fullPage: true });
    await page.getByRole("navigation", { name: "학부모 메뉴" }).getByRole("link", { name: "일정", exact: true }).click();
    await expect(page.getByText("학습 확인 시험", { exact: true })).toBeVisible();
    await expect(page.getByText("응시 마감", { exact: false })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`schedule-${viewport.width}.png`), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "나가기" }).click();
    await expect(page.getByLabel("학원에서 받은 입장 번호 6자리")).toBeVisible();
    await expect(page.getByText(/긴이름을가진테스트학생/)).toHaveCount(0);
    expect(calls.every(call => call.path.startsWith("/api/v1/parent/") || call.path === "/api/v1/public/campuses/1/curriculum")).toBe(true);
    expect(calls.every(call => !call.headers.authorization && !call.headers.cookie && !call.headers.referer)).toBe(true);
    expect(calls.filter(call => call.method !== "GET").map(call => call.path)).toEqual(["/api/v1/parent/challenges", "/api/v1/parent/link-codes/verify", "/api/v1/parent/logout"]);
    expect(await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }))).not.toMatch(/parent-test-session|pppppppp|5678/);
  });
}

test("없는 링크·만료/폐기·시도 제한·네트워크 실패는 재시도와 학원 연락으로 복구한다", async ({ page }) => {
  const { state } = await installParentMock(page);
  await page.goto("/parent/curriculum?student=another");
  await expect(page.getByLabel("학원에서 받은 입장 번호 6자리")).toBeVisible();
  // Without VITE_BRAND_PHONE/VITE_BRAND_KAKAO_URL the contact actions stay hidden and only the guidance remains.
  await expect(page.getByRole("region", { name: "학원에 문의" })).toContainText("학원으로 연락해 주세요");
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: /카카오/ })).toHaveCount(0);
  state.verifyStatus = 401; await enterParent(page, "/parent/curriculum");
  await expect(page.getByRole("alert")).toContainText("입장 정보를 확인할 수 없어요");
  await expect(page.getByLabel("알림톡 인증번호", { exact: true })).toHaveValue("5678");
  await expect(page.getByLabel("알림톡 인증번호")).toBeFocused();
  await expect(page.getByRole("alert")).toContainText("학원에 문의");
  state.verifyStatus = 429; await page.getByRole("button", { name: "확인하고 들어가기" }).click();
  await expect(page.getByRole("alert")).toContainText("확인 요청이 많아요");
  state.networkFailure = true; await page.getByRole("button", { name: "확인하고 들어가기" }).click();
  await expect(page.getByRole("alert")).toContainText("연결하지 못했어요");
  await page.screenshot({ path: test.info().outputPath(`error.png`), fullPage: true });
  state.networkFailure = false; state.verifyStatus = 200; await page.getByRole("button", { name: "확인하고 들어가기" }).click();
  await expect(page.getByLabel("커리큘럼 연결 보드")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("알림톡 인증번호", { exact: true })).toBeVisible();
});
test("조회 중 세션 401과 종료 실패 뒤에도 공유 자료를 숨긴다", async ({ page }) => {
  const { state } = await installParentMock(page); await enterParent(page);
  await expect(page.getByRole("heading", { name: "홈", exact: true })).toBeVisible();
  state.readStatus = 401;
  await page.getByRole("navigation", { name: "학부모 메뉴" }).getByRole("link", { name: "포트폴리오" }).click();
  await expect(page.getByText("확인 시간이 지났어요. 다시 확인하고 들어가 주세요.")).toBeVisible();
  state.readStatus = 200;
  await page.getByLabel("알림톡 인증번호", { exact: true }).fill("5678");
  await page.getByRole("button", { name: "확인하고 들어가기" }).click();
  await expect(page.getByRole("heading", { name: "내가 만든 미로 게임" })).toBeVisible();
  state.logoutStatus = 503; await page.getByRole("button", { name: "나가기" }).click();
  await expect(page.getByRole("status")).toContainText("로그아웃 여부를 확인하지 못했어요");
  await expect(page.getByRole("heading", { name: "내가 만든 미로 게임" })).toHaveCount(0);
});
test("미게시·미배치·빈 공유 기록과 학습 요약 실패를 구별한다", async ({ page }) => {
  const { state } = await installParentMock(page, { empty: true, unpublished: true });
  await enterParent(page, "/parent/curriculum");
  await expect(page.getByText(/커리큘럼을 준비하고 있어요/)).toBeVisible();
  await page.getByRole("navigation", { name: "학부모 메뉴" }).getByRole("link", { name: "리포트", exact: true }).click();
  await expect(page.getByRole("heading", { name: "공유된 리포트가 아직 없어요" })).toBeVisible();
  await page.getByRole("navigation", { name: "학부모 메뉴" }).getByRole("link", { name: "포트폴리오" }).click();
  await expect(page.getByText(/공유된 작품이 아직/)).toBeVisible();
  await page.getByRole("button", { name: "나가기" }).click();
  state.summaryStatus = 503; await enterParent(page, "/parent/curriculum");
  await expect(page.getByRole("alert")).toContainText("학습 요약을");
  state.summaryStatus = 200; await page.getByRole("button", { name: "다시 불러오기", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

for (const width of [390, 768, 1280]) {
  test(`${width}px 공통 링크는 기억한 자녀만 가려서 보여 주고 번호로 입장한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const { calls } = await installParentMock(page);
    const id = createHash("sha256").update(parentTestKey).digest("hex");
    await page.route("**/api/v1/parent/verify", route => route.request().headers()["x-parent-device"] === "remember"
      ? route.fulfill({ headers: { "X-Parent-Device": id }, json: { sessionToken: "parent-test-session", expiresAt: new Date(Date.now() + 60000).toISOString() } })
      : route.fallback());
    let exchanges = 0;
    await page.route("**/api/v1/parent/challenges", route => route.fulfill({ status: 503, json: {} }), { times: 1 });
    await page.route("**/api/v1/parent/code", route => {
      exchanges++;
      expect(route.request().postDataJSON()).toEqual({ phoneLast4: "0123", code: "001234" });
      return route.fulfill({ json: { linkToken: parentTestKey } });
    });
    await page.goto(width === 1280 ? `/parent#key=${parentTestKey}` : "/parent");
    if (width === 1280) await page.getByRole("button", { name: /학원에서 받은 다른 번호/ }).click();
    const input = page.getByLabel("학원에서 받은 입장 번호 6자리");
    await input.fill("001234");
    await expect(input).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByLabel("이 기기에서 기억하기").check();
    await page.getByLabel("보호자 휴대폰 번호 끝 4자리").fill("0123");
    await page.getByRole("button", { name: "확인하고 들어가기" }).click();
    await expect(page.getByRole("alert")).toContainText("연결하지 못했어요");
    await page.getByRole("button", { name: "확인하고 들어가기" }).click();
    await expect(page.getByRole("banner").getByText("테스트학생")).toBeVisible();
    expect(exchanges).toBe(1);
    await page.getByRole("button", { name: "나가기" }).click();
    await expect(page.getByText(/자녀 연결이 남아/)).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("logout.png"), fullPage: true });
    await page.goto("/parent");
    await expect(page.getByLabel("보호자 휴대폰 번호 끝 4자리")).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
    const stored = await page.evaluate(() => {
      const key = "campus-os.parent.devices";
      const saved = localStorage.getItem(key)!;
      localStorage.setItem(key, JSON.stringify([...JSON.parse(saved), { id: "b".repeat(64), label: "박*우", until: Date.now() + 60000 }]));
      return saved;
    });
    expect(stored).not.toMatch(/테스트학생|001234|0123|pppppppp|parent-test-session/);
    await page.reload();
    await page.getByLabel("테***생").check();
    await expect(page.getByLabel("박*우")).toBeVisible();
    await expect(page.getByLabel("학생 이름", { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByLabel("보호자 휴대폰 번호 끝 4자리").fill("0123");
    await page.getByRole("button", { name: "확인하고 들어가기" }).click();
    await expect(page.getByRole("banner").getByText("테스트학생")).toBeVisible();
    await expect(page.getByRole("dialog", { name: "보강할 시간을 확인해 주세요" })).toHaveCount(0);
    const verify = calls.find(call => call.path.endsWith("/verify"))!;
    expect(verify.headers["x-parent-device"]).toBe(id);
    expect(verify.body).toEqual({ linkToken: null, challengeToken: "test-challenge", phoneLast4: "0123" });
    await page.getByRole("button", { name: "나가기" }).click();
    await page.route("**/api/v1/parent/forget", route => route.fulfill({ status: 204 }));
    await page.getByRole("button", { name: /자녀 모두 연결 해제/ }).click();
    const dialog = page.getByRole("dialog", { name: /테.*생, 박.*우 기기 기억/ });
    await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();
    await dialog.getByRole("button", { name: "기기 기억 삭제" }).click();
    await expect(page.getByLabel("학원에서 받은 입장 번호 6자리")).toBeVisible();
  });
}

test("보호자 홈과 보드에서 동시 수강 과정과 직접 지정한 과정이 중복되지 않는다", async ({ page }) => {
  await installParentMock(page);
  await page.route("**/api/v1/parent/curriculum", route => route.fulfill({ json: {
    campusId: 1, position: { revision: 1, currentNodeId: "pas1", enrolledNodeIds: ["pas1", "ais1"], currentStageIndex: null, nextNodeId: null, completedNodeIds: [] },
  } }));
  await enterParent(page);
  const card = page.locator("section").filter({ has: page.getByRole("heading", { name: "지금 배우는 과정" }) }).last();
  await expect(card.locator("strong")).toHaveCount(2);
  await card.getByRole("link", { name: "배우는 내용 보기" }).click();
  await expect(page.getByLabel("커리큘럼 연결 보드").locator("[aria-current=step]")).toHaveCount(2);
});
