import { test, expect } from "@playwright/test";
import { studentSession } from "../../functions-lib/student-session.js";

const campus = "https://campus.example.org";
const studio = "https://studio.example.org";
const env = { CAMPUS_ORIGIN: campus, STUDIO_ORIGIN: studio };
const token = "a".repeat(43);
function call(action, origin, upstream, body = {}, method = "POST") {
  return studentSession(new Request(campus + "/api/v1/student-session/" + action, {
    method, headers: { Origin: origin, Cookie: "__Host-campus-student=" + token, "Content-Type": "application/json" },
    body: method === "POST" ? JSON.stringify(body) : undefined,
  }), env, upstream);
}

test("Studio는 허용된 계정의 이름과 구분값만 받는다", async () => {
  const result = await call("studio", studio, async (path, init) => {
    if (path.endsWith("/resume")) return Response.json({ accessToken: "private" });
    expect(init.headers.Authorization).toBe("Bearer private");
    if (path.endsWith("/ai-studio")) return Response.json({ allowed: true, origin: studio });
    return Response.json({ role: "STUDENT", campusId: 1, id: 2, studentId: 3, displayName: "학생" });
  });
  expect(result.headers.get("Access-Control-Allow-Origin")).toBe(studio);
  expect(result.headers.get("Access-Control-Allow-Credentials")).toBe("true");
  expect(await result.json()).toEqual({ name: "학생", id: expect.stringMatching(/^[a-f0-9]{64}$/), sessionId: expect.stringMatching(/^[a-f0-9]{64}$/) });
  expect((await call("studio", studio, null, {}, "OPTIONS")).status).toBe(204);
});

test("임의 출처와 Studio의 캠퍼스 토큰 요청, 이전 탭의 로그아웃을 차단한다", async () => {
  for (const action of ["start", "resume"]) expect((await call(action, studio)).status).toBe(403);
  for (const origin of ["null", "https://bad.example.org"]) {
    expect((await call("studio", origin)).status).toBe(403);
    expect((await call("logout", origin)).status).toBe(403);
  }
  expect((await call("logout", studio)).status).toBe(409);
  expect((await call("logout", studio, null, { sessionId: "old" })).status).toBe(409);
  expect((await call("studio", studio, () => new Response(null, { status: 401 }))).status).toBe(204);
  const denied = await call("studio", studio, path => Response.json(path.endsWith("/resume")
    ? { accessToken: "private" } : { allowed: false, origin: studio }));
  expect(denied.status).toBe(204);
});

test("브라우저 자격 증명은 캠퍼스의 HttpOnly 쿠키에만 전달한다", async () => {
  const result = await call("start", campus, path => path.endsWith("/start")
    ? Response.json({ browserToken: token }) : new Response(null, { status: 204 }), { refreshToken: token });
  expect(result.headers.get("Set-Cookie")).toBe("__Host-campus-student=" + token + "; Path=/; HttpOnly; Secure; SameSite=Strict");
  expect(await result.json()).toEqual({ sessionId: expect.stringMatching(/^[a-f0-9]{64}$/) });
});

test("Studio 저장은 같은 세션에 한정하고 계정 지정과 충돌 덮어쓰기를 막는다", async () => {
  const sessionId = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("session:" + token))).toString("hex");
  expect((await call("progress", campus)).status).toBe(403);
  expect((await call("progress", studio, null, { sessionId: "old" })).status).toBe(401);
  const result = await call("progress", studio, async (path, init) => {
    if (path.endsWith("/resume")) return Response.json({ accessToken: "private" });
    if (path.endsWith("/ai-studio")) return Response.json({ allowed: true, origin: studio });
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ revision: 1, snapshot: {} });
    return new Response(null, { status: 409 });
  }, { sessionId, studentId: 4, revision: 1, snapshot: {} });
  expect(result.status).toBe(409);
});
