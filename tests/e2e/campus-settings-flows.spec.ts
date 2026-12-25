import { expect, test, type Page } from "@playwright/test";

type MockOptions = {
  omitAi?: boolean;
  zeroGlobalBudget?: boolean;
  costMicroUsd?: number;
  providerReady?: boolean;
  invalidBudget?: boolean;
  usageFailure?: boolean;
  role?: "ADMIN" | "INSTRUCTOR";
  loadStatus?: 403 | 404;
  conflictOnce?: boolean;
  conflictReloadFailureOnce?: boolean;
  validationOnce?: boolean;
  failReloadAfterSave?: boolean;
  emptyAudits?: boolean;
  auditFailureOnce?: boolean;
  /** 서버가 새로 추가한 운영 도우미와 이 화면이 아직 모르는 목적을 함께 내려준다. */
  newPurposes?: boolean;
  /** 이 화면이 모르는 예산 상태를 내려준다. */
  unknownBudgetState?: boolean;
};

const createAudit = (version: number) => ({
  id: 90 + version, actorAccountId: 1, actorName: "캠퍼스 관리자",
  fromVersion: version - 1, toVersion: version,
  changedFields: ["CAMPUS_NAME"], changedAt: "2026-08-21T03:20:00Z",
});

const createSettings = () => ({
  settingId: 11,
  aiAssist: { enabled: false, purposes: [] as string[], dailyLimitPerAccount: 30, monthlyBudgetMicroUsd: 20000000 },
  temporaryPasswordPrefix: "",
  temporaryPasswordDigitCount: 6,
  name: "예시 학원",
  timezone: "Asia/Seoul",
  semesterDefaults: { defaultWeeks: null as number | null, configured: false, suggestedDefaultWeeks: 11 },
  sms: { senderNumberMasked: "010-****-5678" as string | null, senderConfigured: true, providerConfigured: true, ready: true },
  notifications: {
    absence: { enabled: true, timing: "AFTER_CLASS" },
    makeup: { enabled: true, timing: "ONE_DAY_BEFORE" },
    feedback: { enabled: false, timing: "DISABLED" },
  },
  version: 3,
  lastChange: createAudit(3),
});

async function installSettingsApi(page: Page, options: MockOptions = {}) {
  let settings = createSettings();
  if (options.newPurposes) settings.aiAssist = { ...settings.aiAssist, enabled: true, purposes: ["MESSAGE_DRAFT", "OPS_ASSISTANT", "FUTURE_PURPOSE"] };
  const response = () => options.omitAi ? { ...settings, aiAssist: undefined } : settings;
  let audits = options.emptyAudits ? [] : [settings.lastChange];
  let conflict = options.conflictOnce ?? false;
  let conflictReloadFailure = options.conflictReloadFailureOnce ?? false;
  let conflictReloadPending = false;
  let validation = options.validationOnce ?? false;
  let saved = false;
  let reloadFailure = options.failReloadAfterSave ?? false;
  let auditFailure = options.auditFailureOnce ?? false;
  let settingsRequests = 0;
  const updates: Record<string, unknown>[] = [];

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.includes("/ai-assist/")) {
      const usage = path.endsWith("/usage");
      if (usage && options.role === "INSTRUCTOR") return route.fulfill({ status: 403, json: {} });
      const providerReady = options.providerReady ?? false;
      const notice = { noticeVersion: 1, noticeAcknowledged: false };
      if (options.loadStatus === 404) {
        if (usage) return route.fulfill({ status: 404, json: {} });
        return route.fulfill({ json: { ...notice, providerReady, enabled: false, purposes: [], remainingToday: 0, campusBudgetState: "EXHAUSTED" } });
      }
      if (options.invalidBudget) return route.fulfill({ status: 422, json: { code: "AI_ASSIST_INVALID_GLOBAL_BUDGET" } });
      const { enabled, purposes, monthlyBudgetMicroUsd, dailyLimitPerAccount } = settings.aiAssist;
      const committedMicroUsd = options.zeroGlobalBudget ? 0 : 16000000;
      const campusBudgetState = options.zeroGlobalBudget || committedMicroUsd >= monthlyBudgetMicroUsd ? "EXHAUSTED"
        : committedMicroUsd >= monthlyBudgetMicroUsd * 0.8 ? "NEAR_LIMIT" : "OK";
      if (usage) {
        if (options.usageFailure) return route.fulfill({ status: 500, json: {} });
        return route.fulfill({ json: {
          month: "2026-12", monthlyBudgetMicroUsd, committedMicroUsd, campusBudgetState,
          purposes: options.zeroGlobalBudget ? [] : [{ purpose: "MESSAGE_DRAFT", requests: 20, successRate: 0.9, inputTokens: 300,
            outputTokens: 100, costMicroUsd: options.costMicroUsd ?? 15000000, insertionRate: 0.5 },
          ...options.newPurposes ? [
            { purpose: "OPS_ASSISTANT", requests: 6, successRate: 1, inputTokens: 90, outputTokens: 30, costMicroUsd: 600000, insertionRate: 0 },
            { purpose: "FUTURE_PURPOSE", requests: 2, successRate: 0.5, inputTokens: 20, outputTokens: 10, costMicroUsd: 400000, insertionRate: 0 },
            { purpose: "FUTURE_OTHER", requests: 1, successRate: 1, inputTokens: 10, outputTokens: 5, costMicroUsd: 100000, insertionRate: 1 },
          ] : []],
          accounts: options.zeroGlobalBudget ? [] : [{ accountId: 2, actorName: "예시 직원", requests: 20 }],
        } });
      }
      const allowed = options.role === "INSTRUCTOR" ? purposes.filter(p => p === "REPORT_DRAFT" || p === "FEEDBACK_DRAFT") : purposes;
      const usedInLast24Hours = options.zeroGlobalBudget || options.role !== "INSTRUCTOR" ? 0 : 3;
      const remainingToday = Math.max(0, dailyLimitPerAccount - usedInLast24Hours);
      return route.fulfill({ json: {
        ...notice, providerReady, purposes: allowed, campusBudgetState: options.unknownBudgetState ? "FUTURE_STATE" : campusBudgetState, remainingToday,
        enabled: providerReady && enabled && allowed.length > 0 && remainingToday > 0 && campusBudgetState !== "EXHAUSTED",
      } });
    }
    if (path.endsWith("/auth/login")) return route.fulfill({ json: { accessToken: "access", refreshToken: "refresh", tokenType: "Bearer", expiresIn: 3600, passwordChangeRequired: false } });
    if (path.endsWith("/auth/refresh")) return route.fulfill({ json: { accessToken: "access-2", refreshToken: "refresh-2", tokenType: "Bearer", expiresIn: 3600, passwordChangeRequired: false } });
    if (path.endsWith("/auth/logout")) return route.fulfill({ status: 204, body: "" });
    if (path.endsWith("/accounts/me")) {
      const role = options.role ?? "ADMIN";
      return route.fulfill({ json: { id: role === "ADMIN" ? 1 : 2, campusId: 1, loginId: role === "ADMIN" ? "admin" : "young", displayName: role === "ADMIN" ? "캠퍼스 관리자" : "Young", role, status: "ACTIVE", capabilities: [], studentId: null, active: true, locked: false, temporaryPassword: false } });
    }
    if (path.endsWith("/dashboard") && request.method() === "GET") {
      if (options.role === "INSTRUCTOR") return route.fulfill({ json: { role: "INSTRUCTOR", date: "2026-08-25", weekStart: "2026-08-24", weekEnd: "2026-08-30", feedbackTodoCount: 0, classes: [] } });
      return route.fulfill({ json: { role: "ADMIN", date: "2026-08-25", classCount: 0, rosterCount: 0, checkedAttendanceCount: 0, lateCount: 0, absentCount: 0, notArrivedCount: 0, pendingMakeupCount: 0, unconfirmedOperationCount: 0 } });
    }
    if (path.endsWith("/notifications") && request.method() === "GET") {
      return route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, unreadCount: 0 } });
    }
    if (path.endsWith("/announcements") && request.method() === "GET") return route.fulfill({ json: [] });
    if (path.endsWith("/campus/settings") && request.method() === "GET") {
      settingsRequests += 1;
      if (options.loadStatus && !saved) return route.fulfill({ status: options.loadStatus, json: {} });
      if (conflictReloadPending && conflictReloadFailure) {
        conflictReloadPending = false;
        conflictReloadFailure = false;
        return route.fulfill({ status: 500, json: {} });
      }
      if (saved && reloadFailure) { reloadFailure = false; return route.fulfill({ status: 500, json: {} }); }
      return route.fulfill({ json: response() });
    }
    if (path.endsWith("/campus/settings/audits") && request.method() === "GET") {
      if (auditFailure) { auditFailure = false; return route.fulfill({ status: 500, json: {} }); }
      return route.fulfill({ json: audits });
    }
    if (path.endsWith("/campus/settings") && request.method() === "PATCH") {
      if (validation) { validation = false; return route.fulfill({ status: 400, json: {} }); }
      if (conflict) {
        conflict = false;
        conflictReloadPending = true;
        settings = { ...settings, name: "다른 관리자의 최신 이름", version: 7, lastChange: createAudit(7) };
        audits = [settings.lastChange, ...audits];
        return route.fulfill({ status: 409, json: {} });
      }
      const body = request.postDataJSON() as Record<string, unknown>;
      const aiAssist = (body.aiAssist ?? settings.aiAssist) as typeof settings.aiAssist;
      if (aiAssist.dailyLimitPerAccount < 0 || aiAssist.monthlyBudgetMicroUsd < 0) return route.fulfill({ status: 400, json: {} });
      settings.aiAssist = aiAssist;
      updates.push(body);
      const hasSenderPatch = Object.prototype.hasOwnProperty.call(body, "smsSenderNumber");
      const sender = hasSenderPatch ? body.smsSenderNumber as string | null : undefined;
      const weeks = body.defaultSemesterWeeks as number | null;
      const nextVersion = settings.version + 1;
      settings = {
        ...settings,
        temporaryPasswordPrefix: body.temporaryPasswordPrefix as string,
        temporaryPasswordDigitCount: body.temporaryPasswordDigitCount as number,
        name: body.name as string,
        timezone: body.timezone as string,
        semesterDefaults: { defaultWeeks: weeks, configured: weeks !== null, suggestedDefaultWeeks: 11 },
        sms: hasSenderPatch
          ? { ...settings.sms, senderNumberMasked: sender ? "02-***-4567" : null, senderConfigured: sender !== null, ready: sender !== null && settings.sms.providerConfigured }
          : settings.sms,
        notifications: {
          absence: body.absenceNotification as typeof settings.notifications.absence,
          makeup: body.makeupNotification as typeof settings.notifications.makeup,
          feedback: body.feedbackNotification as typeof settings.notifications.feedback,
        },
        version: nextVersion,
        lastChange: createAudit(nextVersion),
      };
      audits = [settings.lastChange, ...audits];
      saved = true;
      return route.fulfill({ json: response() });
    }
    return route.fulfill({ status: 404, json: {} });
  });

  return { getSettingsRequests: () => settingsRequests, getUpdates: () => updates };
}

async function login(page: Page, loginId = "admin") {
  await page.getByLabel("아이디", { exact: true }).fill(loginId);
  await page.getByLabel("비밀번호", { exact: true }).fill("demo");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
}

test("관리자는 마스킹 발신번호를 유지·교체·해제한다", async ({ page }) => {
  const mock = await installSettingsApi(page);
  await page.goto("/settings");
  await login(page);

  await expect(page.getByText("010-****-5678", { exact: true })).toBeVisible();
  await expect(page.getByText("아직 저장하지 않았습니다. 11주는 추천 기간입니다.")).toBeVisible();
  await expect(page.getByText("아직 변경 이력이 없습니다.")).toHaveCount(0);

  await page.getByLabel("캠퍼스명").fill("새 예시 캠퍼스");
  await page.getByLabel("기본 학기 주수").fill("12");
  await page.getByRole("button", { name: "설정 저장" }).click();
  await expect(page.getByText("캠퍼스 설정을 저장했습니다.")).toBeVisible();
  expect(mock.getUpdates()[0]).toMatchObject({ name: "새 예시 캠퍼스", defaultSemesterWeeks: 12, version: 3 });
  expect(mock.getUpdates()[0]).not.toHaveProperty("smsSenderNumber");
  expect(mock.getUpdates()[0]).not.toHaveProperty("campusId");
  expect(mock.getUpdates()[0]).not.toHaveProperty("senderNumberMasked");

  await page.getByLabel("발신번호 변경").fill("02-123-4567");
  await page.getByRole("button", { name: "설정 저장" }).click();
  expect(mock.getUpdates()[1]).toMatchObject({ smsSenderNumber: "02-123-4567", version: 4 });

  await page.getByLabel("발신번호 설정 해제").check();
  await page.getByRole("button", { name: "설정 저장" }).click();
  await expect(page.getByText("미설정").first()).toBeVisible();
  expect(mock.getUpdates()[2]).toMatchObject({ smsSenderNumber: null, version: 5 });
});

test("revision 충돌은 성공으로 보이지 않고 canonical 설정을 다시 표시한다", async ({ page }) => {
  await installSettingsApi(page, { conflictOnce: true });
  await page.goto("/settings");
  await login(page);
  await page.getByLabel("캠퍼스 월 예산(미국 달러)").fill("9");
  await page.getByLabel("캠퍼스명").fill("충돌할 이름");
  await page.getByLabel("발신번호 변경").fill("02-123-4567");
  await page.getByRole("button", { name: "설정 저장" }).click();

  await expect(page.getByText(/다른 관리자가 먼저 변경했습니다/)).toBeVisible();
  await expect(page.getByLabel("캠퍼스명")).toHaveValue("다른 관리자의 최신 이름");
  await expect(page.getByLabel("캠퍼스 월 예산(미국 달러)")).toHaveValue("20");
  await expect(page.getByText(/revision/i)).toHaveCount(0);
  await expect(page.getByText("캠퍼스 설정을 저장했습니다.")).toHaveCount(0);
});

test("revision 충돌 뒤 canonical 조회 실패는 저장을 잠그고 재조회 성공 뒤에만 푼다", async ({ page }) => {
  await installSettingsApi(page, { conflictOnce: true, conflictReloadFailureOnce: true });
  await page.goto("/settings");
  await login(page);
  await page.getByLabel("캠퍼스 월 예산(미국 달러)").fill("9");
  await page.getByLabel("캠퍼스명").fill("충돌할 이름");
  await page.getByLabel("발신번호 변경").fill("02-123-4567");
  await page.getByRole("button", { name: "설정 저장" }).click();

  await expect(page.getByText(/최신 설정을 불러오지 못했습니다/)).toBeVisible();
  await expect(page.getByRole("button", { name: "최신 설정 확인 필요" })).toBeDisabled();
  await expect(page.getByText(/최신 설정을 불러왔으니/)).toHaveCount(0);
  await page.getByRole("button", { name: "최신 설정 다시 불러오기" }).click();
  await expect(page.getByLabel("캠퍼스명")).toHaveValue("다른 관리자의 최신 이름");
  await expect(page.getByRole("button", { name: "설정 저장" })).toBeEnabled();
  await expect(page.getByText(/최신 설정을 불러오지 못했습니다/)).toHaveCount(0);
});

test("저장 성공 뒤 reload 실패는 저장 결과를 유지하고 별도 재시도를 제공한다", async ({ page }) => {
  await installSettingsApi(page, { failReloadAfterSave: true });
  await page.goto("/settings");
  await login(page);
  await page.getByLabel("캠퍼스명").fill("저장된 캠퍼스명");
  await page.getByLabel("발신번호 변경").fill("02-123-4567");
  await page.getByRole("button", { name: "설정 저장" }).click();

  await expect(page.getByLabel("캠퍼스명")).toHaveValue("저장된 캠퍼스명");
  await expect(page.getByText("설정 화면은 유지했지만 최신 설정 또는 변경 이력을 모두 확인하지 못했습니다.")).toBeVisible();
  await page.getByRole("button", { name: "최신 설정 다시 불러오기" }).click();
  await expect(page.getByText("설정 화면은 유지했지만 최신 설정 또는 변경 이력을 모두 확인하지 못했습니다.")).toHaveCount(0);
});

test("감사 이력만 실패해도 설정을 숨기지 않고 다시 불러올 수 있다", async ({ page }) => {
  await installSettingsApi(page, { auditFailureOnce: true });
  await page.goto("/settings");
  await login(page);
  await expect(page.getByLabel("캠퍼스명")).toHaveValue("예시 학원");
  await expect(page.getByText("설정 화면은 유지했지만 최신 설정 또는 변경 이력을 모두 확인하지 못했습니다.")).toBeVisible();
  await page.getByRole("button", { name: "최신 설정 다시 불러오기" }).click();
  await expect(page.getByLabel("최근 변경 이력").getByText("캠퍼스 관리자", { exact: true })).toBeVisible();
});

test("변경 이력이 없으면 fixture 없이 빈 상태를 표시한다", async ({ page }) => {
  await installSettingsApi(page, { emptyAudits: true });
  await page.goto("/settings");
  await login(page);
  await expect(page.getByText("아직 변경 이력이 없습니다.")).toBeVisible();
});

test("validation, 403, 404 상태는 성공과 구분하고 다시 불러올 수 있다", async ({ page }) => {
  await installSettingsApi(page, { validationOnce: true });
  await page.goto("/settings");
  await login(page);
  await page.getByLabel("발신번호 변경").fill("02-123-4567");
  await page.getByRole("button", { name: "설정 저장" }).click();
  await expect(page.getByText("입력한 설정을 확인해 주세요.", { exact: true })).toBeVisible();
  await expect(page.getByText("캠퍼스 설정을 저장했습니다.")).toHaveCount(0);
});

for (const status of [403, 404] as const) {
  test(`${status} 조회 오류는 원인을 구분하고 retry를 제공한다`, async ({ page }) => {
    await installSettingsApi(page, { loadStatus: status });
    await page.goto("/settings");
    await login(page);
    await expect(page.getByText(status === 403
      ? "캠퍼스 설정은 관리자만 확인하고 변경할 수 있습니다."
      : "캠퍼스 설정이 아직 만들어지지 않았어요.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "다시 불러오기" })).toBeVisible();
  });
}

test("강사는 설정 URL에 직접 진입해도 설정 API를 요청하지 않고 기본 화면으로 돌아간다", async ({ page }) => {
  const mock = await installSettingsApi(page, { role: "INSTRUCTOR" });
  await page.goto("/settings");
  await login(page, "young");
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(mock.getSettingsRequests()).toBe(0);
});

test("저장 중 다른 캠퍼스 관리자로 전환하면 이전 PATCH 응답과 안내를 폐기한다", async ({ page }) => {
  const firstSettings = { ...createSettings(), name: "첫 번째 캠퍼스", settingId: 11 };
  const secondSettings = {
    ...createSettings(),
    name: "두 번째 캠퍼스",
    settingId: 22,
    sms: { senderNumberMasked: "02-****-2222", senderConfigured: true, providerConfigured: true, ready: true },
  };
  let releaseFirstPut = () => undefined;
  let markFirstPutStarted = () => undefined;
  const firstPutHeld = new Promise<void>((resolve) => { releaseFirstPut = resolve; });
  const firstPutStarted = new Promise<void>((resolve) => { markFirstPutStarted = resolve; });

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const authorization = request.headers().authorization ?? "";
    if (path.endsWith("/auth/login")) {
      const loginId = (request.postDataJSON() as { loginId: string }).loginId;
      return route.fulfill({ json: { accessToken: `access-${loginId}`, refreshToken: `refresh-${loginId}`, tokenType: "Bearer", expiresIn: 3600, passwordChangeRequired: false } });
    }
    if (path.endsWith("/auth/logout")) return route.fulfill({ status: 204, body: "" });
    if (path.endsWith("/accounts/me")) {
      const second = authorization.includes("admin-b");
      return route.fulfill({ json: { id: second ? 2 : 1, campusId: second ? 2 : 1, loginId: second ? "admin-b" : "admin", displayName: second ? "두 번째 관리자" : "첫 번째 관리자", role: "ADMIN", status: "ACTIVE", capabilities: [], studentId: null, active: true, locked: false, temporaryPassword: false } });
    }
    if (path.endsWith("/campus/settings") && request.method() === "GET") {
      return route.fulfill({ json: authorization.includes("admin-b") ? secondSettings : firstSettings });
    }
    if (path.endsWith("/campus/settings/audits")) return route.fulfill({ json: [] });
    if (path.endsWith("/campus/settings") && request.method() === "PATCH") {
      markFirstPutStarted();
      await firstPutHeld;
      await route.fulfill({ json: { ...firstSettings, name: "이전 캠퍼스 저장 응답", version: 4 } }).catch(() => undefined);
      return;
    }
    return route.fulfill({ status: 404, json: {} });
  });

  await page.goto("/settings");
  await login(page);
  await page.getByLabel("발신번호 변경").fill("02-123-4567");
  await page.getByRole("button", { name: "설정 저장" }).click();
  await firstPutStarted;
  await page.getByRole("button", { name: /첫 번째 관리자/ }).last().click();
  await page.getByRole("button", { name: "로그아웃" }).click();
  await page.goto("/settings");
  await login(page, "admin-b");
  await expect(page.getByLabel("캠퍼스명")).toHaveValue("두 번째 캠퍼스");

  releaseFirstPut();
  await page.waitForTimeout(100);
  await expect(page.getByLabel("캠퍼스명")).toHaveValue("두 번째 캠퍼스");
  await expect(page.getByText("이전 캠퍼스 저장 응답")).toHaveCount(0);
  await expect(page.getByText("캠퍼스 설정을 저장했습니다.")).toHaveCount(0);
});

test("좁은 화면에서도 운영값과 저장 동작을 세로 흐름으로 사용할 수 있다", async ({ page }) => {
  await installSettingsApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings");
  await login(page);
  await expect(page.getByLabel("캠퍼스명")).toBeVisible();
  await expect(page.getByRole("button", { name: "설정 저장" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

for (const width of [1280, 768, 390]) {
  test(`공통 설정 컨트롤은 ${width}px에서 인접 필드와 겹치지 않는다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await installSettingsApi(page);
    await page.goto("/settings");
    await login(page);
    const name = page.getByLabel("캠퍼스명", { exact: true });
    const timezone = page.getByLabel("시간대", { exact: true });
    await name.fill("긴 한국어 캠퍼스 이름을 입력해도 설정과 저장 버튼이 겹치지 않습니다");
    await expect(name).toHaveCSS("border-radius", "6px");
    await expect(name).toHaveCSS("font-size", "16px");
    const a = await name.boundingBox();
    const b = await timezone.boundingBox();
    expect(a!.height).toBe(b!.height);
    expect(a!.height).toBeGreaterThanOrEqual(40);
    expect(a!.x + a!.width <= b!.x || a!.y + a!.height <= b!.y).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const prefix = page.getByLabel("접두어", { exact: true });
    const digits = page.getByLabel("숫자 자리수");
    await prefix.fill("abc_");
    await digits.selectOption("4");
    const prefixBox = await prefix.boundingBox();
    const digitsBox = await digits.boundingBox();
    expect(prefixBox!.height).toBe(digitsBox!.height);
    if (width >= 768) expect(prefixBox!.y).toBe(digitsBox!.y);
    else expect(prefixBox!.y + prefixBox!.height).toBeLessThanOrEqual(digitsBox!.y);
    await expect(page.getByLabel("임시 비밀번호 미리보기")).toHaveText("abc_0123");
    const panel = page.getByRole("region", { name: "AI 작성 도우미" });
    const status = panel.getByRole("status");
    await expect(status).toContainText("80% 이상");
    await expect(status).toHaveAttribute("data-warning", "true");
    await expect(panel).toContainText("2026년 12월 사용량");
    await expect(panel.getByRole("cell", { name: "$15.00" })).toBeVisible();
    await expect(panel).toContainText("AI 공급자가 준비되지 않아");
    const daily = await panel.getByLabel("계정별 24시간").boundingBox();
    const budget = await panel.getByLabel("캠퍼스 월 예산(미국 달러)").boundingBox();
    expect(daily!.height).toBeGreaterThanOrEqual(44);
    expect(daily!.height).toBe(budget!.height);
    if (width >= 768) expect(daily!.y).toBe(budget!.y);
    else expect(daily!.y + daily!.height).toBeLessThanOrEqual(budget!.y);
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const toggle = panel.getByLabel("이 캠퍼스에서 사용");
    await expect(toggle.locator("..")).toHaveCSS("display", "flex");
    const toggleBox = await toggle.locator("..").boundingBox();
    const gap = (await status.boundingBox())!.y - toggleBox!.y - toggleBox!.height;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(8);
    await toggle.focus();
    await page.keyboard.press("Tab");
    await expect(panel.getByLabel("문자 초안", { exact: true })).toBeFocused();
    await page.evaluate(() => window.scrollTo(0, 0));
    const clip = await panel.boundingBox();
    await page.screenshot({ fullPage: true, clip: clip!, path: info.outputPath(`ai-settings-${width}.png`) });
    await page.screenshot({ path: info.outputPath(`settings-${width}.png`), fullPage: true });
  });
}

for (const digits of [4, 8]) test(`임시 비밀번호 접두어와 ${digits}자리 규칙을 저장하고 다시 표시한다`, async ({ page }) => {
  const api = await installSettingsApi(page);
  await page.goto("/settings");
  await login(page);
  const prefix = digits === 4 ? "a" : "abc_";
  await page.getByLabel("접두어", { exact: true }).fill(prefix);
  await page.getByLabel("숫자 자리수").selectOption(String(digits));
  await expect(page.getByLabel("임시 비밀번호 미리보기")).toHaveText(`${prefix}${"01234567".slice(0, digits)}`);
  await page.getByRole("button", { name: "설정 저장" }).click();
  await expect.poll(() => api.getUpdates().length).toBe(1);
  expect(api.getUpdates()[0]).toMatchObject({ temporaryPasswordPrefix: prefix, temporaryPasswordDigitCount: digits, version: 3 });
  await expect(page.getByText("캠퍼스 설정을 저장했습니다.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("접두어", { exact: true })).toHaveValue(prefix);
  await page.getByLabel("접두어", { exact: true }).fill("");
  await expect(page.getByText(`총 ${digits}자`, { exact: true })).toBeVisible();
  if (digits === 4) {
    await page.getByRole("button", { name: "설정 저장" }).click();
    await expect(page.getByRole("alert")).toHaveText("임시 비밀번호가 5자 이상이 되도록 접두어나 자리수를 늘려 주세요");
    expect(api.getUpdates()).toHaveLength(1);
    await page.getByLabel("숫자 자리수").selectOption("5");
    await expect(page.getByText("총 5자", { exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "설정 저장" }).click();
  await expect.poll(() => api.getUpdates().length).toBe(2);
  expect(api.getUpdates()[1]).toMatchObject({ temporaryPasswordPrefix: "", temporaryPasswordDigitCount: Math.max(5, digits) });
});

for (const channel of ["SMS", "ALIMTALK"]) {
  test(channel + " 테스트만 켜진 상태에서 취소하면 요청하지 않고 확인하면 한 건만 보낸다", async ({ page }) => {
    await installSettingsApi(page);
    const sent: unknown[] = [];
    await page.route("**/api/v1/messages/integration**", route => {
      if (route.request().method() === "POST") {
        sent.push(route.request().postDataJSON());
        return route.fulfill({ json: { status: channel === "SMS" ? "ACCEPTED" : "UNKNOWN" } });
      }
      return route.fulfill({ json: {
        smsLive: false, alimtalkLive: false, smsTest: true, alimtalkTest: true,
        smsContent: "테스트 문자입니다.", sender: "***-1234",
        templates: [{ id: 23, revision: "r1", name: "출결", content: "테스트님 등원" }],
      } });
    });
    await page.setViewportSize({ width: channel === "SMS" ? 1280 : 390, height: 844 });
    await page.goto("/settings");
    await login(page);
    await expect(page.getByText("테스트만 가능")).toHaveCount(2);
    await page.getByText("테스트 발송", { exact: true }).click();
    await page.getByLabel("발송 방식").selectOption(channel);
    const preview = page.getByRole("button", { name: "발송 내용 확인" });
    await expect(preview).toBeDisabled();
    await page.getByLabel("받을 휴대전화 번호").fill("010-0000-0000");
    if (channel === "ALIMTALK") {
      await expect(preview).toBeDisabled();
      await page.getByLabel("승인 양식").selectOption("23");
    }
    await preview.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(channel === "SMS" ? "테스트 문자입니다." : "테스트님 등원");
    await dialog.getByText("취소").click();
    expect(sent).toHaveLength(0);
    await preview.click();
    await dialog.getByText("1건 보내기").click();
    await expect(page.getByText(channel === "SMS" ? /1건을 접수/ : /접수 여부를 알 수/)).toBeVisible();
    expect(sent).toEqual([{ channel, phone: "01000000000", requestId: expect.any(String),
      ...(channel === "SMS" ? {} : { templateId: 23, revision: "r1" }) }]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  });
}

test("연동 조회 실패 후 새로고침하면 미설정 채널과 승인 양식이 없는 상태를 구분한다", async ({ page }) => {
  await installSettingsApi(page);
  let state = "failed";
  await page.route("**/api/v1/messages/integration**", route => {
    if (state === "failed") return route.fulfill({ status: 503 });
    return route.fulfill({ json: {
      smsLive: false, alimtalkLive: false, smsTest: state === "test", alimtalkTest: state === "test",
      smsContent: "테스트 문자입니다.", templates: [],
    } });
  });
  await page.goto("/settings");
  await login(page);
  const panel = page.getByRole("region", { name: "뿌리오 연동" });
  const refresh = panel.getByRole("button", { name: "연동 상태 새로고침" });
  await expect(panel).toContainText("연동 상태를 불러오지 못했습니다.");
  state = "disabled";
  await refresh.click();
  await expect(panel.getByText("미설정")).toHaveCount(2);
  await expect(panel.getByText("테스트 발송")).toHaveCount(0);
  state = "test";
  await refresh.click();
  await expect(panel).toContainText("승인 양식 필요");
  await panel.getByText("테스트 발송").click();
  await panel.getByLabel("발송 방식").selectOption("ALIMTALK");
  await panel.getByLabel("받을 휴대전화 번호").fill("01000000000");
  await expect(panel.getByRole("button", { name: "발송 내용 확인" })).toBeDisabled();
});

test("등하원 알림톡은 운영 연결과 양식을 확인하고 관리자 확인 후에만 자동 발송을 바꾼다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installSettingsApi(page);
  let live = false;
  let mixed = false;
  let conflict = false;
  const writes: unknown[] = [];
  const settings = { version: 3, enabled: false, startsAt: "08:30:00", endsAt: "20:00:00", absenceAfterMinutes: 25 };
  await page.route("**/api/v1/messages/integration", route => route.fulfill({ json: {
    smsLive: false, alimtalkLive: live, smsTest: false, alimtalkTest: true, smsContent: "", templates: [],
  } }));
  await page.route("**/api/v1/messages/templates", route => route.fulfill({ json: [11, 12].map(id => ({
    id, code: String(id), name: String(id), content: "안내", channel: "ALIMTALK", active: true, version: 1,
    defaultChannelPolicy: "ALIMTALK_ONLY", alimtalkSendable: true,
  })) }));
  await page.route("**/api/v1/campus/settings/attendance-notifications", route => {
    if (route.request().method() === "PUT") {
      const input = route.request().postDataJSON();
      writes.push(input);
      if (conflict) return route.fulfill({ status: 409, json: { message: "설정 변경" } });
      settings.enabled = input.enabled;
      settings.version++;
    }
    const ids: Record<string, number> = { ARRIVAL: 11, DEPARTURE: 12, ...(mixed ? { LATE: 11 } : {}) };
    return route.fulfill({ json: { ...settings, templates: ["ARRIVAL", "DEPARTURE", "ABSENCE", "LATE"].map(kind => ({
      kind, templateId: ids[kind] ?? null, supported: true, state: ids[kind] ? "READY" : "NOT_CONNECTED",
    })) } });
  });
  await page.goto("/settings");
  await login(page);
  const toggle = page.getByRole("switch", { name: "등하원 알림톡 자동 발송" });
  const refresh = page.getByRole("button", { name: "연동 상태 새로고침" });
  await expect(toggle).toBeDisabled();
  for (const [width, height] of [[1280, 720], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const box = await toggle.boundingBox();
    const text = await page.getByText("등하원 알림톡 자동 발송", { exact: true }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeGreaterThan(text!.x + text!.width);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  }
  live = true;
  await refresh.click();
  await expect(toggle).toBeEnabled();
  await toggle.press("Space");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("08:30–20:00");
  await dialog.getByText("취소").click();
  expect(writes).toHaveLength(0);
  await toggle.click();
  await dialog.getByText("자동 발송 켜기").click();
  await expect(toggle).toBeChecked();
  expect(writes).toEqual([{ ...settings, version: 3, enabled: true, templates: { ARRIVAL: 11, DEPARTURE: 12 } }]);
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  expect(writes[1]).toMatchObject({ enabled: false, version: 4 });
  conflict = true;
  await toggle.click();
  await dialog.getByText("자동 발송 켜기").click();
  await expect(page.getByText(/다른 관리자가 출석 알림/)).toBeVisible();
  mixed = true;
  await refresh.click();
  await expect(page.getByText(/다른 알림도 연결/)).toBeVisible();
  await expect(toggle).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("AI 설정 저장 실패 시 입력을 유지하고 다시 저장하면 예산 소진을 표시한다", async ({ page }) => {
  const mock = await installSettingsApi(page, { validationOnce: true, providerReady: true });
  await page.goto("/settings");
  await login(page);
  await page.getByLabel("이 캠퍼스에서 사용").check();
  await page.getByLabel("문자 초안", { exact: true }).check();
  await page.getByLabel("계정별 24시간").fill("12");
  const budget = page.getByLabel("캠퍼스 월 예산(미국 달러)");
  await budget.fill("15.000001");
  const save = page.getByRole("button", { name: "설정 저장" });
  await save.click();
  await expect(page.getByText("입력한 설정을 확인해 주세요.")).toBeVisible();
  await expect(budget).toHaveValue("15.000001");
  await save.click();
  await expect(page.getByText(/사용할 수 있는 월 예산이 없습니다/)).toBeVisible();
  expect(mock.getUpdates()[0].aiAssist).toEqual({
    enabled: true, purposes: ["MESSAGE_DRAFT"], dailyLimitPerAccount: 12, monthlyBudgetMicroUsd: 15000001,
  });
  await expect(budget).toHaveValue("15.000001");
});

for (const invalidBudget of [false, true]) {
  test(`AI 사용량 조회 실패를 0회로 표시하지 않는다 (예산 오류 ${invalidBudget})`, async ({ page }) => {
    const options = { invalidBudget, usageFailure: true };
    await installSettingsApi(page, options);
    await page.goto("/settings");
    await login(page);
    const panel = page.getByRole("region", { name: "AI 작성 도우미" });
    await expect(panel).toContainText(invalidBudget ? "전체 월 예산을 확인할 수 없습니다" : "이번 달 사용량 · 불러오지 못했습니다");
    await expect(panel.getByRole("progressbar")).toHaveCount(0);
    options.invalidBudget = options.usageFailure = false;
    await panel.getByRole("button", { name: "AI 상태와 사용량 다시 확인" }).click();
    await expect(panel).toContainText("$16.00 / $20.00");
  });
}

test("AI 설정이 없으면 영역을 숨기고 기존 설정만 저장한다", async ({ page }) => {
  const mock = await installSettingsApi(page, { omitAi: true });
  await page.goto("/settings");
  await login(page);
  await page.getByLabel("캠퍼스명").fill("새 예시 캠퍼스");
  await expect(page.getByRole("region", { name: "AI 작성 도우미" })).toHaveCount(0);
  await page.getByRole("button", { name: "설정 저장" }).click();
  await expect.poll(() => mock.getUpdates().length).toBe(1);
  expect(mock.getUpdates()[0]).not.toHaveProperty("aiAssist");
});

test("전체 예산이 0이어도 캠퍼스 예산을 모두 썼다고 안내하지 않는다", async ({ page }) => {
  await installSettingsApi(page, { zeroGlobalBudget: true, providerReady: true });
  await page.goto("/settings");
  await login(page);
  const panel = page.getByRole("region", { name: "AI 작성 도우미" });
  await expect(panel.getByRole("status")).toContainText("사용할 수 있는 월 예산이 없습니다");
  await expect(panel).toContainText("$0.00 / $20.00");
});

test("1센트보다 작은 AI 정산액을 0과 구별한다", async ({ page }) => {
  await installSettingsApi(page, { costMicroUsd: 9999 });
  await page.goto("/settings");
  await login(page);
  await expect(page.getByRole("cell", { name: "$0.01 미만" })).toBeVisible();
});

test("새 AI 목적이 섞인 응답에도 설정과 사용량을 보여 주고 모르는 목적은 저장할 때 유지한다", async ({ page }) => {
  const mock = await installSettingsApi(page, { newPurposes: true, providerReady: true });
  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    if (width === 1280) { await page.goto("/settings"); await login(page); }
    const panel = page.getByRole("region", { name: "AI 작성 도우미" });
    await expect(panel.getByRole("status")).toContainText("현재 상태 · 사용 가능");
    await expect(panel.getByLabel("운영 도우미", { exact: true })).toBeChecked();
    // 도우미 패널과 같은 이름이고, 쓰임은 짧은 설명으로 연결한다.
    await expect(panel.getByLabel("운영 도우미", { exact: true })).toHaveAccessibleDescription("상단 바에서 대화로 결석 예정을 등록·취소");
    if (process.env.OPS_ASSISTANT_SHOTS) await panel.getByRole("group", { name: "허용할 용도" }).screenshot({ path: `${process.env.OPS_ASSISTANT_SHOTS}/236-settings-${width}.png` });
    await expect(panel.getByLabel("문자 초안", { exact: true })).toBeChecked();
    const note = panel.getByText("기타 AI 기능 1개는 켜진 상태 그대로 저장됩니다. 모두 끄려면 이 캠퍼스에서 AI 사용을 해제하세요.");
    await expect(note).toBeVisible();
    await expect(panel.getByRole("group", { name: "허용할 용도" })).toHaveAccessibleDescription(/기타 AI 기능 1개는/);
    await expect(panel).toContainText("2026년 12월 사용량 · 29회");
    const table = panel.getByRole("table", { name: "용도별 이번 달 사용량" });
    await expect(table.getByRole("rowheader")).toHaveText(["문자 초안", "운영 도우미", "기타 AI 기능"]);
    // 모르는 목적 두 행은 한 행으로 합친다: 요청 3회, 성공 2/3, 삽입 1/2, 정산 $0.50
    await expect(table.getByRole("row", { name: /기타 AI 기능/ }).getByRole("cell")).toHaveText(["3회", "66.7%", "50%", "$0.50"]);
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (process.env.CAPTURE_REVIEW) {
      await panel.scrollIntoViewIfNeeded();
      await panel.screenshot({ path: `docs/reviews/234/ai-settings-${width}.png`, animations: "disabled" });
    }
  }
  await page.getByLabel("운영 도우미", { exact: true }).uncheck();
  await page.getByRole("button", { name: "설정 저장" }).click();
  await expect.poll(() => mock.getUpdates().length).toBe(1);
  expect(mock.getUpdates()[0].aiAssist).toEqual({
    enabled: true, purposes: ["MESSAGE_DRAFT", "FUTURE_PURPOSE"], dailyLimitPerAccount: 30, monthlyBudgetMicroUsd: 20000000,
  });
  await expect(page.getByLabel("운영 도우미", { exact: true })).not.toBeChecked();
});

test("모르는 예산 상태는 예산 소진으로 단정하지 않고 확인할 수 없다고 안내한다", async ({ page }) => {
  await installSettingsApi(page, { newPurposes: true, providerReady: true, unknownBudgetState: true });
  await page.goto("/settings");
  await login(page);
  const status = page.getByRole("region", { name: "AI 작성 도우미" }).getByRole("status");
  await expect(status).toContainText("현재 상태 · 사용 가능");
  await expect(status).toContainText("월 예산 상태를 확인할 수 없습니다.");
  await expect(status).toHaveAttribute("data-warning", "true");
  await expect(status).not.toContainText("사용할 수 있는 월 예산이 없습니다");
  await expect(status).not.toContainText("80% 이상");
});
