import { expect, test } from "@playwright/test";
import {
  createPythonPracticeAuthorization,
  getPythonPracticeIntegration,
  pythonPracticeDenialFromError,
  type PythonPracticeRequester,
} from "../../src/entities/integration/api/python-practice-repository";
import { isSafePythonPracticeReturnPath, isTrustedPythonPracticeRedirect, parsePythonPracticeAuthorizationRequest } from "../../src/entities/integration/python-practice-request";
import { ApiError } from "../../src/shared/api/api-error";
import { WireContractError } from "../../src/shared/api/wire-contract";

const state = "s".repeat(43);
const challenge = "c".repeat(43);
const query = (overrides: Record<string, string | null> = {}) => {
  const params = new URLSearchParams();
  const values: Record<string, string | null> = { client_id: "python-practice", state, code_challenge: challenge, code_challenge_method: "S256", return: "/problems/1", ...overrides };
  for (const [key, value] of Object.entries(values)) if (value !== null) params.append(key, value);
  return `?${params.toString()}`;
};

test("연결 쿼리를 인가 요청 필드로 옮긴다", () => {
  expect(parsePythonPracticeAuthorizationRequest(query())).toEqual({ clientId: "python-practice", state, codeChallenge: challenge, codeChallengeMethod: "S256", returnPath: "/problems/1" });
  expect(parsePythonPracticeAuthorizationRequest(query({ state: "a-_".repeat(42) + "ab" }))?.state).toHaveLength(128);
});

test("누락·중복·형식이 틀린 연결 쿼리는 발급 전에 거부한다", () => {
  for (const overrides of [
    { client_id: "other" }, { client_id: null }, { state: null }, { state: "s".repeat(42) }, { state: "s".repeat(129) }, { state: `${"s".repeat(42)}=` },
    { code_challenge: "c".repeat(44) }, { code_challenge: `${"c".repeat(42)}+` }, { code_challenge_method: "plain" }, { return: null },
  ]) expect(parsePythonPracticeAuthorizationRequest(query(overrides)), JSON.stringify(overrides)).toBeNull();
  expect(parsePythonPracticeAuthorizationRequest(`${query()}&state=${state}`)).toBeNull();
});

test("PP 내부 절대 경로만 돌아갈 경로로 허용한다", () => {
  for (const path of ["/", "/problems/1?tab=hint", "/learn/%ED%95%9C", "/a/b/", "/a?next=//x", "/a.b/..c", "/a%5B1%5D", "/a:b@c!$&'()*+,;=~", "/a?x=1#frag"]) expect(isSafePythonPracticeReturnPath(path), path).toBe(true);
  for (const path of ["", "problems", "//evil.example", "/\\evil", "/%2F%2Fevil.example", "/a/../admin", "/%2e%2e/admin", "/%252e%252e/admin", "/a\u0000", "https://evil.example/", "/%E0%A4%A", `/${"a".repeat(200)}`,
    "/a//b", "/a/%2Fb", "/a/./b", "/a/.", "/.", "/a%20b", "/a b", "/a\tb", "/a%09b", "/a%7Fb", "/a%5Cb", "/a?next=x y", "/a[1]", "/a|b", "/a{b}", "/a^b", "/a`b", "/a\"b", "/a<b>", "/a#b#c", "/한글"]) {
    expect(isSafePythonPracticeReturnPath(path), JSON.stringify(path)).toBe(false);
  }
});

test("등록된 PP origin의 HTTPS 주소로만 이동한다", () => {
  const origin = "https://practice.example.org";
  expect(isTrustedPythonPracticeRedirect(`${origin}/sso/campus/callback?code=x&state=y`, origin)).toBe(true);
  expect(isTrustedPythonPracticeRedirect("https://evil.example/sso/campus/callback", origin)).toBe(false);
  expect(isTrustedPythonPracticeRedirect("http://practice.example.org/sso/campus/callback", "http://practice.example.org")).toBe(false);
  expect(isTrustedPythonPracticeRedirect("https://user@practice.example.org/", origin)).toBe(false);
  expect(isTrustedPythonPracticeRedirect("javascript:alert(1)", origin)).toBe(false);
  expect(isTrustedPythonPracticeRedirect(`${origin}/`, null)).toBe(false);
  expect(isTrustedPythonPracticeRedirect("http://127.0.0.1:5000/sso/campus/callback", "http://127.0.0.1:5000")).toBe(true);
});

test("설정 조회와 발급 요청을 계약 경로와 필드로 보낸다", async () => {
  const calls: { path: string; method?: string; body?: unknown }[] = [];
  const responses = [
    { enabled: true, origin: "https://practice.example.org", allowed: true },
    { redirectUrl: "https://practice.example.org/sso/campus/callback?code=c&state=s", expiresInSeconds: 60 },
  ];
  const requester: PythonPracticeRequester = {
    request: async <T,>(path: string, options?: { method?: string; body?: unknown }) => {
      calls.push({ path, method: options?.method, body: options?.body });
      return { data: responses.shift() as T, status: 200, requestId: "r", headers: new Headers() };
    },
  };
  await expect(getPythonPracticeIntegration(requester)).resolves.toEqual({ enabled: true, origin: "https://practice.example.org", allowed: true, reasonCode: null });
  const request = parsePythonPracticeAuthorizationRequest(query())!;
  await expect(createPythonPracticeAuthorization(requester, request)).resolves.toEqual({ redirectUrl: "https://practice.example.org/sso/campus/callback?code=c&state=s", expiresInSeconds: 60 });
  expect(calls).toEqual([
    { path: "/v1/integrations/python-practice", method: undefined, body: undefined },
    { path: "/v1/integrations/python-practice/authorizations", method: "POST", body: { clientId: "python-practice", state, codeChallenge: challenge, codeChallengeMethod: "S256", returnPath: "/problems/1" } },
  ]);
});

test("꺼진 설정 응답과 잘못된 발급 응답을 구분한다", async () => {
  const reply = (data: unknown): PythonPracticeRequester => ({ request: async <T,>() => ({ data: data as T, status: 200, requestId: "r", headers: new Headers() }) });
  await expect(getPythonPracticeIntegration(reply({ enabled: false, origin: null, allowed: false, reasonCode: "INTEGRATION_DISABLED" }))).resolves.toMatchObject({ enabled: false, origin: null, reasonCode: "INTEGRATION_DISABLED" });
  await expect(createPythonPracticeAuthorization(reply({ expiresInSeconds: 60 }), parsePythonPracticeAuthorizationRequest(query())!)).rejects.toBeInstanceOf(WireContractError);
});

test("발급 오류 코드를 안내할 거부 사유로 바꾼다", () => {
  const error = (status: number, code?: string) => new ApiError({ kind: status === 403 ? "forbidden" : status === 400 ? "validation" : status >= 500 ? "server" : "http", message: "x", status, details: code ? { status, code, message: "x" } : {} });
  expect(pythonPracticeDenialFromError(error(403, "INTEGRATION_ROLE_NOT_ALLOWED"))).toBe("role-not-allowed");
  expect(pythonPracticeDenialFromError(error(403, "INTEGRATION_CAMPUS_NOT_ALLOWED"))).toBe("campus-not-allowed");
  expect(pythonPracticeDenialFromError(error(403, "PASSWORD_CHANGE_REQUIRED"))).toBe("password-change-required");
  expect(pythonPracticeDenialFromError(error(404, "INTEGRATION_DISABLED"))).toBe("disabled");
  expect(pythonPracticeDenialFromError(error(404))).toBe("disabled");
  expect(pythonPracticeDenialFromError(error(429, "INTEGRATION_RATE_LIMITED"))).toBe("rate-limited");
  expect(pythonPracticeDenialFromError(error(400, "INTEGRATION_REQUEST_INVALID"))).toBe("invalid-request");
  expect(pythonPracticeDenialFromError(error(500))).toBeNull();
  expect(pythonPracticeDenialFromError(new ApiError({ kind: "network", message: "x" }))).toBeNull();
});
