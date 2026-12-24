import { expect, test } from "@playwright/test";
import { createReportBlock, exampleReportSections, revisionWithObjectParticle } from "../../src/entities/report-template/config";
import { parseReportTemplateDetail, toReportTemplateSchemaDto } from "../../src/entities/report-template/api/report-template-dto";
import { reportSectionsFingerprint } from "../../src/entities/report-template/lib/schema-fingerprint";
import { asJsonb, invalidSchemaPath, storedSchema } from "../e2e/support/report-template-schema-rules";

const section = (overrides: Record<string, unknown> = {}) => ({ key: "goalScores", type: "GOAL_SCORES", label: "목표 평가", required: true, parentVisible: true, config: { scale: "RUBRIC", passLevel: 3, showAuto: true }, ...overrides });
const schema = (...sections: unknown[]) => ({ schemaVersion: 1, sections });

test("저장한 블록은 끝 공백과 jsonb 키 순서가 달라도 같은 값으로 본다", () => {
  const local = [{ ...createReportBlock("GOAL_SCORES", [], true), label: "목표 평가 " }, createReportBlock("STRENGTHS", [], true)];
  const sent = toReportTemplateSchemaDto({ sections: local });
  const stored = storedSchema(sent);
  expect(Object.keys(stored.sections[0].config)).toEqual(["scale", "showAuto", "passLevel"]);
  const response = parseReportTemplateDetail({
    template: { id: 1, phase: "MIDDLE", name: "중간", status: "ACTIVE", version: 1, publishedRevision: null, draftRevision: 1 },
    versions: [{ id: 9, revision: 1, status: "DRAFT", createdBy: 1, createdAt: "2026-12-24T00:00:00Z", publishedBy: null, publishedAt: null, schema: stored }],
  });
  const saved = response.versions[0].schema.sections;
  expect(JSON.stringify(saved)).not.toBe(JSON.stringify(local));
  expect(reportSectionsFingerprint(saved)).toBe(reportSectionsFingerprint(local));
  expect(reportSectionsFingerprint([{ ...local[0], label: "다른 라벨" }, local[1]])).not.toBe(reportSectionsFingerprint(local));
});

test("게시 문구의 조사는 숫자 끝소리에 맞춘다", () => {
  expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 20].map(revisionWithObjectParticle))
    .toEqual(["v1을", "v2를", "v3을", "v4를", "v5를", "v6을", "v7을", "v8을", "v9를", "v10을", "v12를", "v20을"]);
});

test("모의 API는 서버처럼 첫 번째로 틀린 schema 경로를 돌려준다", () => {
  expect(invalidSchemaPath(toReportTemplateSchemaDto({ sections: exampleReportSections("MIDDLE") }))).toBeNull();
  expect(invalidSchemaPath(schema(section({ config: { scale: "RUBRIC", passLevel: 6 } })))).toBe("schema.sections[0].config.passLevel");
  expect(invalidSchemaPath(schema(section({ config: { scale: "PERCENT", passLevel: 3 } })))).toBe("schema.sections[0].config.passLevel");
  expect(invalidSchemaPath(schema(section(), section({ key: "text", type: "TEXT", label: "가".repeat(101), config: {} })))).toBe("schema.sections[1].label");
  expect(invalidSchemaPath(schema(section({ help: "가".repeat(1001) })))).toBe("schema.sections[0].help");
  expect(invalidSchemaPath(schema(section({ type: "TEXT", config: { maxLength: 100, scale: "RUBRIC" } })))).toBe("schema.sections[0].config.scale");
  expect(invalidSchemaPath(schema(section({ type: "STRENGTHS", config: { min: 2, max: 1 } })))).toBe("schema.sections[0].config.max");
  expect(invalidSchemaPath(schema(section({ type: "METRICS", config: { metrics: ["ATTENDANCE", "ATTENDANCE"] } })))).toBe("schema.sections[0].config.metrics[1]");
  expect(invalidSchemaPath(schema(section({ type: "INTERNAL_NOTE", parentVisible: true, config: {} })))).toBe("schema.sections[0].parentVisible");
  expect(invalidSchemaPath(schema(section(), section()))).toBe("schema.sections[1].key");
  expect(invalidSchemaPath(schema())).toBe("schema.sections");
});

test("모의 API의 jsonb 흉내는 키를 짧은 순서, 같은 길이면 바이트 순서로 둔다", () => {
  expect(Object.keys(asJsonb({ parentVisible: true, key: "a", type: "TEXT", label: "x", required: false, config: {} })))
    .toEqual(["key", "type", "label", "config", "required", "parentVisible"]);
  expect(Object.keys(asJsonb({ min: 1, max: 3 }))).toEqual(["max", "min"]);
});
