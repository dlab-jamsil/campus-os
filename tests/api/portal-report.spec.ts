import { expect, test } from "@playwright/test";
import { actOnReport, getReport, saveReport } from "../../src/entities/portal-report/api";
import { parseParentReport, parseParentReportPlan } from "../../src/entities/parent/api/parent-parser";
import { createApiClient } from "../../src/shared/api/api-client";

const scope = { enrollmentId: "51", semesterId: "101", studentId: "4", phase: "ENDING" as const };
const content = { sections: { learning: "학습", growth: "성장", nextGoal: "다음" }, attendanceReference: { from: "2026-08-01", through: "2026-10-31" }, approvedWorkIds: ["7"] };
const draft = { id: 1, enrollmentId: 51, semesterId: 101, phase: "ENDING", content: { ...content, approvedWorkIds: [7] }, version: 3, status: "PUBLISHED", authorName: "강사", reviewedAt: null, publishedAt: "2026-12-01T00:00:00Z", published: true };
test("공개 projection 대신 재조회한 작성본 버전을 사용하고 저장 ID를 숫자로 보낸다", async () => {
  const calls: { path: string; method: string; body: unknown }[] = [];
  const client = createApiClient({ baseUrl: "https://example.test", fetch: async (url, init = {}) => {
    calls.push({ path: String(url), method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : null });
    return Response.json(String(url).endsWith("/publish") ? { kind: "REPORT" } : draft);
  } });
  expect((await actOnReport(client, scope, "publish", 2)).version).toBe(3);
  expect(calls.map(c => c.method)).toEqual(["POST", "GET"]);
  expect(calls[0].body).toEqual({ expectedVersion: 2 });
  await saveReport(client, scope, content, 3);
  expect(calls.at(-1)?.body).toEqual({ ...content, approvedWorkIds: [7], version: 3 });
});
test("404만 미작성으로 처리하고 충돌과 권한 오류는 전달한다", async () => {
  let status = 404;
  const client = createApiClient({ baseUrl: "https://example.test", fetch: async () => new Response("{}", { status }) });
  expect(await getReport(client, scope)).toBeNull();
  status = 403; await expect(getReport(client, scope)).rejects.toMatchObject({ status: 403 });
  status = 409; await expect(saveReport(client, scope, content, 1)).rejects.toMatchObject({ status: 409 });
});
test("리포트 예정일 null을 보존하고 새 형식에 구획이 없으면 거부한다", () => {
  const context = { semesterId: 1, semesterName: "겨울", courseId: 2, courseName: "Python", phase: "ENDING" };
  expect(parseParentReportPlan({ ...context, dueDate: null }).dueDate).toBeNull();
  expect(() => parseParentReportPlan({ ...context, dueDate: "잘못된 날짜" })).toThrow();
  expect(() => parseParentReport({ ...context, kind: "REPORT", sections: null })).toThrow();
});
