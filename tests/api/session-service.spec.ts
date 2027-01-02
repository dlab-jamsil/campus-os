import { expect, test } from "@playwright/test";
import { SessionExpiredError, SessionService } from "../../src/features/auth/model/session-service";
import type { RefreshTokenStore } from "../../src/features/auth/model/session-token-store";
import { getAvailablePages } from "../../src/app/navigation";
import { createApiClient } from "../../src/shared/api/api-client";

const tokenResponse = (accessToken: string, refreshToken: string) => ({
  accessToken,
  refreshToken,
  tokenType: "Bearer",
  expiresIn: 3600,
  passwordChangeRequired: false,
});

const accountResponse = {
  id: 2,
  campusId: 1,
  loginId: "young",
  displayName: "Young",
  role: "INSTRUCTOR",
  status: "ACTIVE",
  capabilities: ["ATTENDANCE_MANAGE", "STUDENT_RECORDS", "FEEDBACK_WRITE"],
  studentId: null,
  active: true,
  locked: false,
  temporaryPassword: false,
};

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json" },
});

const createMemoryStore = (initial: string | null = null) => {
  let value = initial;
  const store: RefreshTokenStore = {
    read: () => value,
    write: (token) => { value = token; },
    clear: () => { value = null; },
  };
  return { store, value: () => value };
};

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => { resolve = next; });
  return { promise, resolve };
};

test("로그인 토큰 중 refresh만 저장하고 bearer로 현재 계정을 조회한다", async () => {
  const requests: { path: string; authorization: string | null }[] = [];
  const memory = createMemoryStore();
  const client = createApiClient({
    baseUrl: "/api",
    fetch: (async (input, init) => {
      const path = new URL(String(input), "http://local").pathname;
      requests.push({ path, authorization: new Headers(init?.headers).get("authorization") });
      if (path.endsWith("/auth/login")) return jsonResponse(tokenResponse("access-1", "refresh-1"));
      return jsonResponse(accountResponse);
    }) as typeof fetch,
  });

  const result = await new SessionService(client, memory.store).login({ loginId: "young", password: "demo" });

  expect(result).toMatchObject({ account: { id: "2", role: "teacher", displayName: "Young" }, passwordChangeRequired: false });
  expect(memory.value()).toBe("refresh-1");
  expect(requests).toEqual([
    { path: "/api/v1/auth/login", authorization: null },
    { path: "/api/v1/accounts/me", authorization: "Bearer access-1" },
  ]);
});

test("새로고침 복원은 refresh를 회전한 뒤 새 access로 me를 조회한다", async () => {
  const memory = createMemoryStore("refresh-old");
  const client = createApiClient({
    baseUrl: "/api",
    fetch: (async (input, init) => {
      const path = new URL(String(input), "http://local").pathname;
      if (path.endsWith("/auth/refresh")) {
        expect(init?.body).toBe(JSON.stringify({ refreshToken: "refresh-old" }));
        return jsonResponse(tokenResponse("access-new", "refresh-new"));
      }
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer access-new");
      return jsonResponse(accountResponse);
    }) as typeof fetch,
  });

  const account = await new SessionService(client, memory.store).restore();

  expect(account?.loginId).toBe("young");
  expect(memory.value()).toBe("refresh-new");
});

test("동시에 발생한 401은 refresh 한 번으로 합치고 각 요청을 한 번 재시도한다", async () => {
  const memory = createMemoryStore();
  let refreshCalls = 0;
  let protectedCalls = 0;
  const client = createApiClient({
    baseUrl: "/api",
    fetch: (async (input, init) => {
      const path = new URL(String(input), "http://local").pathname;
      if (path.endsWith("/auth/login")) return jsonResponse(tokenResponse("access-old", "refresh-old"));
      if (path.endsWith("/accounts/me")) return jsonResponse(accountResponse);
      if (path.endsWith("/auth/refresh")) {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return jsonResponse(tokenResponse("access-new", "refresh-new"));
      }
      protectedCalls += 1;
      const token = new Headers(init?.headers).get("authorization");
      return token === "Bearer access-new" ? jsonResponse({ ok: true }) : jsonResponse({}, 401);
    }) as typeof fetch,
  });
  const service = new SessionService(client, memory.store);
  await service.login({ loginId: "young", password: "demo" });

  const results = await Promise.all([
    service.request<{ ok: boolean }>("/v1/protected/a"),
    service.request<{ ok: boolean }>("/v1/protected/b"),
  ]);

  expect(results.map((result) => result.data.ok)).toEqual([true, true]);
  expect(refreshCalls).toBe(1);
  expect(protectedCalls).toBe(4);
  expect(memory.value()).toBe("refresh-new");
});

test("403은 세션을 유지하고 refresh하지 않지만 refresh 401은 세션을 만료시킨다", async () => {
  const memory = createMemoryStore();
  let refreshStatus = 200;
  let refreshCalls = 0;
  const client = createApiClient({
    baseUrl: "/api",
    fetch: (async (input) => {
      const path = new URL(String(input), "http://local").pathname;
      if (path.endsWith("/auth/login")) return jsonResponse(tokenResponse("access-old", "refresh-old"));
      if (path.endsWith("/accounts/me")) return jsonResponse(accountResponse);
      if (path.endsWith("/auth/refresh")) {
        refreshCalls += 1;
        return jsonResponse(refreshStatus === 200 ? tokenResponse("access-new", "refresh-new") : {}, refreshStatus);
      }
      if (path.endsWith("/forbidden")) return jsonResponse({}, 403);
      return jsonResponse({}, 401);
    }) as typeof fetch,
  });
  const service = new SessionService(client, memory.store);
  let expirations = 0;
  service.subscribeToExpiration(() => { expirations += 1; });
  await service.login({ loginId: "young", password: "demo" });

  await expect(service.request("/v1/forbidden")).rejects.toMatchObject({ kind: "forbidden" });
  expect(memory.value()).toBe("refresh-old");
  expect(refreshCalls).toBe(0);

  refreshStatus = 401;
  await expect(service.request("/v1/expired")).rejects.toBeInstanceOf(SessionExpiredError);
  expect(memory.value()).toBeNull();
  expect(refreshCalls).toBe(1);
  expect(expirations).toBe(1);
});

test("보호 요청 403은 원 요청을 재시도하지 않고 현재 계정을 한 번 재검증한다", async () => {
  const memory = createMemoryStore();
  let meCalls = 0;
  let protectedCalls = 0;
  const observedCapabilities: string[][] = [];
  const client = createApiClient({
    baseUrl: "/api",
    fetch: (async (input) => {
      const path = new URL(String(input), "http://local").pathname;
      if (path.endsWith("/auth/login")) return jsonResponse(tokenResponse("access", "refresh"));
      if (path.endsWith("/accounts/me")) {
        meCalls += 1;
        return jsonResponse({ ...accountResponse, capabilities: meCalls === 1 ? ["STUDENT_RECORDS"] : [] });
      }
      protectedCalls += 1;
      return jsonResponse({}, 403);
    }) as typeof fetch,
  });
  const service = new SessionService(client, memory.store);
  service.subscribeToAccount((account) => observedCapabilities.push(account.capabilities));
  await service.login({ loginId: "young", password: "demo" });

  await expect(service.request("/v1/students/4")).rejects.toMatchObject({ kind: "forbidden" });

  expect(protectedCalls).toBe(1);
  expect(meCalls).toBe(2);
  expect(observedCapabilities).toEqual([[]]);
  expect(memory.value()).toBe("refresh");
});

test("로그아웃 중 완료된 계정 재검증은 이전 세션 권한을 알리지 않는다", async () => {
  const memory = createMemoryStore();
  const revalidation = deferred<Response>();
  let meCalls = 0;
  let accountNotifications = 0;
  const client = createApiClient({
    baseUrl: "/api",
    fetch: (async (input) => {
      const path = new URL(String(input), "http://local").pathname;
      if (path.endsWith("/auth/login")) return jsonResponse(tokenResponse("access", "refresh"));
      if (path.endsWith("/accounts/me")) {
        meCalls += 1;
        return meCalls === 1 ? jsonResponse(accountResponse) : revalidation.promise;
      }
      if (path.endsWith("/auth/logout")) return new Response(null, { status: 204 });
      return jsonResponse({}, 404);
    }) as typeof fetch,
  });
  const service = new SessionService(client, memory.store);
  service.subscribeToAccount(() => { accountNotifications += 1; });
  await service.login({ loginId: "young", password: "demo" });
  const pending = service.revalidateAccount();
  await service.logout();
  revalidation.resolve(jsonResponse({ ...accountResponse, capabilities: [] }));

  await expect(pending).rejects.toBeInstanceOf(SessionExpiredError);
  expect(accountNotifications).toBe(0);
  expect(memory.value()).toBeNull();
});

test("로그아웃은 서버 실패와 무관하게 브라우저 refresh token을 제거한다", async () => {
  const memory = createMemoryStore("refresh-logout");
  const client = createApiClient({
    baseUrl: "/api",
    fetch: (async () => { throw new TypeError("offline"); }) as typeof fetch,
  });

  await new SessionService(client, memory.store).logout();

  expect(memory.value()).toBeNull();
});

test("진행 중이던 refresh가 로그아웃 뒤 완료되어도 세션을 되살리지 않는다", async () => {
  const memory = createMemoryStore();
  const refreshResponse = deferred<Response>();
  const refreshStarted = deferred<void>();
  const client = createApiClient({
    baseUrl: "/api",
    fetch: (async (input) => {
      const path = new URL(String(input), "http://local").pathname;
      if (path.endsWith("/auth/login")) return jsonResponse(tokenResponse("access-old", "refresh-old"));
      if (path.endsWith("/accounts/me")) return jsonResponse(accountResponse);
      if (path.endsWith("/auth/refresh")) {
        refreshStarted.resolve();
        return refreshResponse.promise;
      }
      if (path.endsWith("/auth/logout")) return new Response(null, { status: 204 });
      return jsonResponse({}, 401);
    }) as typeof fetch,
  });
  const service = new SessionService(client, memory.store);
  await service.login({ loginId: "young", password: "demo" });

  const request = service.request("/v1/protected");
  await refreshStarted.promise;
  await service.logout();
  refreshResponse.resolve(jsonResponse(tokenResponse("access-stale", "refresh-stale")));

  await expect(request).rejects.toBeInstanceOf(SessionExpiredError);
  expect(memory.value()).toBeNull();
  expect(await service.restore()).toBeNull();
});

test("느린 이전 로그인 응답이 새 로그인 토큰을 덮어쓰지 않는다", async () => {
  const memory = createMemoryStore();
  const firstLoginResponse = deferred<Response>();
  let loginCalls = 0;
  const client = createApiClient({
    baseUrl: "/api",
    fetch: (async (input, init) => {
      const path = new URL(String(input), "http://local").pathname;
      if (path.endsWith("/auth/login")) {
        loginCalls += 1;
        if (loginCalls === 1) return firstLoginResponse.promise;
        return jsonResponse(tokenResponse("access-new", "refresh-new"));
      }
      const authorization = new Headers(init?.headers).get("authorization");
      return jsonResponse({ ...accountResponse, loginId: authorization === "Bearer access-new" ? "new-user" : "old-user" });
    }) as typeof fetch,
  });
  const service = new SessionService(client, memory.store);

  const oldLogin = service.login({ loginId: "old-user", password: "demo" });
  const newAccount = await service.login({ loginId: "new-user", password: "demo" });
  firstLoginResponse.resolve(jsonResponse(tokenResponse("access-old", "refresh-old")));

  await expect(oldLogin).rejects.toBeInstanceOf(SessionExpiredError);
  expect(newAccount.account.loginId).toBe("new-user");
  expect(memory.value()).toBe("refresh-new");
});

test("임시 비밀번호 로그인 표시를 보존하고 변경 성공 후 모든 로컬 토큰을 폐기한다", async () => {
  const memory = createMemoryStore();
  const requests: { path: string; method: string; body: string | null }[] = [];
  const client = createApiClient({
    baseUrl: "/api",
    fetch: (async (input, init) => {
      const path = new URL(String(input), "http://local").pathname;
      requests.push({ path, method: init?.method ?? "GET", body: typeof init?.body === "string" ? init.body : null });
      if (path.endsWith("/auth/login")) return jsonResponse({ ...tokenResponse("access-temp", "refresh-temp"), passwordChangeRequired: true });
      if (path.endsWith("/accounts/me/password")) return new Response(null, { status: 204 });
      return jsonResponse({ ...accountResponse, temporaryPassword: true });
    }) as typeof fetch,
  });
  const service = new SessionService(client, memory.store);

  await expect(service.login({ loginId: "student", password: "Temporary123" })).resolves.toMatchObject({
    passwordChangeRequired: true,
    account: { temporaryPassword: true },
  });
  expect(memory.value()).toBe("refresh-temp");

  let expirations = 0;
  service.subscribeToExpiration(() => { expirations += 1; });
  await service.changePassword({ newPassword: "12345" });

  expect(memory.value()).toBeNull();
  await expect(service.request("/v1/protected")).rejects.toBeInstanceOf(SessionExpiredError);
  await expect(service.revalidateAccount()).rejects.toBeInstanceOf(SessionExpiredError);
  expect(expirations).toBe(0);
  expect(requests.at(-1)).toMatchObject({
    path: "/api/v1/accounts/me/password",
    method: "PUT",
    body: JSON.stringify({ newPassword: "12345" }),
  });
});

test("새 로그인 후 도착한 이전 세션의 재시도 401은 새 계정을 만료시키지 않는다", async () => {
  const memory = createMemoryStore();
  const pendingRetry = deferred<Response>();
  const retryStarted = deferred<void>();
  const client = createApiClient({
    baseUrl: "/api",
    fetch: async (input, init) => {
      const path = new URL(String(input), "http://local").pathname;
      if (path.endsWith("/auth/login")) return jsonResponse(tokenResponse("login-token", "login-refresh"));
      if (path.endsWith("/auth/refresh")) return jsonResponse(tokenResponse("retry-token", "retry-refresh"));
      if (path.endsWith("/accounts/me")) return jsonResponse(accountResponse);
      if (new Headers(init?.headers).get("authorization") === "Bearer retry-token") {
        retryStarted.resolve();
        return pendingRetry.promise;
      }
      return jsonResponse({}, 401);
    },
  });
  const service = new SessionService(client, memory.store);
  let expirations = 0;
  service.subscribeToExpiration(() => { expirations += 1; });
  const login = () => service.login({ loginId: "young", password: "demo" });
  await login();
  const previousRequest = service.request("/v1/protected");
  await retryStarted.promise;
  await login();
  pendingRetry.resolve(jsonResponse({}, 401));
  await expect(previousRequest).rejects.toBeInstanceOf(SessionExpiredError);
  expect(memory.value()).toBe("login-refresh");
  expect(expirations).toBe(0);
});

test("비밀번호 변경 403 뒤 재검증은 임시 비밀번호 계정 상태를 다시 알리고 세션을 유지한다", async () => {
  const memory = createMemoryStore();
  const observedTemporaryPassword: boolean[] = [];
  let meCalls = 0;
  const client = createApiClient({
    baseUrl: "/api",
    fetch: (async (input) => {
      const path = new URL(String(input), "http://local").pathname;
      if (path.endsWith("/auth/login")) {
        return jsonResponse({ ...tokenResponse("access-temp", "refresh-temp"), passwordChangeRequired: true });
      }
      if (path.endsWith("/accounts/me/password")) {
        return jsonResponse({ code: "PASSWORD_CHANGE_REQUIRED" }, 403);
      }
      if (path.endsWith("/accounts/me")) {
        meCalls += 1;
        return jsonResponse({ ...accountResponse, temporaryPassword: true });
      }
      return jsonResponse({}, 404);
    }) as typeof fetch,
  });
  const service = new SessionService(client, memory.store);
  service.subscribeToAccount((account) => observedTemporaryPassword.push(account.temporaryPassword));
  await service.login({ loginId: "student", password: "Temporary123" });

  await expect(service.changePassword({ newPassword: "12345" }))
    .rejects.toMatchObject({ kind: "forbidden" });

  expect(meCalls).toBe(2);
  expect(observedTemporaryPassword).toEqual([true]);
  expect(memory.value()).toBe("refresh-temp");
});

test("직원은 capability 없이 운영기록·교안·자격증·대회·문자 발송에 접근한다", () => {
  const noPermissions = {
    attendanceManage: false,
    studentRecords: false,
    feedbackWrite: false,
    scheduleEdit: false,
    materialsEdit: false,
  };

  expect(getAvailablePages("staff", noPermissions)).toEqual(["dashboard", "operations", "lessons", "certifications", "contests", "messages"]);
  // 시간표 편집 직원은 과정에도 접근하며 진단은 materialsEdit이 필요하다.
  expect(getAvailablePages("staff", {
    ...noPermissions,
    attendanceManage: true,
    scheduleEdit: true,
  })).toEqual(["dashboard", "schedule", "attendance", "operations", "lessons", "curriculum", "certifications", "contests", "messages"]);
});

test("공유 학생 세션은 토큰을 저장하지 않고 계정 변경 시 이전 요청을 재시도하지 않는다", async () => {
  const memory = createMemoryStore();
  let sessionId = "a".repeat(64);
  let writes = 0;
  const client = createApiClient({
    baseUrl: "/api",
    fetch: async input => {
      const path = String(input);
      if (path.endsWith("/login")) return jsonResponse(tokenResponse("login", "refresh"));
      if (path.endsWith("/me")) return jsonResponse({ ...accountResponse, role: "STUDENT", studentId: 3 });
      if (path.endsWith("/start")) return jsonResponse({ sessionId });
      if (path.endsWith("/resume")) return jsonResponse({ sessionId, accessToken: "student" });
      writes++;
      return jsonResponse({}, 401);
    },
  });
  const service = new SessionService(client, memory.store, true);
  await service.login({ loginId: "young", password: "demo" });
  expect(memory.value()).toBeNull();
  expect((await new SessionService(client, memory.store, true).restore())?.id).toBe("2");
  sessionId = "b".repeat(64);
  expect(await service.browserChanged()).toBe(true);
  await expect(service.request("/write", { method: "POST" })).rejects.toThrow(SessionExpiredError);
  expect(writes).toBe(1);
});

test("이전 탭의 학생 토큰으로 공유 계정을 덮어쓰지 않는다", async () => {
  const memory = createMemoryStore("old");
  const calls: string[] = [];
  const client = createApiClient({
    baseUrl: "/api",
    fetch: async input => {
      const action = String(input).split("/").pop()!;
      calls.push(action);
      if (action === "refresh") return jsonResponse(tokenResponse("legacy", "rotated"));
      if (action === "me") return jsonResponse({ ...accountResponse, role: "STUDENT", studentId: 3 });
      return new Response(null, { status: 204 });
    },
  });
  expect(await new SessionService(client, memory.store, true).restore()).toBeNull();
  expect(memory.value()).toBeNull();
  expect(calls).toEqual(["refresh", "me", "logout", "resume"]);
});
