import { expect, test, type Page } from "@playwright/test";
import { connectUrl, installPythonPracticeConnectMock, practiceOrigin, sampleChallenge, sampleState } from "./support/python-practice-connect-mock";

const login = async (page: Page, label: string) => {
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.getByRole("button", { name: "로그인", exact: true }).click();
};
const loginWith = async (page: Page, loginId: string, password = "demo") => {
  await page.getByLabel("아이디", { exact: true }).fill(loginId);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  // 로그인에 실패하면 버튼 이름이 '다시 로그인'으로 바뀐다.
  await page.getByRole("button", { name: /^(다시 )?로그인$/ }).click();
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

  const heading = page.getByRole("heading", { name: "Python 연습은 관리자와 학생만 이용해요" });
  await expect(heading).toBeFocused();
  // 초점 이동으로 한 번만 읽히도록 live 영역을 두지 않고 본문을 설명으로 연결한다.
  await expect(heading).toHaveAccessibleDescription("지금 계정으로는 연결할 수 없어요. 다른 계정으로 이용하려면 로그아웃한 뒤 다시 로그인해 주세요.");
  await expect(page.locator("[aria-live]")).toHaveCount(0);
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

test("임시 비밀번호 계정은 같은 연결 주소에서 비밀번호를 바꾸고 다시 로그인해 이동한다", async ({ page }) => {
  const mock = await installPythonPracticeConnectMock(page);
  await page.goto(connectUrl());
  await loginWith(page, "temp-student");

  await expect(page.getByRole("heading", { name: "비밀번호를 먼저 바꿔 주세요" })).toBeVisible();
  expect(mock.integrationRequests).toHaveLength(0);
  expect(mock.authorizationRequests).toHaveLength(0);
  await page.getByRole("button", { name: "비밀번호 변경" }).click();
  await expect(page.getByRole("heading", { name: "새 비밀번호 설정" })).toBeVisible();
  await expect(page).toHaveURL(/\/connect\/python-practice\?/);
  await page.getByLabel("새 비밀번호", { exact: true }).fill("new-pass1");
  await page.getByLabel("새 비밀번호 확인", { exact: true }).fill("new-pass1");
  await page.getByRole("button", { name: "비밀번호 변경" }).click();

  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  await expect(page).toHaveURL(/\/connect\/python-practice\?/);
  // 이전 임시 비밀번호로는 로그인되지 않고, 새 비밀번호로 로그인하면 이어서 이동한다.
  await loginWith(page, "temp-student");
  await expect(page.getByRole("alert")).toHaveText("아이디 또는 비밀번호를 확인해 주세요.");
  expect(mock.authorizationRequests).toHaveLength(0);
  await loginWith(page, "temp-student", "new-pass1");
  await page.waitForURL(`${practiceOrigin}/sso/campus/callback?**`);
  expect(mock.authorizationRequests).toHaveLength(1);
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
  await expect(page.getByText("담당 선생님이나 캠퍼스 관리자에게 문의해 주세요.", { exact: false })).toBeVisible();
  expect(off.authorizationRequests).toHaveLength(0);
  await expect(page.getByRole("link", { name: "캠퍼스로 돌아가기" })).toHaveAttribute("href", "/");

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await installPythonPracticeConnectMock(page, { authorizationFailures: [{ status: 404, code: "INTEGRATION_DISABLED" }] });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Python 연습 연결이 아직 열리지 않았어요" })).toBeVisible();
});

test("연결이 끊기면 재시도할 수 있고 다시 누른 버튼은 한 번만 발급한다", async ({ context, page }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const consoleText: string[] = [];
  page.on("console", (message) => consoleText.push(message.text()));
  const mock = await installPythonPracticeConnectMock(page, { authorizationFailures: ["network"], authorizationDelayMs: 300 });
  await page.goto(connectUrl());
  await login(page, "샘플학생01");

  await expect(page.getByRole("heading", { name: "Python 연습으로 이동하지 못했어요" })).toBeVisible();
  await expect(page.getByText("연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.")).toBeVisible();
  await expectNoSecretsOnScreen(page);
  await page.getByRole("button", { name: "오류 정보 복사" }).click();
  await expect(page.getByText("오류 정보를 복사했어요.", { exact: false })).toBeVisible();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  expect(report).toContain("화면: /connect/python-practice\n");
  expect(report).not.toContain(sampleState);
  expect(report).not.toContain(sampleChallenge);

  const retry = page.getByRole("button", { name: "다시 시도" });
  await retry.dblclick();
  await expect(page.getByRole("heading", { name: "Python 연습으로 이동하고 있어요" })).toBeVisible();
  await page.waitForURL(`${practiceOrigin}/sso/campus/callback?**`);
  expect(mock.authorizationRequests).toHaveLength(2);
  for (const line of consoleText) {
    expect(line).not.toContain(sampleState);
    expect(line).not.toContain(sampleChallenge);
  }
});

test("뒤로 가기로 복귀하면 늦게 도착한 설정 응답으로 발급하지 않고 다시 누를 때 한 번만 발급한다", async ({ page }) => {
  const mock = await installPythonPracticeConnectMock(page, { integrationDelayMs: 800 });
  await page.goto(connectUrl());
  await login(page, "샘플학생01");
  await expect(page.getByRole("heading", { name: "Python 연습으로 이동하고 있어요" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Python 연습으로 이동하고 있어요" })).toHaveAttribute("aria-busy", "true");
  await expect.poll(() => mock.integrationRequests.length).toBeGreaterThan(0);

  // bfcache 복귀를 흉내 낸다. 이전 설정 조회는 아직 응답하지 않았다.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect(page.getByRole("heading", { name: "Python 연습으로 이동할까요?" })).toBeVisible();
  await page.waitForTimeout(1200);
  expect(mock.authorizationRequests).toHaveLength(0);
  await expect(page.getByRole("heading", { name: "Python 연습으로 이동할까요?" })).toBeVisible();

  const before = mock.integrationRequests.length;
  await page.getByRole("button", { name: "Python 연습으로 이동" }).click();
  // 새 요청이 진행 중일 때 다시 복귀했다가 곧바로 이어 가도 이전 요청은 발급하지 않는다.
  await expect.poll(() => mock.integrationRequests.length).toBe(before + 1);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await page.getByRole("button", { name: "Python 연습으로 이동" }).click();
  await page.waitForURL(`${practiceOrigin}/sso/campus/callback?**`);
  expect(mock.authorizationRequests).toHaveLength(1);
});

test("요청 제한에 걸리면 기다릴 시간을 안내한다", async ({ page }) => {
  await installPythonPracticeConnectMock(page, { authorizationFailures: [{ status: 429, code: "INTEGRATION_RATE_LIMITED", retryAfter: 30 }] });
  await page.goto(connectUrl());
  await login(page, "샘플학생01");
  await expect(page.getByRole("heading", { name: "요청이 많아 잠시 기다려야 해요" })).toBeVisible();
  await expect(page.getByText(/^(30|29)초 뒤에 다시 시도할 수 있어요\.$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 시도" })).toBeDisabled();
});

test("Retry-After가 지나면 다시 시도 버튼이 켜지고 한 번 더 발급한다", async ({ page }) => {
  const mock = await installPythonPracticeConnectMock(page, { authorizationFailures: [{ status: 429, code: "INTEGRATION_RATE_LIMITED", retryAfter: 2 }] });
  await page.goto(connectUrl());
  await login(page, "샘플학생01");
  await expect(page.getByRole("button", { name: "다시 시도" })).toBeDisabled();
  await expect(page.getByText("지금 다시 시도할 수 있어요.")).toBeVisible({ timeout: 5000 });
  await page.getByRole("button", { name: "다시 시도" }).click();
  await page.waitForURL(`${practiceOrigin}/sso/campus/callback?**`);
  expect(mock.authorizationRequests).toHaveLength(2);
});

test("등록된 PP 주소가 아닌 응답으로는 이동하지 않는다", async ({ page }) => {
  await installPythonPracticeConnectMock(page, { redirectOrigin: "https://evil.example" });
  await page.goto(connectUrl());
  await login(page, "샘플학생01");
  await expect(page.getByText("Python 연습 주소를 확인하지 못했어요. 캠퍼스 관리자에게 알려 주세요.")).toBeVisible();
  await expect(page).toHaveURL(/\/connect\/python-practice\?/);
  // 다시 시도해도 같은 결과라 캠퍼스로 돌아가기가 첫 버튼이다.
  await expect(page.getByRole("region").locator(".primary-button")).toHaveText("캠퍼스로 돌아가기");
  await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible();
});

for (const [name, url] of [
  ["state 누락", connectUrl().replace(/&state=[^&]+/, "")],
  ["client_id 중복", `${connectUrl()}&client_id=python-practice`],
  ["외부 주소로 돌아가기", connectUrl({ return: "//evil.example/" })],
  ["중첩 인코딩 경로", connectUrl({ return: "/%252e%252e/admin" })],
  ["경로 안의 //", connectUrl({ return: "/a//b" })],
  ["인코딩한 /", connectUrl({ return: "/a/%2Fb" })],
  ["점 세그먼트", connectUrl({ return: "/a/./b" })],
  ["인코딩한 공백", connectUrl({ return: "/a%20b" })],
  ["URI에 쓸 수 없는 대괄호", connectUrl({ return: "/a[1]" })],
  ["URI에 쓸 수 없는 세로선", connectUrl({ return: "/a|b" })],
] as const) {
  test(`잘못된 연결 쿼리(${name})는 로그인 전에 거부한다`, async ({ page }) => {
    const mock = await installPythonPracticeConnectMock(page);
    await page.goto(url);
    await expect(page.getByRole("heading", { name: "연결 요청을 확인할 수 없어요" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "로그인" })).toHaveCount(0);
    await expectNoSecretsOnScreen(page);
    expect(mock.apiRequests).toEqual([]);
  });
}

test("인코딩한 대괄호가 든 돌아갈 경로는 그대로 발급 요청에 보낸다", async ({ page }) => {
  const mock = await installPythonPracticeConnectMock(page);
  await page.goto(connectUrl({ return: "/a%5B1%5D" }));
  await login(page, "샘플학생01");
  await page.waitForURL(`${practiceOrigin}/sso/campus/callback?**`);
  expect(mock.authorizationRequests[0].body.returnPath).toBe("/a%5B1%5D");
});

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

for (const width of [1280, 390]) {
  test(`AI Studio는 학생이 계정을 확인한 뒤에만 연결한다 (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await installPythonPracticeConnectMock(page);
    const state = sampleState.slice(0, 43);
    const origin = "https://studio.example.org";
    let issued = 0;
    await page.route("**/integrations/ai-studio", route => route.fulfill({ json: { enabled: true, allowed: true, origin } }));
    await page.route("**/integrations/ai-studio/authorizations", route => {
      issued++;
      expect(route.request().postDataJSON()).toEqual({ clientId: "ai-studio", state, codeChallenge: sampleChallenge, codeChallengeMethod: "S256", returnPath: "/" });
      return route.fulfill({ status: 201, json: { redirectUrl: origin + "/campus/callback?code=" + "x".repeat(43) + "&state=" + state, expiresInSeconds: 60 } });
    });
    await page.route(origin + "/**", route => route.fulfill({ body: "connected" }));
    await page.goto(connectUrl({ client_id: "ai-studio", state, return: "/" }).replace("/connect/python-practice", "/connect/ai-studio"));
    await login(page, "샘플학생01");
    await expect(page.getByRole("heading", { name: "샘플학생01 님" })).toBeVisible();
    expect(issued).toBe(0);
    await page.getByRole("button", { name: "AI Studio 시작하기" }).click();
    await page.waitForURL(origin + "/campus/callback?**");
    expect(issued).toBe(1);
  });
}
