import { test, expect } from "@playwright/test";
import { createCloudRunRequest, onRequest, proxyCloudRunRequest } from "../../functions/api/[[path]].js";

const origin = "https://example-api.run.app";
const secret = "unit-test-only-proxy-secret";
const makeRequest = (headers = {}, path = "/api/v1/parent/challenges") => new Request(`https://campus.pages.dev${path}`, {
  headers: {
    "X-Campus-Client-IP": "198.51.100.99",
    "X-Campus-Proxy-Secret": "client-forged-secret",
    "cf-connecting-ip": "203.0.113.7",
    "x-forwarded-for": "198.51.100.98",
    ...headers,
  },
});

for (const missingSecret of [undefined, ""]) {
  test(`비밀이 ${missingSecret === undefined ? "미설정" : "빈 값"}이면 위조한 두 헤더를 제거한다`, () => {
    const target = createCloudRunRequest(makeRequest(), origin, missingSecret);
    expect(target.headers.has("x-campus-client-ip")).toBe(false);
    expect(target.headers.has("x-campus-proxy-secret")).toBe(false);
    expect(target.headers.has("cf-connecting-ip")).toBe(false);
    expect(target.headers.has("x-forwarded-for")).toBe(false);
  });
}

for (const ip of ["203.0.113.7", "2001:db8::7"]) {
  test(`공유 비밀이 있으면 위조값 대신 Cloudflare 주소 ${ip}를 전달한다`, () => {
    const request = makeRequest({ "cf-connecting-ip": ip });
    const target = createCloudRunRequest(request, origin, secret);
    expect(target.headers.get("x-campus-client-ip")).toBe(ip);
    expect(target.headers.get("x-campus-proxy-secret")).toBe(secret);
    expect(target.headers.has("cf-connecting-ip")).toBe(false);
    expect(target.headers.has("x-forwarded-for")).toBe(false);
    expect(request.headers.get("x-campus-client-ip")).toBe("198.51.100.99");
  });
}

test("Cloudflare 주소가 없으면 클라이언트 주소나 XFF로 대체하지 않는다", () => {
  const request = makeRequest();
  request.headers.delete("cf-connecting-ip");
  const target = createCloudRunRequest(request, origin, secret);
  expect(target.headers.has("x-campus-client-ip")).toBe(false);
  expect(target.headers.has("x-campus-proxy-secret")).toBe(false);
});

test("Pages 환경 비밀을 upstream에 연결하며 응답에는 노출하지 않는다", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (request) => {
    requests.push(request);
    return Response.json({ ok: true });
  };
  try {
    for (const configuredSecret of [secret, undefined]) {
      const response = await onRequest({
        request: makeRequest(),
        env: { CLOUD_RUN_API_ORIGIN: origin, CAMPUS_PROXY_SHARED_SECRET: configuredSecret },
      });
      const upstream = requests.at(-1);
      expect(upstream.headers.get("x-campus-client-ip")).toBe(configuredSecret ? "203.0.113.7" : null);
      expect(upstream.headers.get("x-campus-proxy-secret")).toBe(configuredSecret ?? null);
      expect(response.status).toBe(200);
      expect(response.headers.has("x-campus-proxy-secret")).toBe(false);
      expect(await response.json()).toEqual({ ok: true });
    }
    globalThis.fetch = async () => { throw new Error(secret); };
    const failed = await onRequest({ request: makeRequest(), env: { CLOUD_RUN_API_ORIGIN: origin, CAMPUS_PROXY_SHARED_SECRET: secret } });
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({ message: "API proxy is unavailable." });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("첨부파일 저장소에는 프록시 비밀과 IP를 전달하지 않는다", async () => {
  const requests = [];
  const response = await proxyCloudRunRequest(
    makeRequest({}, "/api/v1/lesson-attachment-files/701/content"), origin,
    async (request) => {
      requests.push(request);
      return requests.length === 1
        ? Response.redirect("https://storage.googleapis.com/bucket/file", 302)
        : new Response("file");
    }, secret,
  );
  expect(requests[0].headers.get("x-campus-proxy-secret")).toBe(secret);
  expect(requests[1].headers.has("x-campus-proxy-secret")).toBe(false);
  expect(requests[1].headers.has("x-campus-client-ip")).toBe(false);
  expect(await response.text()).toBe("file");
});

test("학생 세션 요청은 리디렉션을 따라가지 않고 잘못된 인증과 서버 장애를 구분한다", async () => {
  const original = globalThis.fetch;
  const campus = "https://campus.example.org";
  try {
    for (const [status, expected] of [[401, 401], [307, 502]]) {
      const calls = [];
      globalThis.fetch = async request => {
        calls.push([request.url, request.redirect]);
        return new Response(null, { status, headers: { Location: "https://other.example.org/" } });
      };
      const request = new Request(campus + "/api/v1/student-session/start", {
        method: "POST", headers: { Origin: campus, "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: "a".repeat(43) }),
      });
      const result = await onRequest({ request, env: { CAMPUS_ORIGIN: campus, CLOUD_RUN_API_ORIGIN: origin } });
      expect(calls).toEqual([[origin + "/api/v1/auth/browser/start", "manual"]]);
      expect(result.status).toBe(expected);
      expect(result.headers.has("Location")).toBe(false);
      expect(result.headers.has("Set-Cookie")).toBe(false);
    }
  } finally {
    globalThis.fetch = original;
  }
});
