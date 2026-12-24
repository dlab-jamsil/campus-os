import { expect, test } from "@playwright/test";
import { createReportDraft, getReport, refreshReportMetrics, saveReportBlocks } from "../../src/entities/portal-report/api";
import { parseReportFieldMessage, reportRequestError, serializeReportBlocks } from "../../src/entities/portal-report/block-content";
import { createApiClient } from "../../src/shared/api/api-client";

const scope = { enrollmentId: "51", semesterId: "101", studentId: "4", phase: "MIDDLE" as const };
const document = {
  templateId: 12, templateVersionId: 121, templateName: "중간 점검", templateRevision: 2, goalPlanRevision: 1, goalPlanIntro: "소개",
  templateSchema: { schemaVersion: 1, sections: [{ key: "scores", type: "GOAL_SCORES", label: "목표", required: true, parentVisible: true, config: { scale: "RUBRIC", passLevel: 3 } }, { key: "future", type: "TIMELINE", label: "새 섹션", required: false, parentVisible: true, config: {} }] },
  goals: [{ goalKey: "loop", sequence: 1, title: "반복문", description: "", levels: 4, rubric: [], weight: 1, lessonIds: [] }],
  period: { from: "2026-08-01", through: "2026-10-16" }, metrics: null,
  blocks: [
    { key: "scores", type: "GOAL_SCORES", hidden: false, value: { items: [{ goalKey: "loop", value: 4, reason: "직접 확인", comment: "", auto: { value: 3, basis: ["근거"] } }], attainment: { scale: "RUBRIC", passLevel: 3, passedGoals: 1, scoredGoals: 1, totalGoals: 1, rate: 1 } } },
    { key: "future", type: "TIMELINE", hidden: false, value: { entries: [1] } },
  ],
};
const report = { id: 9, enrollmentId: 51, semesterId: 101, phase: "MIDDLE", status: "CHANGES_REQUESTED", version: 4, authorName: "강사", reviewedAt: null, published: false, publishedAt: null, contentSchema: 2, content: null, document, submittedAt: null, reviewComment: "다시 확인", reviewRequired: false };

test("schema 2 작성본을 읽고 서버 계산값 없이 블록을 보내며 모르는 블록은 그대로 돌려준다", async () => {
  const calls: { path: string; method: string; body: unknown }[] = [];
  const client = createApiClient({ baseUrl: "https://example.test", fetch: async (url, init = {}) => { calls.push({ path: new URL(String(url)).pathname, method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : null }); return Response.json(report); } });
  const loaded = await getReport(client, scope);
  expect(loaded?.contentSchema).toBe(2);
  if (loaded?.contentSchema !== 2) throw new Error("schema");
  expect(loaded.reviewComment).toBe("다시 확인");
  expect(loaded.document.blocks[1].type).toBe("UNKNOWN");
  await saveReportBlocks(client, scope, loaded.document.blocks, loaded.version);
  expect(calls.at(-1)).toMatchObject({ method: "PUT", path: "/v1/portal-reports/enrollments/51/semesters/101/phases/MIDDLE/content" });
  expect(calls.at(-1)?.body).toEqual({ version: 4, blocks: [{ key: "scores", hidden: false, value: { items: [{ goalKey: "loop", value: 4, reason: "직접 확인", comment: "" }] } }, { key: "future", hidden: false, value: { entries: [1] } }] });
  await createReportDraft(client, scope);
  await refreshReportMetrics(client, scope, { from: "2026-09-01", through: "2026-10-01" }, 4);
  expect(calls.slice(-2).map(c => [c.path.split("/MIDDLE")[1], c.body])).toEqual([["/draft", {}], ["/metrics/refresh", { from: "2026-09-01", through: "2026-10-01", expectedVersion: 4 }]]);
});

test("빈 사유는 null로 보내고 서버 오류 경로를 블록·기간·전체로 나눈다", () => {
  expect(serializeReportBlocks([{ key: "m", type: "METRICS", hidden: false, value: { items: [{ metric: "ATTENDANCE", value: 90, reason: "  ", auto: null }] } }])[0].value).toEqual({ items: [{ metric: "ATTENDANCE", value: 90, reason: null }] });
  expect(parseReportFieldMessage("blocks[2].value.items[0].remedy: 보완 방법을 입력해 주세요.")).toEqual({ blockIndex: 2, field: "items[0].remedy", message: "보완 방법을 입력해 주세요.", scope: "block" });
  expect(parseReportFieldMessage("blocks[3].value: 필수 섹션을 채운 뒤 공개해 주세요.")).toMatchObject({ blockIndex: 3, field: "" });
  expect(parseReportFieldMessage("period: 필수 섹션을 채운 뒤 공개해 주세요.")).toMatchObject({ scope: "period" });
  expect(parseReportFieldMessage("blocks: summary 섹션이 없습니다.")).toMatchObject({ scope: "report", blockIndex: null });
  expect(reportRequestError(new Error("x")).field).toBeNull();
});
