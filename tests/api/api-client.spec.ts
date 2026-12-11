import { expect, test } from "@playwright/test";
import { createApiClient } from "../../src/shared/api/api-client";
import { ApiError } from "../../src/shared/api/api-error";

const jsonResponse = (body: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(body), {
  ...init,
  headers: { "content-type": "application/json", ...init.headers },
});

test.describe("공통 API 클라이언트", () => {
  test("JSON 요청과 응답 및 request id를 보존한다", async () => {
    let request: { url: string; headers: Headers; body: string | null; credentials?: RequestCredentials } | undefined;
    const client = createApiClient({
      baseUrl: "https://api.example.com/v1/",
      fetch: (async (input, init) => {
        request = {
          url: String(input),
          headers: new Headers(init?.headers),
          body: typeof init?.body === "string" ? init.body : null,
          credentials: init?.credentials,
        };
        return jsonResponse({ id: "student-1" }, {
          status: 201,
          headers: { "x-request-id": "server-request-id" },
        });
      }) as typeof fetch,
    });

    const response = await client.request<{ id: string }>("/students", {
      method: "POST",
      body: { name: "샘플학생01" },
    });

    expect(request?.url).toBe("https://api.example.com/v1/students");
    expect(request?.headers.get("accept")).toBe("application/json");
    expect(request?.headers.get("content-type")).toBe("application/json");
    expect(request?.headers.get("x-request-id")).toBeTruthy();
    expect(request?.body).toBe(JSON.stringify({ name: "샘플학생01" }));
    expect(request?.credentials).toBeUndefined();
    expect(response).toMatchObject({ data: { id: "student-1" }, status: 201, requestId: "server-request-id" });
  });

  test("호출자가 제공한 bearer header를 보존하되 cookie credentials를 암묵적으로 추가하지 않는다", async () => {
    let requestInit: RequestInit | undefined;
    const client = createApiClient({
      baseUrl: "/api",
      fetch: (async (_input, init) => {
        requestInit = init;
        return jsonResponse({ id: "account-1" });
      }) as typeof fetch,
    });

    await client.request("/v1/accounts/me", {
      headers: { Authorization: "Bearer access-token" },
    });

    expect(new Headers(requestInit?.headers).get("authorization")).toBe("Bearer access-token");
    expect(requestInit?.credentials).toBeUndefined();
  });

  test("본문 없는 성공 응답을 지원한다", async () => {
    const client = createApiClient({
      baseUrl: "/api",
      fetch: (async () => new Response(null, { status: 204 })) as typeof fetch,
    });

    const response = await client.request<void>("/session", { method: "DELETE" });

    expect(response.status).toBe(204);
    expect(response.data).toBeUndefined();
  });

  for (const [status, kind] of [
    [400, "validation"],
    [401, "unauthorized"],
    [403, "forbidden"],
    [422, "validation"],
    [404, "http"],
    [503, "server"],
  ] as const) {
    test(`${status} 응답을 ${kind} 오류로 정규화한다`, async () => {
      const client = createApiClient({
        baseUrl: "/api",
        fetch: (async () => jsonResponse({ code: "example" }, {
          status,
          headers: { "x-request-id": `request-${status}` },
        })) as typeof fetch,
      });

      const error = await client.request("/example").catch((cause: unknown) => cause);

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ kind, status, requestId: `request-${status}`, details: { code: "example" } });
    });
  }

  test("성공 응답의 잘못된 content type을 invalid-response로 정규화한다", async () => {
    const client = createApiClient({
      baseUrl: "/api",
      fetch: (async () => new Response("not-json", {
        status: 200,
        headers: { "content-type": "text/plain", "x-request-id": "invalid-response-id" },
      })) as typeof fetch,
    });

    const error = await client.request("/example").catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      kind: "invalid-response",
      status: 200,
      requestId: "invalid-response-id",
    });
  });

  test("네트워크 실패를 정규화한다", async () => {
    const client = createApiClient({
      baseUrl: "/api",
      fetch: (async () => { throw new TypeError("Failed to fetch"); }) as typeof fetch,
    });

    const error = await client.request("/example").catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: "network" });
  });

  test("시간 초과와 호출자 취소를 구분한다", async () => {
    const abortableFetch = ((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      const rejectOnAbort = () => reject(init?.signal?.reason ?? new DOMException("Aborted", "AbortError"));
      if (init?.signal?.aborted) rejectOnAbort();
      else init?.signal?.addEventListener("abort", rejectOnAbort, { once: true });
    })) as typeof fetch;
    const client = createApiClient({ baseUrl: "/api", timeoutMs: 5, fetch: abortableFetch });

    const timeoutError = await client.request("/slow").catch((cause: unknown) => cause);
    const controller = new AbortController();
    controller.abort();
    const abortedError = await client.request("/cancelled", { signal: controller.signal }).catch((cause: unknown) => cause);

    expect(timeoutError).toMatchObject({ kind: "timeout" });
    expect(abortedError).toMatchObject({ kind: "aborted" });
  });
});
