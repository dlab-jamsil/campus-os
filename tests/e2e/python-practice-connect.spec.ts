import { expect, test, type Page } from "@playwright/test";
import { connectUrl, installPythonPracticeConnectMock, practiceOrigin, sampleChallenge, sampleState } from "./support/python-practice-connect-mock";

const login = async (page: Page, label: string) => {
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.getByRole("button", { name: "로그인", exact: true }).click();
};
const loginWith = async (page: Page, loginId: string) => {
  await page.getByLabel("아이디", { exact: true }).fill(loginId);
  await page.getByLabel("비밀번호", { exact: true }).fill("demo");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
};
const expectNoSecretsOnScreen = async (page: Page) => {
  const text = await page.locator("body").innerText();
  expect(text).not.toContain(sampleState);
  expect(text).not.toContain(sampleChallenge);
};

for (const account of [{ label: "샘플학생01", role: "학생" }, { label: "관리자", role: "관리자" }]) {
  test(`${account.role}는 로그인 후 같은 연결 주소로 돌아와 Python 연습으로 이동한다`, async ({ page }) => {
    const mock = await installPythonPracticeConnectMock(page);
    await page.goto(connectUrl());

    await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
    await expect(page.getByText("로그인하면 Python 연습으로 이동해요.")).toBeVisible();
    await expect(page).toHaveURL(/\/connect\/python-practice\?/);
    await login(page, account.label);

    await page.waitForURL(`${practiceOrigin}/sso/campus/callback?**`);
    const callback = new URL(page.url());
    expect(callback.searchParams.get("state")).toBe(sampleState);
    expect(mock.authorizationRequests).toHaveLength(1);
    expect(mock.authorizationRequests[0].body).toEqual({ clientId: "python-practice", state: sampleState, codeChallenge: sampleChallenge, codeChallengeMethod: "S256", returnPath: "/problems/7" });
    // 쿼리(state·challenge)가 Referer로 API에 전달되지 않는다.
    expect(mock.authorizationRequests[0].referer ?? "").not.toContain(sampleState);
    expect(mock.authorizationRequests[0].referer ?? "").not.toContain("code_challenge");
  });
}

test("강사는 역할 안내를 보고 발급 없이 다른 계정으로 다시 로그인할 수 있다", async ({ page }) => {
  const mock = await installPythonPracticeConnectMock(page);
  await page.goto(connectUrl());
  await login(page, "Young 강사");

  await expect(page.getByRole("heading", { name: "Python 연습은 관리자와 학생만 이용해요" })).toBeFocused();
  await expect(page.getByText("Young 계정으로 로그인했어요.")).toBeVisible();
  expect(mock.authorizationRequests).toHaveLength(0);
  await expectNoSecretsOnScreen(page);

  await page.getByRole("button", { name: "다른 계정으로 로그인" }).click();
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  await expect(page).toHaveURL(/\/connect\/python-practice\?/);
  await login(page, "관리자");
  await page.waitForURL(`${practiceOrigin}/sso/campus/callback?**`);
  expect(mock.authorizationRequests).toHaveLength(1);
});

test("임시 비밀번호 계정은 연결하지 않고 비밀번호 변경으로 안내한다", async ({ page }) => {
  const mock = await installPythonPracticeConnectMock(page);
  await page.goto(connectUrl());
  await loginWith(page, "temp-student");

  await expect(page.getByRole("heading", { name: "비밀번호를 먼저 바꿔 주세요" })).toBeVisible();
  expect(mock.integrationRequests).toHaveLength(0);
  expect(mock.authorizationRequests).toHaveLength(0);
  await page.getByRole("button", { name: "비밀번호 변경" }).click();
  await expect(page).toHaveURL(/\/change-password$/);
  await expect(page.getByRole("heading", { name: "새 비밀번호 설정" })).toBeVisible();
});

test("발급 API가 임시 비밀번호를 거부해도 같은 안내를 보인다", async ({ page }) => {
  await installPythonPracticeConnectMock(page, { authorizationFailures: [{ status: 403, code: "PASSWORD_CHANGE_REQUIRED" }] });
  await page.goto(connectUrl());
  await login(page, "샘플학생01");
  await expect(page.getByRole("heading", { name: "비밀번호를 먼저 바꿔 주세요" })).toBeVisible();
});

test("연동이 꺼져 있으면 설정 조회에서 멈추고, 발급이 404이면 같은 안내를 보인다", async ({ page }) => {
  const off = await installPythonPracticeConnectMock(page, { enabled: false });
  await page.goto(connectUrl());
  await login(page, "샘플학생01");
  await expect(page.getByRole("heading", { name: "Python 연습 연결이 아직 열리지 않았어요" })).toBeVisible();
  expect(off.authorizationRequests).toHaveLength(0);
  await expect(page.getByRole("link", { name: "캠퍼스로 돌아가기" })).toHaveAttribute("href", "/");

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await installPythonPracticeConnectMock(page, { authorizationFailures: [{ status: 404, code: "INTEGRATION_DISABLED" }] });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Python 연습 연결이 아직 열리지 않았어요" })).toBeVisible();
});

test("연결이 끊기면 재시도할 수 있고 다시 누른 버튼은 한 번만 발급한다", async ({ page }) => {
  const mock = await installPythonPracticeConnectMock(page, { authorizationFailures: ["network"], authorizationDelayMs: 300 });
  await page.goto(connectUrl());
  await login(page, "샘플학생01");

  await expect(page.getByRole("heading", { name: "Python 연습으로 이동하지 못했어요" })).toBeVisible();
  await expect(page.getByText("연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.")).toBeVisible();
  await expectNoSecretsOnScreen(page);
  await page.getByRole("button", { name: "오류 정보 복사" }).click();
  const report = page.getByLabel("오류 정보");
  if (await report.count()) {
    await expect(report).not.toHaveValue(new RegExp(sampleState));
    await expect(report).toHaveValue(/화면: \/connect\/python-practice\n/);
  }

  const retry = page.getByRole("button", { name: "다시 시도" });
  await retry.dblclick();
  await expect(page.getByRole("heading", { name: "Python 연습으로 이동하고 있어요" })).toBeVisible();
  await page.waitForURL(`${practiceOrigin}/sso/campus/callback?**`);
  expect(mock.authorizationRequests).toHaveLength(2);
});

test("요청 제한에 걸리면 기다릴 시간을 안내한다", async ({ page }) => {
  await installPythonPracticeConnectMock(page, { authorizationFailures: [{ status: 429, code: "INTEGRATION_RATE_LIMITED", retryAfter: 30 }] });
  await page.goto(connectUrl());
  await login(page, "샘플학생01");
  await expect(page.getByRole("heading", { name: "요청이 많아 잠시 기다려야 해요" })).toBeVisible();
  await expect(page.getByText("30초 뒤에 다시 시도해 주세요.")).toBeVisible();
});

test("등록된 PP 주소가 아닌 응답으로는 이동하지 않는다", async ({ page }) => {
  await installPythonPracticeConnectMock(page, { redirectOrigin: "https://evil.example" });
  await page.goto(connectUrl());
  await login(page, "샘플학생01");
  await expect(page.getByText("Python 연습 주소를 확인하지 못했어요. 캠퍼스 관리자에게 알려 주세요.")).toBeVisible();
  await expect(page).toHaveURL(/\/connect\/python-practice\?/);
});

for (const [name, url] of [
  ["state 누락", connectUrl().replace(/&state=[^&]+/, "")],
  ["client_id 중복", `${connectUrl()}&client_id=python-practice`],
  ["외부 주소로 돌아가기", connectUrl({ return: "//evil.example/" })],
  ["중첩 인코딩 경로", connectUrl({ return: "/%252e%252e/admin" })],
] as const) {
  test(`잘못된 연결 쿼리(${name})는 로그인 전에 거부한다`, async ({ page }) => {
    const mock = await installPythonPracticeConnectMock(page);
    await page.goto(url);
    await expect(page.getByRole("heading", { name: "연결 요청을 확인할 수 없어요" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "로그인" })).toHaveCount(0);
    expect(mock.integrationRequests).toHaveLength(0);
    await expectNoSecretsOnScreen(page);
  });
}

for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 720 }]) {
  test(`${viewport.width}px에서 안내와 버튼이 화면 안에 있고 터치 높이를 지킨다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installPythonPracticeConnectMock(page);
    await page.goto(connectUrl());
    await login(page, "Young 강사");
    const panel = page.getByRole("region", { name: "Python 연습은 관리자와 학생만 이용해요" });
    await expect(panel).toBeVisible();
    const box = (await panel.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const primary = (await page.getByRole("button", { name: "다른 계정으로 로그인" }).boundingBox())!;
    const secondary = (await page.getByRole("link", { name: "캠퍼스로 돌아가기" }).boundingBox())!;
    expect(primary.height).toBeGreaterThanOrEqual(44);
    expect(secondary.height).toBeGreaterThanOrEqual(44);
    if (viewport.width > 600) expect(Math.abs(primary.y - secondary.y)).toBeLessThan(1);
    else expect(secondary.y).toBeGreaterThanOrEqual(primary.y + primary.height);
  });
}
