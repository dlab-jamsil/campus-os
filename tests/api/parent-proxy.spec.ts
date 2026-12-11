import { expect, test } from "@playwright/test";
import { proxyCloudRunRequest } from "../../functions/api/[[path]].js";

test("보호자 프록시는 교차 출처 요청을 upstream에 전달하지 않는다", async () => {
  for (const headers of [{ Origin: "https://other.test" }, { "Sec-Fetch-Site": "cross-site" }]) {
    let calls = 0;
    const response = await proxyCloudRunRequest(new Request("https://campus.test/api/v1/parent/verify", { method: "POST", headers }), "https://backend.test", async () => { calls++; return Response.json({}); });
    expect(response.status).toBe(403); expect(calls).toBe(0); expect(response.headers.get("cache-control")).toBe("no-store");
  }
});
test("개인 세션과 발급 원문 응답은 캐시·쿠키·CORS 없이 전달하고 redirect를 차단한다", async () => {
  for (const path of ["/parent/summary", "/parent-links/students/4"]) {
    const request = new Request(`https://campus.test/api/v1${path}`, { headers: { Origin: "https://campus.test", Cookie: "operating=secret", "X-Parent-Session": "test-session" } });
    const response = await proxyCloudRunRequest(request, "https://backend.test", async (upstream: Request) => {
      expect(upstream.headers.has("cookie")).toBe(false); expect(upstream.headers.has("origin")).toBe(false);
      expect(upstream.redirect).toBe("manual"); expect(upstream.headers.get("x-parent-session")).toBe("test-session");
      return Response.json({}, { headers: { "Set-Cookie": "secret=value", "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=1000" } });
    });
    expect(response.headers.get("cache-control")).toBe("no-store"); expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.has("set-cookie")).toBe(false); expect(response.headers.has("access-control-allow-origin")).toBe(false);
    await expect(proxyCloudRunRequest(request, "https://backend.test", async () => new Response(null, { status: 302, headers: { Location: "https://other.test" } }))).rejects.toThrow("Unexpected parent API redirect");
  }
});
