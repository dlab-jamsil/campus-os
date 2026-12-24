import type { ApiClient } from "../../../shared/api/api-client";
import type { ReportPhase, ReportTemplateBinding, ReportTemplateBindings, ReportTemplateSchema } from "../models";
import {
  parseReportTemplateBindings,
  parseReportTemplateDetail,
  parseReportTemplateList,
  toReportTemplateSchemaDto,
} from "./report-template-dto";

export type ReportTemplateRequester = Pick<ApiClient, "request">;

const base = "/v1/report-templates";
const numericId = (id: string, label: string) => {
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) throw new Error(`${label} 번호를 확인해 주세요.`);
  return Number(id);
};
const withSignal = (signal?: AbortSignal) => signal ? { signal } : {};

export const listReportTemplates = async (requester: ReportTemplateRequester, signal?: AbortSignal) =>
  parseReportTemplateList((await requester.request(base, withSignal(signal))).data);

export const getReportTemplate = async (requester: ReportTemplateRequester, id: string, signal?: AbortSignal) =>
  parseReportTemplateDetail((await requester.request(`${base}/${numericId(id, "템플릿")}`, withSignal(signal))).data);

export type CreateReportTemplateInput = { phase: ReportPhase; name: string; schema: ReportTemplateSchema };
export const createReportTemplate = async (requester: ReportTemplateRequester, input: CreateReportTemplateInput, signal?: AbortSignal) =>
  parseReportTemplateDetail((await requester.request(base, {
    method: "POST",
    body: { phase: input.phase, name: input.name.trim(), schema: toReportTemplateSchemaDto(input.schema) },
    ...withSignal(signal),
  })).data);

export type SaveReportTemplateDraftInput = { templateId: string; version: number; schema: ReportTemplateSchema };
/** Replaces the draft, or starts the next revision when the template has no draft. */
export const saveReportTemplateDraft = async (requester: ReportTemplateRequester, input: SaveReportTemplateDraftInput, signal?: AbortSignal) =>
  parseReportTemplateDetail((await requester.request(`${base}/${numericId(input.templateId, "템플릿")}/draft`, {
    method: "PUT",
    body: { version: input.version, schema: toReportTemplateSchemaDto(input.schema) },
    ...withSignal(signal),
  })).data);

export type PublishReportTemplateInput = { templateId: string; revision: number; expectedVersion: number };
export const publishReportTemplate = async (requester: ReportTemplateRequester, input: PublishReportTemplateInput, signal?: AbortSignal) =>
  parseReportTemplateDetail((await requester.request(`${base}/${numericId(input.templateId, "템플릿")}/publish`, {
    method: "POST",
    body: { revision: input.revision, expectedVersion: input.expectedVersion },
    ...withSignal(signal),
  })).data);

export const getReportTemplateBindings = async (requester: ReportTemplateRequester, signal?: AbortSignal) =>
  parseReportTemplateBindings((await requester.request(`${base}/bindings`, withSignal(signal))).data);

const toBindingDto = (binding: ReportTemplateBinding) => ({
  phase: binding.phase,
  courseId: binding.courseId === null ? null : numericId(binding.courseId, "과정"),
  templateId: numericId(binding.templateId, "템플릿"),
});

/** Replaces every binding of the campus. Phases left out of the list lose their bindings. */
export const replaceReportTemplateBindings = async (requester: ReportTemplateRequester, input: ReportTemplateBindings, signal?: AbortSignal) =>
  parseReportTemplateBindings((await requester.request(`${base}/bindings`, {
    method: "PUT",
    body: { version: input.version, bindings: input.bindings.map(toBindingDto) },
    ...withSignal(signal),
  })).data);
