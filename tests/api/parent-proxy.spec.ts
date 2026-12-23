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

test("기기 기억은 확인 성공 후에만 허용하며 저장된 키는 선택한 학생의 입장 확인에만 쓴다", async () => {
  const origin = "https://campus.test";
  let key = "q".repeat(43);
  let status = 401, calls = 0;
  async function send(path: string, action: string, cookie = "", from = origin) {
    const headers = { Origin: from, Cookie: cookie, "X-Parent-Device": action };
    const body = JSON.stringify({ linkToken: action === "remember" ? key : "x".repeat(43), challengeToken: "test", phoneLast4: "0123" });
    return proxyCloudRunRequest(new Request(origin + "/api/v1/parent/" + path, { method: "POST", headers, body }), "https://backend.test", async (upstream: Request) => {
      calls++;
      expect(upstream.headers.has("cookie")).toBe(false);
      expect(upstream.headers.has("x-parent-device")).toBe(false);
      expect(await upstream.json()).toEqual(path === "challenges" ? { linkToken: key } : { linkToken: key, challengeToken: "test", phoneLast4: "0123" });
      return Response.json({}, { status, headers: { "X-Parent-Child": "b".repeat(64) } });
    });
  }
  expect((await send("verify", "remember")).headers.has("set-cookie")).toBe(false);
  status = 200;
  const registered = await send("verify", "remember");
  const id = registered.headers.get("x-parent-device")!;
  const cookie = registered.headers.get("set-cookie")!;
  expect(id).toMatch(/^[a-f0-9]{64}$/);
  expect(cookie).toContain("HttpOnly; Secure; SameSite=Strict");
  expect((await send("challenges", id)).status).toBe(401);
  expect((await send("challenges", id, cookie, "https://other.test")).status).toBe(403);
  expect((await send("summary", id, cookie)).status).toBe(400);
  expect((await send("challenges", id, cookie)).status).toBe(200);
  expect((await send("verify", id, cookie)).status).toBe(200);
  expect((await send("forget", "forget", cookie)).headers.get("set-cookie")).toContain("Max-Age=0");
  expect(calls).toBe(4);
  expect(registered.headers.has("X-Parent-Child")).toBe(false);
  key = "v".repeat(43);
  const renewed = await send("verify", "remember", cookie);
  expect(renewed.headers.get("X-Parent-Device")).toBe(id);
  expect(renewed.headers.get("set-cookie")).not.toContain("q".repeat(43));
  expect((await send("challenges", id, renewed.headers.get("set-cookie")!)).status).toBe(200);
});

test("개별 입장 기기 키는 동의한 경우에만 별도 쿠키에 넣고 서버에서 해제한다", async () => {
  const linkToken = "l".repeat(43), deviceToken = "d".repeat(43), alias = "a".repeat(64);
  const origin = "https://campus.test";
  let forwarded: unknown;
  async function send(path: string, body: object, cookie = "", source = origin, status = 200, token = deviceToken) {
    const headers = { Origin: source, Cookie: cookie, "X-Parent-Device": alias };
    const request = new Request(origin + "/api/v1/parent/" + path, { method: "POST", headers, body: JSON.stringify(body) });
    return proxyCloudRunRequest(request, "https://backend.test", async (upstream: Request) => {
      expect(upstream.headers.has("Cookie")).toBe(false);
      expect(upstream.headers.has("X-Parent-Device")).toBe(false);
      forwarded = await upstream.json();
      return path.endsWith("forget") ? new Response(null, { status: 204 })
        : Response.json({}, { status, headers: { "X-Parent-Child": alias, "X-Parent-Device": token } });
    });
  }
  const input = { linkToken, challengeToken: "test", code: "0012", remember: true };
  for (const rejected of [
    await send("link-codes/verify", input, "", origin, 202),
    await send("link-codes/verify", input, "", origin, 200, linkToken),
  ]) {
    expect(rejected.headers.has("Set-Cookie")).toBe(false);
    expect(rejected.headers.has("X-Parent-Device")).toBe(false);
  }
  const ordinary = await send("link-codes/verify", { ...input, remember: false });
  expect(ordinary.headers.has("Set-Cookie")).toBe(false);
  expect(ordinary.headers.has("X-Parent-Device")).toBe(false);
  const response = await send("link-codes/verify", input);
  expect(forwarded).toEqual(input);
  expect(response.headers.get("X-Parent-Child")).toBe(alias);
  expect(response.headers.has("X-Parent-Device")).toBe(false);
  const cookie = response.headers.get("Set-Cookie")!;
  expect(cookie).toContain("HttpOnly; Secure; SameSite=Strict; Max-Age=2592000");
  expect(cookie).not.toContain(linkToken);
  const session = "link-devices/session";
  expect((await send(session, {}, "__Secure-campus-parent=" + linkToken)).status).toBe(401);
  expect((await send(session, {}, cookie, "https://other.test")).status).toBe(403);
  expect((await send(session, { linkToken, deviceToken: linkToken }, cookie)).headers.has("Set-Cookie")).toBe(false);
  expect(forwarded).toEqual({ linkToken, deviceToken });
  expect((await send("link-devices/forget", {}, cookie)).headers.get("Set-Cookie")).toContain("Max-Age=0");
  expect(forwarded).toEqual({ deviceToken });
});
