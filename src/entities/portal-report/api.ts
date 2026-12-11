import { asArray, asBoolean, asEnum, asId, asIsoDate, asNonNegativeInteger, asNullableIsoInstant, asRecord, asString } from "../../shared/api/wire-contract";
import { isApiError } from "../../shared/api/api-error";
import type { AuthenticatedRequester } from "../schedule/api/schedule-repository";
import type { FeedbackSource, PortalReport, ReportContent, ReportScope, ReportSections } from "./models";

export function parseReportSections(value: unknown, p = "sections"): ReportSections {
  const o = asRecord(value, p);
  return { learning: asString(o.learning, p + ".learning"), growth: asString(o.growth, p + ".growth"), nextGoal: asString(o.nextGoal, p + ".nextGoal") };
}
export function parsePortalReport(value: unknown): PortalReport {
  const o = asRecord(value), c = asRecord(o.content, "content");
  const a = c.attendanceReference === null ? null : asRecord(c.attendanceReference, "attendanceReference");
  return { id: String(asId(o.id, "id")), enrollmentId: String(asId(o.enrollmentId, "enrollmentId")), semesterId: String(asId(o.semesterId, "semesterId")), phase: asEnum(o.phase, ["ENDING"] as const, "phase"),
    content: { sections: parseReportSections(c.sections), attendanceReference: a && { from: asIsoDate(a.from, "from"), through: asIsoDate(a.through, "through") }, approvedWorkIds: asArray(c.approvedWorkIds, "approvedWorkIds").map(id => String(asId(id, "workId"))) },
    status: asEnum(o.status, ["DRAFT", "REVIEWED", "PUBLISHED"] as const, "status"), version: asNonNegativeInteger(o.version, "version"), authorName: asString(o.authorName, "authorName"), reviewedAt: asNullableIsoInstant(o.reviewedAt, "reviewedAt"), published: asBoolean(o.published, "published"), publishedAt: asNullableIsoInstant(o.publishedAt, "publishedAt") };
}
const path = (s: ReportScope) => `/v1/portal-reports/enrollments/${asId(Number(s.enrollmentId), "enrollmentId")}/semesters/${asId(Number(s.semesterId), "semesterId")}`;
export async function getReport(r: AuthenticatedRequester, s: ReportScope) {
  try { return parsePortalReport((await r.request(path(s))).data); } catch (error) { if (isApiError(error) && error.status === 404) return null; throw error; }
}
export async function saveReport(r: AuthenticatedRequester, s: ReportScope, content: ReportContent, version: number | null) {
  return parsePortalReport((await r.request(path(s), { method: "PUT", body: { ...content, approvedWorkIds: content.approvedWorkIds.map(id => asId(Number(id), "workId")), version } })).data);
}
export async function actOnReport(r: AuthenticatedRequester, s: ReportScope, action: "review" | "publish", expectedVersion: number) {
  const result = await r.request(`${path(s)}/${action}`, { method: "POST", body: { expectedVersion } });
  if (action === "review") return parsePortalReport(result.data);
  // Publish returns the parent snapshot, not the incremented editable version.
  return parsePortalReport((await r.request(path(s))).data);
}
export async function getFeedbackSources(r: AuthenticatedRequester, s: ReportScope): Promise<FeedbackSource[]> {
  return asArray((await r.request(`${path(s)}/feedback-source`)).data, "sources").map(v => { const o = asRecord(v); return { phase: asEnum(o.phase, ["BEGINNING", "MIDDLE", "ENDING"] as const, "phase"), body: asString(o.body, "body"), version: asNonNegativeInteger(o.version, "version") }; });
}
