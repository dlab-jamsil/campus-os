import { asArray, asBoolean, asEnum, asId, asIsoDate, asIsoInstant, asNonNegativeInteger, asNullableIsoInstant, asNullableString, asRecord, asString } from "../../shared/api/wire-contract";
import type { AuthenticatedRequester } from "../schedule/api/schedule-repository";
import { reportPhases, type ReportPhase } from "../report-template/models";
import { parsePortalReport, portalReportPath } from "./api";
import { portalReportStatuses, type ReportScope } from "./models";
import { parseReportNoticeRow } from "./notice-api";
import { reportEventActions, type BatchDraftInput, type BatchDraftResult, type ReportEvent, type ReportProgress, type ReportProgressCounts, type ReportProgressQuery, type ReportProgressRow, type ReviewDecision, type ReviewPolicy } from "./review-models";

const pageSize = 100;
const maxPages = 50;
const optional = <T>(value: unknown, parse: (v: unknown) => T): T | null => value === null || value === undefined ? null : parse(value);

export function parseReportProgressRow(value: unknown, p = "items[]"): ReportProgressRow {
  const o = asRecord(value, p);
  return {
    ...parseReportNoticeRow({ notified: false, ...o }, p),
    dueDate: optional(o.dueDate, v => asIsoDate(v, `${p}.dueDate`)),
    version: optional(o.version, v => asNonNegativeInteger(v, `${p}.version`)),
    authorName: optional(o.authorName, v => asString(v, `${p}.authorName`)),
    submittedAt: asNullableIsoInstant(o.submittedAt ?? null, `${p}.submittedAt`),
    reviewedAt: asNullableIsoInstant(o.reviewedAt ?? null, `${p}.reviewedAt`),
    updatedAt: asNullableIsoInstant(o.updatedAt ?? null, `${p}.updatedAt`),
  };
}

export function parseReportProgressCounts(value: unknown): ReportProgressCounts {
  const o = asRecord(value, "counts");
  const count = (key: string) => asNonNegativeInteger(o[key], `counts.${key}`);
  return { NOT_STARTED: count("notStarted"), DRAFT: count("draft"), SUBMITTED: count("submitted"), CHANGES_REQUESTED: count("changesRequested"), REVIEWED: count("reviewed"), PUBLISHED: count("published") };
}

/**
 * 작성 현황(GET /v1/portal-reports)을 서버 total까지 읽는다. 상태별 개수는 첫 페이지의 `counts`(status 필터·페이지 적용 전)를 그대로 쓴다.
 * 안전 한도에 걸리거나 서버가 total보다 적게 돌려주면 `complete: false`다.
 */
export async function getReportProgress(r: AuthenticatedRequester, query: ReportProgressQuery): Promise<ReportProgress> {
  const rows: ReportProgressRow[] = [];
  let total = 0, counts: ReportProgressCounts | null = null;
  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({ semesterId: String(asId(Number(query.semesterId), "semesterId")), phase: asEnum(query.phase, reportPhases, "phase"), page: String(page), size: String(pageSize) });
    if (query.classId) params.set("classId", String(asId(Number(query.classId), "classId")));
    const o = asRecord((await r.request(`/v1/portal-reports?${params}`, { signal: query.signal })).data);
    const items = asArray(o.items, "items");
    total = asNonNegativeInteger(o.total, "total");
    counts ??= parseReportProgressCounts(o.counts);
    rows.push(...items.map(item => parseReportProgressRow(item)));
    if (!items.length || rows.length >= total) break;
  }
  return { rows, counts: counts!, total, complete: rows.length >= total };
}

/** 반의 작성본 없는 수강마다 템플릿 초안을 만든다. 한 트랜잭션이라 실패하면 아무것도 만들지 않는다. */
export async function createBatchDrafts(r: AuthenticatedRequester, input: BatchDraftInput): Promise<BatchDraftResult> {
  const body = { semesterId: asId(Number(input.semesterId), "semesterId"), phase: asEnum(input.phase, reportPhases, "phase"), classId: asId(Number(input.classId), "classId") };
  const o = asRecord((await r.request("/v1/portal-reports/batch-drafts", { method: "POST", body })).data);
  return { created: asNonNegativeInteger(o.created, "created"), existing: asNonNegativeInteger(o.existing, "existing") };
}

export async function submitReport(r: AuthenticatedRequester, s: ReportScope, expectedVersion: number) {
  return parsePortalReport((await r.request(`${portalReportPath(s)}/submit`, { method: "POST", body: { expectedVersion } })).data);
}

export async function reviewReport(r: AuthenticatedRequester, s: ReportScope, expectedVersion: number, decision: ReviewDecision) {
  const body = decision.decision === "APPROVE" ? { expectedVersion, decision: "APPROVE" } : { expectedVersion, decision: "REQUEST_CHANGES", comment: decision.comment };
  return parsePortalReport((await r.request(`${portalReportPath(s)}/review`, { method: "POST", body })).data);
}

export function parseReportEvent(value: unknown): ReportEvent {
  const o = asRecord(value, "events[]");
  const status = (v: unknown, p: string) => v === null || v === undefined ? null : asEnum(v, portalReportStatuses, p);
  return {
    id: String(asId(o.id, "events[].id")), action: asEnum(o.action, reportEventActions, "events[].action"), actorName: asString(o.actorName, "events[].actorName"),
    reportVersion: asNonNegativeInteger(o.reportVersion, "events[].reportVersion"), fromStatus: status(o.fromStatus, "events[].fromStatus"), toStatus: status(o.toStatus, "events[].toStatus"),
    comment: o.comment === undefined ? null : asNullableString(o.comment, "events[].comment"), createdAt: asIsoInstant(o.createdAt, "events[].createdAt"),
  };
}

/** 오래된 순 이력. 작성본이 없으면 서버가 404를 돌려준다. */
export async function getReportEvents(r: AuthenticatedRequester, s: ReportScope) {
  return asArray((await r.request(`${portalReportPath(s)}/events`)).data, "events").map(parseReportEvent);
}

export function parseReviewPolicy(value: unknown): ReviewPolicy {
  const o = asRecord(value, "reviewPolicy");
  const phases = asArray(o.phases, "phases").map(item => { const p = asRecord(item, "phases[]"); return { phase: asEnum(p.phase, reportPhases, "phases[].phase") as ReportPhase, reviewRequired: asBoolean(p.reviewRequired, "phases[].reviewRequired") }; });
  return { version: asNonNegativeInteger(o.version, "version"), phases, updatedByName: o.updatedByName === undefined ? null : asNullableString(o.updatedByName, "updatedByName"), updatedAt: asNullableIsoInstant(o.updatedAt ?? null, "updatedAt") };
}

export async function getReviewPolicy(r: AuthenticatedRequester) {
  return parseReviewPolicy((await r.request("/v1/portal-reports/review-policy")).data);
}

/** 세 유형을 한 번씩 모두 보낸다. 조회한 version과 다르면 409다. */
export async function saveReviewPolicy(r: AuthenticatedRequester, version: number, phases: ReviewPolicy["phases"]) {
  return parseReviewPolicy((await r.request("/v1/portal-reports/review-policy", { method: "PUT", body: { version, phases } })).data);
}
