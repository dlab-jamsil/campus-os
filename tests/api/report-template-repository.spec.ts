import { expect, test } from "@playwright/test";
import { exampleReportSections, nextReportBlockKey } from "../../src/entities/report-template/config";
import { parseReportTemplateBindings, parseReportTemplateDetail, toReportTemplateSchemaDto } from "../../src/entities/report-template/api/report-template-dto";
import {
  getReportTemplate,
  publishReportTemplate,
  replaceReportTemplateBindings,
  saveReportTemplateDraft,
  type ReportTemplateRequester,
} from "../../src/entities/report-template/api/report-template-repository";
import { mapReportSchemaFieldErrors, validateReportSections } from "../../src/entities/report-template/lib/schema-validation";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";
import { WireContractError } from "../../src/shared/api/wire-contract";

const detail = {
  template: { id: 102, phase: "MIDDLE", name: "중간 리포트", status: "ACTIVE", version: 3, publishedRevision: 1, draftRevision: 2 },
  versions: [
    { id: 1022, revision: 2, status: "DRAFT", createdBy: 1, createdAt: "2026-12-20T05:00:00Z", publishedBy: null, publishedAt: null, schema: { schemaVersion: 1, sections: [
      { key: "goalScores", type: "GOAL_SCORES", label: "목표 평가", required: true, parentVisible: true, config: { scale: "PERCENT", showAuto: true } },
      { key: "future", type: "FUTURE_BLOCK", label: "새 블록", required: false, parentVisible: true, config: { anything: 1 } },
    ] } },
    { id: 1021, revision: 1, status: "PUBLISHED", createdBy: null, createdAt: "2026-12-10T05:00:00Z", publishedBy: null, publishedAt: "2026-12-11T01:00:00Z", schema: { schemaVersion: 1, sections: [
      { key: "summary", type: "TEXT", label: "총평", help: "두세 문장", required: true, parentVisible: true, config: { maxLength: 1000 } },
    ] } },
  ],
};

function recorder(response: unknown) {
  const calls: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: ReportTemplateRequester = {
    request: async <T,>(path: string, options?: ApiRequestOptions) => {
      calls.push({ path, options });
      return { data: response as T, status: 200, requestId: "test", headers: new Headers() } satisfies ApiResponse<T>;
    },
  };
  return { requester, calls };
}

test("상세 응답은 템플릿·버전을 매핑하고 모르는 블록 종류를 원본 그대로 보존한다", async () => {
  const { requester, calls } = recorder(detail);
  const parsed = await getReportTemplate(requester, "102");
  expect(calls[0].path).toBe("/v1/report-templates/102");
  expect(parsed.template).toEqual({ id: "102", phase: "MIDDLE", name: "중간 리포트", archived: false, version: 3, publishedRevision: 1, draftRevision: 2 });
  expect(parsed.versions[1]).toMatchObject({ status: "PUBLISHED", createdAt: "2026-12-10T05:00:00Z", schema: { sections: [{ help: "두세 문장", config: { maxLength: 1000 } }] } });
  const unknown = parsed.versions[0].schema.sections[1];
  expect(unknown.type).toBeNull();
  expect(toReportTemplateSchemaDto(parsed.versions[0].schema).sections[1]).toEqual(detail.versions[0].schema.sections[1]);
});

test("schemaVersion이나 필수 필드가 맞지 않으면 계약 오류로 거절한다", () => {
  expect(() => parseReportTemplateDetail({ ...detail, versions: [{ ...detail.versions[1], schema: { schemaVersion: 2, sections: [] } }] })).toThrow(WireContractError);
  expect(() => parseReportTemplateDetail({ ...detail, template: { ...detail.template, phase: "LATE" } })).toThrow(WireContractError);
  expect(() => parseReportTemplateBindings({ version: 0, bindings: [{ phase: "ENDING", courseId: 0, templateId: 101 }] })).toThrow(WireContractError);
});

test("초안 저장은 종류별 허용 설정만 보내고 백분율 평가에는 도달 단계를 보내지 않는다", async () => {
  const { requester, calls } = recorder(detail);
  await saveReportTemplateDraft(requester, { templateId: "102", version: 3, schema: { sections: [
    { key: "goalScores", type: "GOAL_SCORES", label: " 목표 평가 ", help: "  ", required: true, parentVisible: true, config: { scale: "PERCENT", passLevel: 3, showAuto: false, maxLength: 10 } },
    { key: "internalNote", type: "INTERNAL_NOTE", label: "내부 메모", help: "", required: false, parentVisible: true, config: { placeholder: "x" } },
  ] } });
  expect(calls[0]).toMatchObject({ path: "/v1/report-templates/102/draft", options: { method: "PUT" } });
  expect(calls[0].options?.body).toEqual({ version: 3, schema: { schemaVersion: 1, sections: [
    { key: "goalScores", type: "GOAL_SCORES", label: "목표 평가", required: true, parentVisible: true, config: { scale: "PERCENT", showAuto: false } },
    { key: "internalNote", type: "INTERNAL_NOTE", label: "내부 메모", required: false, parentVisible: false, config: {} },
  ] } });
});

test("게시와 적용 범위는 version과 숫자 ID로 보낸다", async () => {
  const publish = recorder(detail);
  await publishReportTemplate(publish.requester, { templateId: "102", revision: 2, expectedVersion: 3 });
  expect(publish.calls[0]).toMatchObject({ path: "/v1/report-templates/102/publish", options: { method: "POST", body: { revision: 2, expectedVersion: 3 } } });
  const bindings = recorder({ version: 1, bindings: [{ phase: "ENDING", courseId: null, templateId: 101 }, { phase: "ENDING", courseId: 71, templateId: 101 }] });
  const saved = await replaceReportTemplateBindings(bindings.requester, { version: 0, bindings: [{ phase: "ENDING", courseId: null, templateId: "101" }, { phase: "ENDING", courseId: "71", templateId: "101" }] });
  expect(bindings.calls[0].options?.body).toEqual({ version: 0, bindings: [{ phase: "ENDING", courseId: null, templateId: 101 }, { phase: "ENDING", courseId: 71, templateId: 101 }] });
  expect(saved.bindings[1]).toEqual({ phase: "ENDING", courseId: "71", templateId: "101" });
});

test("예시 구성과 블록 key는 서버 key 규칙을 지키고 겹치지 않는다", () => {
  for (const phase of ["BEGINNING", "MIDDLE", "ENDING"] as const) {
    const keys = exampleReportSections(phase).map((section) => section.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(key).toMatch(/^[a-z][a-zA-Z0-9]{0,39}$/);
    expect(exampleReportSections(phase).find((section) => section.type === "INTERNAL_NOTE")?.parentVisible).toBe(false);
  }
  expect(nextReportBlockKey("TEXT", ["text", "text2"])).toBe("text3");
});

test("저장 전 검증과 서버 오류 경로는 블록 key 기준으로 정리한다", () => {
  const sections = exampleReportSections("MIDDLE");
  sections[1] = { ...sections[1], label: " ", config: { metrics: [] } };
  sections[2] = { ...sections[2], config: { scale: "RUBRIC", passLevel: 6 } };
  const errors = validateReportSections(sections);
  expect(errors.blocks[sections[1].key]).toEqual({ label: "라벨을 입력해 주세요.", metrics: "보여 줄 지표를 하나 이상 골라 주세요." });
  expect(errors.blocks[sections[2].key]?.passLevel).toContain("1부터 5");
  expect(validateReportSections([]).general).toBe("블록을 하나 이상 넣어 주세요.");

  const mapped = mapReportSchemaFieldErrors({ "schema.sections[2].config.metrics[0]": "x", "schema.sections[0].label": "x", "schema.name": "x" }, sections);
  expect(Object.keys(mapped.blocks)).toEqual([sections[2].key, sections[0].key]);
  expect(mapped.blocks[sections[2].key]).toEqual({ metrics: "이 값을 확인해 주세요." });
  expect(mapped.general).not.toContain("schema");
});
