import {
  asArray,
  asBoolean,
  asEnum,
  asId,
  asInteger,
  asIsoInstant,
  asNonNegativeInteger,
  asRecord,
  asString,
  WireContractError,
} from "../../../shared/api/wire-contract";
import { reportBlockConfigKeys } from "../config";
import {
  reportAchievementKinds,
  reportBlockTypes,
  reportMetrics,
  reportPhases,
  type ReportBlockConfig,
  type ReportBlockType,
  type ReportTemplateBindings,
  type ReportTemplateDetail,
  type ReportTemplateRevision,
  type ReportTemplateSchema,
  type ReportTemplateSection,
  type ReportTemplateSummary,
} from "../models";

const revisionStatuses = ["DRAFT", "PUBLISHED", "RETIRED"] as const;

const optionalRevision = (value: unknown, path: string) => value === null || value === undefined ? null : asNonNegativeInteger(value, path);
const optionalInstant = (value: unknown, path: string) => value === null || value === undefined ? null : asIsoInstant(value, path);

function parseConfig(value: unknown, type: ReportBlockType, path: string): ReportBlockConfig {
  const record = asRecord(value, path);
  const allowed = new Set<string>(reportBlockConfigKeys[type]);
  const config: ReportBlockConfig = {};
  for (const [name, option] of Object.entries(record)) {
    if (!allowed.has(name)) continue;
    const at = `${path}.${name}`;
    switch (name) {
      case "maxLength": case "passLevel": case "min": case "max": config[name] = asInteger(option, at); break;
      case "placeholder": config.placeholder = asString(option, at); break;
      case "allowStudentNote": case "showAuto": config[name] = asBoolean(option, at); break;
      case "scale": config.scale = asEnum(option, ["RUBRIC", "PERCENT"] as const, at); break;
      case "metrics": config.metrics = asArray(option, at).map((item, index) => asEnum(item, reportMetrics, `${at}[${index}]`)); break;
      case "allowedKinds": config.allowedKinds = asArray(option, at).map((item, index) => asEnum(item, reportAchievementKinds, `${at}[${index}]`)); break;
    }
  }
  return config;
}

function parseSection(value: unknown, path: string): ReportTemplateSection {
  const record = asRecord(value, path);
  const key = asString(record.key, `${path}.key`);
  const label = asString(record.label, `${path}.label`);
  const help = record.help === undefined || record.help === null ? "" : asString(record.help, `${path}.help`);
  const required = asBoolean(record.required, `${path}.required`);
  const parentVisible = asBoolean(record.parentVisible, `${path}.parentVisible`);
  const typeName = asString(record.type, `${path}.type`);
  if (!(reportBlockTypes as readonly string[]).includes(typeName)) {
    return { key, type: null, label, help, required, parentVisible, config: {}, raw: { ...record } };
  }
  const type = typeName as ReportBlockType;
  return { key, type, label, help, required, parentVisible, config: parseConfig(record.config ?? {}, type, `${path}.config`) };
}

export function parseReportTemplateSchema(value: unknown, path = "schema"): ReportTemplateSchema {
  const record = asRecord(value, path);
  if (record.schemaVersion !== 1) throw new WireContractError(`${path}.schemaVersion`, "1");
  return { sections: asArray(record.sections, `${path}.sections`).map((section, index) => parseSection(section, `${path}.sections[${index}]`)) };
}

export function parseReportTemplateSummary(value: unknown, path = "template"): ReportTemplateSummary {
  const record = asRecord(value, path);
  return {
    id: String(asId(record.id, `${path}.id`)),
    phase: asEnum(record.phase, reportPhases, `${path}.phase`),
    name: asString(record.name, `${path}.name`),
    archived: asString(record.status, `${path}.status`) === "ARCHIVED",
    version: asNonNegativeInteger(record.version, `${path}.version`),
    publishedRevision: optionalRevision(record.publishedRevision, `${path}.publishedRevision`),
    draftRevision: optionalRevision(record.draftRevision, `${path}.draftRevision`),
  };
}

export const parseReportTemplateList = (value: unknown): ReportTemplateSummary[] =>
  asArray(value, "response").map((item, index) => parseReportTemplateSummary(item, `response[${index}]`));

function parseRevision(value: unknown, path: string): ReportTemplateRevision {
  const record = asRecord(value, path);
  return {
    id: String(asId(record.id, `${path}.id`)),
    revision: asNonNegativeInteger(record.revision, `${path}.revision`),
    status: asEnum(record.status, revisionStatuses, `${path}.status`),
    schema: parseReportTemplateSchema(record.schema, `${path}.schema`),
    createdAt: optionalInstant(record.createdAt, `${path}.createdAt`),
    publishedAt: optionalInstant(record.publishedAt, `${path}.publishedAt`),
  };
}

export function parseReportTemplateDetail(value: unknown): ReportTemplateDetail {
  const record = asRecord(value);
  return {
    template: parseReportTemplateSummary(record.template, "response.template"),
    versions: asArray(record.versions, "response.versions").map((item, index) => parseRevision(item, `response.versions[${index}]`)),
  };
}

export function parseReportTemplateBindings(value: unknown): ReportTemplateBindings {
  const record = asRecord(value);
  return {
    version: asNonNegativeInteger(record.version, "response.version"),
    bindings: asArray(record.bindings, "response.bindings").map((item, index) => {
      const binding = asRecord(item, `response.bindings[${index}]`);
      const courseId = binding.courseId === null || binding.courseId === undefined ? null : String(asId(binding.courseId, `response.bindings[${index}].courseId`));
      return {
        phase: asEnum(binding.phase, reportPhases, `response.bindings[${index}].phase`),
        courseId,
        templateId: String(asId(binding.templateId, `response.bindings[${index}].templateId`)),
      };
    }),
  };
}

/** Wire form of a schema. Only the options the type accepts are sent, and an empty help is omitted. */
export function toReportTemplateSchemaDto(schema: ReportTemplateSchema) {
  return {
    schemaVersion: 1,
    sections: schema.sections.map((section) => {
      if (!section.type) return section.raw ?? {};
      const config: Record<string, unknown> = {};
      for (const name of reportBlockConfigKeys[section.type]) {
        const option = section.config[name];
        if (option === undefined) continue;
        if (name === "passLevel" && section.config.scale !== "RUBRIC") continue;
        config[name] = option;
      }
      return {
        key: section.key,
        type: section.type,
        label: section.label.trim(),
        ...(section.help.trim() ? { help: section.help.trim() } : {}),
        required: section.required,
        parentVisible: section.type === "INTERNAL_NOTE" ? false : section.parentVisible,
        config,
      };
    }),
  };
}
