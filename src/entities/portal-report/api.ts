import { asArray, asBoolean, asEnum, asId, asIsoDate, asNonNegativeInteger, asNullableIsoInstant, asRecord, asString, WireContractError } from "../../shared/api/wire-contract";
import { isApiError } from "../../shared/api/api-error";
import type { AuthenticatedRequester } from "../schedule/api/schedule-repository";
import { reportPhases } from "../report-template/models";
import { parseReportDocument } from "./block-parser";
import { serializeReportBlocks } from "./block-content";
import type { EditorBlock, ReportPeriod } from "./block-models";
import { portalReportStatuses, type FeedbackSource, type PortalReport, type ReportContent, type ReportScope, type ReportSections } from "./models";

export function parseReportSections(value: unknown, p = "sections"): ReportSections {
  const o = asRecord(value, p);
  return { learning: asString(o.learning, p + ".learning"), growth: asString(o.growth, p + ".growth"), nextGoal: asString(o.nextGoal, p + ".nextGoal") };
}
function parseContent(value: unknown): ReportContent {
  const c = asRecord(value, "content");
  const a = c.attendanceReference == null ? null : asRecord(c.attendanceReference, "attendanceReference");
  return { sections: parseReportSections(c.sections), attendanceReference: a && { from: asIsoDate(a.from, "from"), through: asIsoDate(a.through, "through") }, approvedWorkIds: asArray(c.approvedWorkIds ?? [], "approvedWorkIds").map(id => String(asId(id, "workId"))) };
}
const nullableText = (v: unknown, p: string) => v === null || v === undefined ? null : asString(v, p);
export function parsePortalReport(value: unknown): PortalReport {
  const o = asRecord(value);
  const base = {
    id: String(asId(o.id, "id")), enrollmentId: String(asId(o.enrollmentId, "enrollmentId")), semesterId: String(asId(o.semesterId, "semesterId")),
    phase: asEnum(o.phase ?? "ENDING", reportPhases, "phase"), status: asEnum(o.status, portalReportStatuses, "status"), version: asNonNegativeInteger(o.version, "version"),
    authorName: asString(o.authorName, "authorName"), reviewedAt: asNullableIsoInstant(o.reviewedAt ?? null, "reviewedAt"), published: asBoolean(o.published, "published"),
    publishedAt: asNullableIsoInstant(o.publishedAt ?? null, "publishedAt"), submittedAt: asNullableIsoInstant(o.submittedAt ?? null, "submittedAt"),
    reviewComment: nullableText(o.reviewComment, "reviewComment"), reviewRequired: o.reviewRequired === undefined ? false : asBoolean(o.reviewRequired, "reviewRequired"),
  };
  const schema = o.contentSchema ?? 1;
  if (schema === 1) return { ...base, contentSchema: 1, content: parseContent(o.content), document: null };
  if (schema === 2) return { ...base, contentSchema: 2, content: null, document: parseReportDocument(o.document) };
  throw new WireContractError("contentSchema", "1 or 2");
}
const legacyPath = (s: ReportScope) => `/v1/portal-reports/enrollments/${asId(Number(s.enrollmentId), "enrollmentId")}/semesters/${asId(Number(s.semesterId), "semesterId")}`;
export const portalReportPath = (s: ReportScope) => `${legacyPath(s)}/phases/${asEnum(s.phase, reportPhases, "phase")}`;
export async function getReport(r: AuthenticatedRequester, s: ReportScope) {
  try { return parsePortalReport((await r.request(portalReportPath(s))).data); } catch (error) { if (isApiError(error) && error.status === 404) return null; throw error; }
}
export async function saveReport(r: AuthenticatedRequester, s: ReportScope, content: ReportContent, version: number | null) {
  return parsePortalReport((await r.request(portalReportPath(s), { method: "PUT", body: { ...content, approvedWorkIds: content.approvedWorkIds.map(id => asId(Number(id), "workId")), version } })).data);
}
export async function actOnReport(r: AuthenticatedRequester, s: ReportScope, action: "review" | "publish", expectedVersion: number) {
  const result = await r.request(`${portalReportPath(s)}/${action}`, { method: "POST", body: { expectedVersion } });
  if (action === "review") return parsePortalReport(result.data);
  // Publish returns the parent snapshot, not the incremented editable version.
  return parsePortalReport((await r.request(portalReportPath(s))).data);
}
export async function createReportDraft(r: AuthenticatedRequester, s: ReportScope) {
  return parsePortalReport((await r.request(`${portalReportPath(s)}/draft`, { method: "POST", body: {} })).data);
}
export async function saveReportBlocks(r: AuthenticatedRequester, s: ReportScope, blocks: EditorBlock[], version: number) {
  return parsePortalReport((await r.request(`${portalReportPath(s)}/content`, { method: "PUT", body: { version, blocks: serializeReportBlocks(blocks) } })).data);
}
export async function refreshReportMetrics(r: AuthenticatedRequester, s: ReportScope, period: ReportPeriod, expectedVersion: number) {
  return parsePortalReport((await r.request(`${portalReportPath(s)}/metrics/refresh`, { method: "POST", body: { from: period.from, through: period.through, expectedVersion } })).data);
}
/** Feedback sources exist only on the phase-less path and cover all three feedback phases. */
export async function getFeedbackSources(r: AuthenticatedRequester, s: ReportScope): Promise<FeedbackSource[]> {
  return asArray((await r.request(`${legacyPath(s)}/feedback-source`)).data, "sources").map(v => { const o = asRecord(v); return { phase: asEnum(o.phase, ["BEGINNING", "MIDDLE", "ENDING"] as const, "phase"), body: asString(o.body, "body"), version: asNonNegativeInteger(o.version, "version") }; });
}
