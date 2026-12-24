import type { Page, Request } from "@playwright/test";

/** 연결 화면 전용 모의 API. 운영 서비스나 실제 백엔드에 접근하지 않는다. */
export const practiceOrigin = "https://practice.example.org";
export const sampleState = "Sample-State_0123456789abcdefghijklmnopqrstu";
export const sampleChallenge = "Sample-Challenge_0123456789abcdefghijklmnop";
export const connectUrl = (overrides: Record<string, string> = {}) => {
  const params = new URLSearchParams({ client_id: "python-practice", state: sampleState, code_challenge: sampleChallenge, code_challenge_method: "S256", return: "/problems/7", ...overrides });
  return `/connect/python-practice?${params.toString()}`;
};

type Failure = "network" | { status: number; code?: string; retryAfter?: number };
type Options = {
  enabled?: boolean;
  /** 다음 발급 요청부터 차례로 적용한다. 다 쓰면 201로 응답한다. */
  authorizationFailures?: Failure[];
  authorizationDelayMs?: number;
  /** 설정 조회 응답을 늦춘다. */
  integrationDelayMs?: number;
  redirectOrigin?: string;
};

const baseAccounts: Record<string, { id: number; role: string; displayName: string; studentId: number | null; temporaryPassword?: boolean }> = {
  admin: { id: 1, role: "ADMIN", displayName: "캠퍼스 관리자", studentId: null },
  young: { id: 2, role: "INSTRUCTOR", displayName: "Young", studentId: null },
  "sample-student": { id: 3, role: "STUDENT", displayName: "샘플학생01", studentId: 4 },
  "temp-student": { id: 5, role: "STUDENT", displayName: "샘플학생02", studentId: 6, temporaryPassword: true },
};

export async function installPythonPracticeConnectMock(page: Page, options: Options = {}) {
  const accounts = structuredClone(baseAccounts);
  // 모든 계정의 처음 비밀번호는 개발용 계정과 같은 demo다. 비밀번호를 바꾸면 새 비밀번호로만 로그인된다.
  const passwords = new Map(Object.keys(accounts).map((id) => [id, "demo"]));
  let loginId = "sample-student";
  let sequence = 0;
  const failures = [...(options.authorizationFailures ?? [])];
  const authorizationRequests: { body: Record<string, unknown>; referer: string | undefined }[] = [];
  const integrationRequests: Request[] = [];
  const apiRequests: string[] = [];
  const token = () => ({ accessToken: `access-${loginId}-${++sequence}`, refreshToken: `refresh-${loginId}-${sequence}`, tokenType: "Bearer", expiresIn: 3600, passwordChangeRequired: Boolean(accounts[loginId]?.temporaryPassword) });

  await page.route(`${practiceOrigin}/**`, (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Python 연습</title><h1>Python 연습 콜백</h1>" }));
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    apiRequests.push(`${request.method()} ${path}`);
    if (path.endsWith("/auth/login")) {
      const credentials = request.postDataJSON() as { loginId: string; password: string };
      if (!accounts[credentials.loginId] || passwords.get(credentials.loginId) !== credentials.password) return route.fulfill({ status: 401, json: { status: 401, code: "INVALID_CREDENTIALS", message: "로그인 실패" } });
      loginId = credentials.loginId;
      return route.fulfill({ json: token() });
    }
    if (path.endsWith("/auth/refresh")) {
      loginId = /^refresh-(.+)-\d+$/.exec((request.postDataJSON() as { refreshToken: string }).refreshToken)?.[1] ?? loginId;
      return route.fulfill({ json: token() });
    }
    if (path.endsWith("/auth/logout")) return route.fulfill({ status: 204, body: "" });
    if (path.endsWith("/accounts/me/password")) {
      const changed = accounts[loginId];
      const { newPassword } = request.postDataJSON() as { newPassword: string };
      if (changed) changed.temporaryPassword = false;
      passwords.set(loginId, newPassword);
      return route.fulfill({ status: 204, body: "" });
    }
    const account = accounts[loginId];
    if (path.endsWith("/accounts/me")) {
      return route.fulfill({ json: { ...account, campusId: 1, loginId, status: "ACTIVE", capabilities: account.role === "INSTRUCTOR" ? ["STUDENT_RECORDS"] : [], active: true, locked: false, temporaryPassword: Boolean(account.temporaryPassword) } });
    }
    if (path.endsWith("/integrations/python-practice") && request.method() === "GET") {
      integrationRequests.push(request);
      if (options.integrationDelayMs) await new Promise((resolve) => setTimeout(resolve, options.integrationDelayMs));
      if (options.enabled === false) return route.fulfill({ json: { enabled: false, origin: null, allowed: false, reasonCode: "INTEGRATION_DISABLED" } });
      const allowed = account.role === "ADMIN" || account.role === "STUDENT";
      return route.fulfill({ json: allowed ? { enabled: true, origin: practiceOrigin, allowed: true } : { enabled: true, origin: practiceOrigin, allowed: false, reasonCode: "INTEGRATION_ROLE_NOT_ALLOWED" } });
    }
    if (path.endsWith("/integrations/python-practice/authorizations") && request.method() === "POST") {
      authorizationRequests.push({ body: request.postDataJSON() as Record<string, unknown>, referer: await request.headerValue("referer") ?? undefined });
      if (options.authorizationDelayMs) await new Promise((resolve) => setTimeout(resolve, options.authorizationDelayMs));
      const failure = failures.shift();
      if (failure === "network") return route.abort("internetdisconnected");
      if (failure) return route.fulfill({ status: failure.status, headers: failure.retryAfter ? { "Retry-After": String(failure.retryAfter) } : {}, json: { status: failure.status, code: failure.code ?? "ERROR", message: "모의 오류" } });
      const body = request.postDataJSON() as { state: string };
      return route.fulfill({ status: 201, headers: { "Cache-Control": "no-store" }, json: { redirectUrl: `${options.redirectOrigin ?? practiceOrigin}/sso/campus/callback?code=sample-code-${authorizationRequests.length}&state=${body.state}`, expiresInSeconds: 60 } });
    }
    return route.fulfill({ status: 404, json: { status: 404, code: "NOT_FOUND", message: "없음" } });
  });

  return { authorizationRequests, integrationRequests, apiRequests };
}
