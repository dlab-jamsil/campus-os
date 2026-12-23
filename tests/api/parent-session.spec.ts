import { expect, test } from "@playwright/test";
import { createParentSessionService } from "../../src/entities/parent/api/parent-session-service";
import { createApiClient } from "../../src/shared/api/api-client";
import { readParentEntry } from "../../src/app/parent-entry";
import { parseParentWork, parseParentReport, parseParentSummary } from "../../src/entities/parent/api/parent-parser";

const token = "p".repeat(43);
const expiry = () => new Date(Date.now() + 60_000).toISOString();
const credentials = { phoneLast4: "", code: "0012", remember: false };
function setup() {
  const calls: { path: string; init: RequestInit }[] = [];
  let fail = 0;
  const client = createApiClient({ baseUrl: "https://example.test/api", fetch: async (url, init = {}) => {
    const path = String(url); calls.push({ path, init });
    if (fail) return new Response("{}", { status: fail, headers: { "Content-Type": "application/json" } });
    const data = path.endsWith("challenges") ? { challengeToken: "challenge", expiresAt: expiry() }
      : path.endsWith("verify") ? { sessionToken: "parent-secret", expiresAt: expiry() } : { value: true };
    return Response.json(data);
  } });
  return { service: createParentSessionService(client, token), calls, fail: (status: number) => { fail = status; } };
}
test("개인 키는 fragment에서만 읽고 URL의 키와 query를 즉시 지운다", () => {
  const replaced: string[] = [];
  const history = { state: null, replaceState: (_data: unknown, _unused: string, url?: string | URL | null) => { replaced.push(String(url)); } };
  expect(readParentEntry(new URL(`https://example.test/parent/curriculum?student=7#key=${token}`), history)).toBe(token);
  expect(replaced).toEqual(["/parent/curriculum"]);
  expect(readParentEntry(new URL(`https://example.test/parent?key=${token}`), history)).toBeNull();
  expect(readParentEntry(new URL("https://example.test/parent"), history)).toBeNull();
  expect(readParentEntry(new URL(`https://example.test/dashboard#key=${token}`), history)).toBeNull();
});
test("확인과 조회는 운영 JWT·쿠키·referrer와 격리되고 읽기 경로만 허용한다", async () => {
  const { service, calls } = setup();
  try {
    await service.verify(credentials);
    await service.request("/v1/parent/summary", { headers: { Authorization: "Bearer operating", Cookie: "operating=secret", "X-Parent-Session": "forged" }, credentials: "include" });
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ linkToken: token });
    expect(JSON.parse(String(calls[1].init.body))).toEqual({ linkToken: token, challengeToken: "challenge", code: "0012", remember: false });
    for (const call of calls) {
      expect(call.init).toMatchObject({ credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", redirect: "error" });
      expect(new Headers(call.init.headers).has("authorization")).toBe(false);
      expect(new Headers(call.init.headers).has("cookie")).toBe(false);
    }
    expect(new Headers(calls[2].init.headers).get("x-parent-session")).toBe("parent-secret");
    expect(new Headers(calls[0].init.headers).has("x-parent-session")).toBe(false);
    await expect(service.request("/v1/students/4")).rejects.toThrow("Unsupported parent read");
    await expect(service.request("/v1/parent/makeups", { method: "POST" })).rejects.toThrow("Unsupported parent read");
    expect(JSON.stringify(service.getSnapshot())).not.toMatch(/parent-secret|pppppp/);
  } finally { service.clear(); }
});
test("401은 보호자 세션만 만료시키며 종료 실패도 로컬 자료와 키를 제거한다", async () => {
  const { service, calls, fail } = setup();
  await service.verify(credentials); fail(401);
  await expect(service.request("/v1/parent/summary")).rejects.toMatchObject({ status: 401 });
  expect(service.getSnapshot()).toMatchObject({ phase: "expired", hasLink: true });
  fail(0); await service.verify(credentials); fail(503);
  await expect(service.logout()).rejects.toMatchObject({ status: 503 });
  expect(service.getSnapshot()).toMatchObject({ phase: "ended", hasLink: false, expiresAt: null });
  expect(new Headers(calls.at(-1)!.init.headers).get("x-parent-session")).toBe("parent-secret");
  await expect(service.request("/v1/parent/works")).rejects.toMatchObject({ status: 401 });
  expect(calls.some(call => call.path.includes("refresh"))).toBe(false);
});
test("종료 전 시작한 늦은 확인 응답이 세션을 되살리지 않는다", async () => {
  let resolve!: (value: Response) => void;
  const client = createApiClient({ baseUrl: "https://example.test/api", fetch: async () => new Promise<Response>(done => { resolve = done; }) });
  const service = createParentSessionService(client, token);
  const verify = service.verify(credentials);
  service.clear(); resolve(Response.json({ challengeToken: "late", expiresAt: expiry() }));
  await expect(verify).rejects.toMatchObject({ kind: "aborted" });
  expect(service.getSnapshot()).toMatchObject({ phase: "ended", hasLink: false });
});
test("공유 projection은 내부 초안·메모·연락처 원문을 UI 모델에 전달하지 않는다", () => {
  const context = { id: 1, semesterId: 1, semesterName: "겨울학기", courseId: 71, courseName: "Python", phase: "MIDDLE", authorName: "강사", body: "검토 후 공유한 본문", kind: "LEGACY_FEEDBACK", sections: null, attendanceSummary: null, approvedWorks: [], publisherName: null, sharedAt: "2026-12-01T01:00:00Z" };
  const privateFields = { aiDraft: "비공개 AI", studentMemo: "비공개 메모", guardianPhone: "01012345678" };
  expect(parseParentReport({ ...context, ...privateFields })).toEqual({ ...context, id: "1", semesterId: "1", courseId: "71" });
  const work = parseParentWork({ id: 2, courseId: 71, courseName: "Python", title: "공개 작품", description: "설명", tool: "PYGAME", sourceUrl: null, mediaType: "NONE", mediaUrl: null, mediaAltText: null, featured: false, publicComment: null, publishedAt: "2026-12-01T01:00:00Z", ...privateFields });
  expect(work).not.toHaveProperty("studentMemo");
  expect(work).not.toHaveProperty("aiDraft");
  expect(() => parseParentSummary({ timezone: "invalid", attendance: {} })).toThrow();
  expect(() => parseParentReport({ ...context, sharedAt: null })).toThrow();
});

test("보강 후보 GET과 선택·연락 요청 POST만 학부모 세션으로 허용한다", async () => {
  const { service, calls } = setup();
  try {
    await service.verify(credentials);
    await service.request("/v1/parent/makeups/1/candidates");
    await service.request("/v1/parent/makeups/1/contact-request", { method: "POST", body: { version: 2 } });
    expect(new Headers(calls.at(-1)!.init.headers).get("x-parent-session")).toBe("parent-secret");
    await service.request("/v1/parent/makeups/1/selection", { method: "POST", body: { sessionId: 2, version: 3 }, headers: { Authorization: "Bearer operating", "X-Parent-Session": "forged" } });
    expect(new Headers(calls.at(-1)!.init.headers).get("x-parent-session")).toBe("parent-secret");
    expect(new Headers(calls.at(-1)!.init.headers).has("authorization")).toBe(false);
    for (const [path, method] of [["/v1/parent/makeups/1/contact-request", "GET"], ["/v1/parent/makeups/1/selection", "GET"], ["/v1/parent/makeups/1/candidates", "POST"], ["/v1/parent/makeups/1/cancel", "POST"], ["/v1/attendance/makeups/1/registration", "PUT"]] as const) {
      await expect(service.request(path, { method })).rejects.toThrow("Unsupported parent read");
    }
  } finally { service.clear(); }
});
